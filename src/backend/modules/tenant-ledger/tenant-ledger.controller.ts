import { logExport } from "../audit-logs/export.activity";
import type { z } from "zod";
import { locales, type Locale } from "@/shared/constants/locales";
import {
  ledgerFilterSchema,
  ledgerQuerySchema,
  recordPaymentSchema,
} from "@/shared/schemas/tenant-ledger.schema";
import { application } from "../../config/application";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import {
  ledgerCsv,
  statementFileName,
  statementHtml,
  statementPdf,
} from "./tenant-ledger.export";
import {
  getLedgerEntry,
  getLedgerPage,
  getLedgerStatement,
  getLedgerSummary,
  recordTenantPayment,
} from "./tenant-ledger.service";

type Context = { params: Promise<{ id: string }> };
type EntryContext = { params: Promise<{ id: string; entryId: string }> };

// Session first, so signed-out callers get 401 rather than a validation error.
const handle = (run: () => Promise<Response>): Promise<Response> =>
  handleRequest(async () => {
    if (!application.demo) await requireAuth();
    return run();
  });

const noStore = { "Cache-Control": "no-store" };
const json = (data: unknown) => Response.json(data, { headers: noStore });

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}

const searchParams = (request: Request, keys: string[]) => {
  const params = new URL(request.url).searchParams;
  return Object.fromEntries(
    keys.flatMap((key) => (params.get(key) ? [[key, params.get(key)]] : [])),
  );
};
const filterKeys = ["from", "to", "currency", "propertyId", "contractId"];
const parseFilter = (request: Request) =>
  parse(ledgerFilterSchema, searchParams(request, filterKeys));
const localeOf = (request: Request): Locale => {
  const value = new URL(request.url).searchParams.get("locale");
  return (locales as readonly string[]).includes(value ?? "")
    ? (value as Locale)
    : "km";
};

export const getTenantLedger = (request: Request, { params }: Context) =>
  handle(async () => {
    const query = parse(
      ledgerQuerySchema,
      searchParams(request, [...filterKeys, "page", "limit"]),
    );
    return json(await getLedgerPage((await params).id, query));
  });

export const getTenantLedgerSummary = (request: Request, { params }: Context) =>
  handle(async () =>
    json(await getLedgerSummary((await params).id, parseFilter(request))),
  );

export const getTenantLedgerEntry = (
  _request: Request,
  { params }: EntryContext,
) =>
  handle(async () => {
    const { id, entryId } = await params;
    return json(await getLedgerEntry(id, entryId));
  });

export const exportTenantLedgerCsv = (request: Request, { params }: Context) =>
  handle(async () => {
    const { statement, propertyIds } = await getLedgerStatement(
      (await params).id,
      parseFilter(request),
    );
    const response = new Response(await ledgerCsv(statement, localeOf(request)), {
      headers: {
        ...noStore,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${statementFileName(statement, "csv")}"`,
      },
    });
    await logExport("ledger.export", statement.tenant.id, propertyIds);
    return response;
  });

export const exportTenantLedgerPdf = (request: Request, { params }: Context) =>
  handle(async () => {
    const { statement, propertyIds } = await getLedgerStatement(
      (await params).id,
      parseFilter(request),
    );
    const pdf = await statementPdf(statement, localeOf(request));
    const response = new Response(pdf, {
      headers: {
        ...noStore,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${statementFileName(statement, "pdf")}"`,
      },
    });
    await logExport("ledger.export", statement.tenant.id, propertyIds);
    return response;
  });

// Browser print view: the same statement as the PDF, printing on load.
export const printTenantLedger = (
  request: Request,
  { params }: { params: Promise<{ id: string; locale: string }> },
) =>
  handle(async () => {
    const { id, locale } = await params;
    if (!(locales as readonly string[]).includes(locale))
      throw new AppError("NOT_FOUND");
    const { statement } = await getLedgerStatement(id, parseFilter(request));
    return new Response(
      await statementHtml(statement, locale as Locale, { autoPrint: true }),
      {
        headers: { ...noStore, "Content-Type": "text/html; charset=utf-8" },
      },
    );
  });

export const postPayment = (request: Request) =>
  handle(async () => {
    const input = parse(recordPaymentSchema, await readJson(request));
    const result = await recordTenantPayment(input);
    return Response.json(result, {
      status: result.duplicate ? 200 : 201,
      headers: noStore,
    });
  });
