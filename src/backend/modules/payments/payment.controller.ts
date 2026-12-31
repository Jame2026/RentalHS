import { z } from "zod";
import {
  paymentListQuerySchema,
  recordPaymentSchema,
  voidPaymentSchema,
} from "@/shared/schemas/payment.schema";
import {
  contractMoneyProperties,
  permittedProperties,
} from "../../auth/authorize";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import {
  findDuplicateReferences,
  getPaymentDetail,
  listPayments,
  listPaymentTenants,
} from "./payment.repository";
import {
  PaymentError,
  recordPayment,
  voidPayment,
  type PaymentActor,
} from "./payment.service";

const headers = { "Cache-Control": "private, no-store" };

async function loadActor(): Promise<PaymentActor> {
  const principal = await requireAuth();
  const readProps = permittedProperties(principal, "payments:read");
  const recordProps = permittedProperties(principal, "payments:record");
  const voidProps = permittedProperties(principal, "payments:void");
  const propertyIds = [...new Set([...readProps, ...recordProps, ...voidProps])];
  if (!propertyIds.length) throw new AppError("FORBIDDEN");

  const props = await prisma.property.findMany({
    where: { id: { in: propertyIds } },
    select: { organizationId: true },
  });
  const organizationIds = [
    ...new Set(props.map((p) => p.organizationId).filter(Boolean)),
  ];

  return {
    userId: principal.userId,
    propertyIds: recordProps.length ? recordProps : propertyIds,
    voidPropertyIds: voidProps,
    depositPropertyIds: contractMoneyProperties(principal),
    organizationIds,
  };
}

function errorResponse(error: PaymentError) {
  const status =
    error.code === "FORBIDDEN"
      ? 403
      : error.code === "NOT_FOUND"
        ? 404
        : error.code === "CONFLICT"
          ? 409
          : 400;
  return Response.json(
    {
      error: error.code,
      message: error.message,
      ...(error.details ? error.details : {}),
    },
    { status, headers },
  );
}

export function getPayments(request: Request) {
  return handleRequest(async () => {
    const actor = await loadActor();
    const principal = await requireAuth();
    const canRead = permittedProperties(principal, "payments:read").length > 0;
    if (!canRead) throw new AppError("FORBIDDEN");
    const raw = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = paymentListQuerySchema.safeParse(raw);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const data = await listPayments(
      prisma,
      actor.propertyIds,
      actor.organizationIds,
      parsed.data,
      permittedProperties(principal, "payments:record").length > 0,
      actor.voidPropertyIds.length > 0,
    );
    return Response.json(data, { headers });
  });
}

export function getPaymentById(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handleRequest(async () => {
    const actor = await loadActor();
    const id = (await params).id;
    const detail = await getPaymentDetail(
      prisma,
      actor.propertyIds,
      actor.organizationIds,
      id,
      actor.voidPropertyIds.length > 0,
    );
    if (!detail) throw new AppError("NOT_FOUND");
    return Response.json(detail, { headers });
  });
}

export function getPaymentDeskContext(request: Request) {
  return handleRequest(async () => {
    const actor = await loadActor();
    const principal = await requireAuth();
    const recordProps = permittedProperties(principal, "payments:record");
    if (!recordProps.length) throw new AppError("FORBIDDEN");

    const params = new URL(request.url).searchParams;
    const requestedTenantId = params.get("tenantId")?.trim() || undefined;
    const requestedInvoiceId = params.get("invoiceId")?.trim() || undefined;

    let initialTenantId: string | null = null;
    if (requestedInvoiceId) {
      const invoice = await prisma.invoice.findUnique({
        where: { id: requestedInvoiceId },
        select: {
          contract: {
            select: {
              room: { select: { floor: { select: { propertyId: true } } } },
              tenants: {
                orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
                take: 1,
                select: { tenantId: true },
              },
            },
          },
        },
      });
      if (!invoice) throw new AppError("NOT_FOUND");
      if (!recordProps.includes(invoice.contract.room.floor.propertyId)) {
        throw new AppError("FORBIDDEN");
      }
      initialTenantId = invoice.contract.tenants[0]?.tenantId ?? null;
    } else if (requestedTenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: requestedTenantId },
        select: {
          propertyId: true,
          contracts: {
            select: {
              contract: {
                select: {
                  room: { select: { floor: { select: { propertyId: true } } } },
                },
              },
            },
          },
        },
      });
      if (!tenant) throw new AppError("NOT_FOUND");
      const tenantPropIds = [
        ...(tenant.propertyId ? [tenant.propertyId] : []),
        ...tenant.contracts.map((c) => c.contract.room.floor.propertyId),
      ];
      if (!tenantPropIds.some((pid) => recordProps.includes(pid))) {
        throw new AppError("FORBIDDEN");
      }
      initialTenantId = requestedTenantId;
    }

    const [latestData, tenants] = await Promise.all([
      listPayments(
        prisma,
        recordProps,
        actor.organizationIds,
        { page: 1 },
        true,
        false,
      ),
      listPaymentTenants(prisma, recordProps, undefined, undefined, {
        offset: 0,
        limit: 30,
        depositPropertyIds: actor.depositPropertyIds,
      }),
    ]);

    return Response.json(
      {
        initialTenantId,
        today: latestData.today,
        exchangeRate: latestData.exchangeRate,
        exchangeRateDate: latestData.exchangeRateDate,
        tenants,
        latestPayments: latestData.rows.slice(0, 3),
      },
      { headers },
    );
  });
}

export function getPaymentTenants(request: Request) {
  return handleRequest(async () => {
    const actor = await loadActor();
    const params = new URL(request.url).searchParams;
    const q = params.get("q") ?? undefined;
    const offsetRaw = params.get("offset");
    const limitRaw = params.get("limit");
    const offset = offsetRaw !== null ? Number(offsetRaw) : undefined;
    const limit = limitRaw !== null ? Number(limitRaw) : undefined;
    const allTenants = await listPaymentTenants(
      prisma,
      actor.propertyIds,
      q,
      undefined,
      { depositPropertyIds: actor.depositPropertyIds },
    );
    const start =
      offset !== undefined && Number.isFinite(offset) ? Math.max(0, offset) : 0;
    const take =
      limit !== undefined && Number.isFinite(limit)
        ? Math.max(1, Math.min(limit, 100))
        : allTenants.length;
    const tenants = allTenants.slice(start, start + take);
    return Response.json(
      { tenants, total: allTenants.length, hasMore: start + tenants.length < allTenants.length },
      { headers },
    );
  });
}

const checkRefSchema = z.object({
  method: z.enum(["cash", "bank", "khqr"]),
  referenceNo: z.string().trim().min(1).max(120),
});

export function checkPaymentReference(request: Request) {
  return handleRequest(async () => {
    const actor = await loadActor();
    const params = new URL(request.url).searchParams;
    const parsed = checkRefSchema.safeParse({
      method: params.get("method"),
      referenceNo: params.get("referenceNo"),
    });
    if (!parsed.success) return Response.json({ warnings: [] }, { headers });
    const warnings = await findDuplicateReferences(prisma, actor.propertyIds, [
      parsed.data,
    ]);
    return Response.json({ warnings }, { headers });
  });
}

export function createPayment(request: Request) {
  return handleRequest(async () => {
    const actor = await loadActor();
    const parsed = recordPaymentSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return Response.json(
        {
          error: "INVALID_INPUT",
          message: parsed.error.issues[0]?.message ?? "Invalid payment input",
          issues: parsed.error.issues,
        },
        { status: 400, headers },
      );
    }
    try {
      const outcome = await recordPayment(prisma, actor, parsed.data);
      return Response.json(outcome, {
        status: outcome.duplicate ? 200 : 201,
        headers,
      });
    } catch (error) {
      if (error instanceof PaymentError) return errorResponse(error);
      throw error;
    }
  });
}

export function postVoidPayment(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handleRequest(async () => {
    const actor = await loadActor();
    const parsed = voidPaymentSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return Response.json(
        {
          error: "INVALID_INPUT",
          message: parsed.error.issues[0]?.message ?? "Void reason is required",
        },
        { status: 400, headers },
      );
    }
    try {
      const detail = await voidPayment(
        prisma,
        actor,
        (await params).id,
        parsed.data,
      );
      return Response.json(detail, { headers });
    } catch (error) {
      if (error instanceof PaymentError) return errorResponse(error);
      throw error;
    }
  });
}
