import {
  invoicePaymentSchema,
  invoiceQuerySchema,
  type InvoiceQuery,
} from "@/shared/schemas/invoice-payment.schema";
import type { InvoiceDetail, InvoiceList } from "@/shared/types/invoice.types";
import { localDate } from "@/shared/utils/date";
import { permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import { findInvoice, listInvoices, payInvoice } from "./invoice.repository";
import { queuePaymentReceivedNotification } from "../notifications/notification.events";
import { sampleInvoices, toInvoiceRow } from "./invoice.sample";

type Context = { params: Promise<{ id: string }> };
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

async function reader() {
  const actor = await requireAuth();
  const propertyIds = permittedProperties(actor, "invoices:read");
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  return {
    userId: actor.userId,
    propertyIds,
    payIn: permittedProperties(actor, "payments:record"),
  };
}

function sampleList(query: InvoiceQuery) {
  const text = (query.q || query.number || "").toLowerCase();
  return sampleInvoices()
    .map(toInvoiceRow)
    .filter(
      (row) =>
        (!query.period || row.period === query.period) &&
        (!query.status || row.state === query.status) &&
        [row.number, row.tenant, row.room].some((value) =>
          value.toLowerCase().includes(text),
        ),
    );
}

export const getInvoices = (request: Request) =>
  handleRequest(async () => {
    const actor = application.demo ? null : await reader();
    const query = invoiceQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!query.success) throw new AppError("INVALID_INPUT");
    if (!actor)
      return json({
        rows: sampleList(query.data),
        sample: true,
      } satisfies InvoiceList);
    const { propertyId } = query.data;
    if (propertyId && !actor.propertyIds.includes(propertyId))
      throw new AppError("NOT_FOUND");
    return json({
      rows: await listInvoices(prisma, actor.propertyIds, query.data),
      sample: false,
    } satisfies InvoiceList);
  });

// Invoices outside the caller's properties are reported as absent.
export async function resolveInvoice(id: string): Promise<InvoiceDetail> {
  if (application.demo) {
    const row = sampleInvoices().find((item) => item.id === id);
    if (!row) throw new AppError("NOT_FOUND");
    return row;
  }
  const { propertyIds, payIn } = await reader();
  return findInvoice(prisma, propertyIds, payIn, id);
}

export const getInvoice = (_request: Request, { params }: Context) =>
  handleRequest(async () => json(await resolveInvoice((await params).id)));

export const postInvoicePayment = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    if (application.demo) throw new AppError("FORBIDDEN");
    const actor = await requireAuth();
    const propertyIds = permittedProperties(actor, "payments:record");
    if (!propertyIds.length) throw new AppError("FORBIDDEN");
    const input = invoicePaymentSchema.safeParse(await readJson(request));
    if (!input.success || input.data.date > localDate())
      throw new AppError("INVALID_INPUT");
    const saved = await payInvoice(
      prisma,
      actor.userId,
      propertyIds,
      (await params).id,
      input.data,
    );
    // Post-commit notification hook: failures never cancel or undo the payment.
    if (!saved.duplicate) {
      for (const payment of saved.payments) {
        await queuePaymentReceivedNotification(prisma, payment.paymentId);
      }
    }
    return json(saved, 201);
  });
