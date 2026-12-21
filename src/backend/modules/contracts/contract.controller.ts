import { z } from "zod";
import { locales, type Locale } from "@/shared/constants/locales";
import {
  addOccupantSchema,
  agreementTermsSchema,
  capacitySchema,
  checkoutPreviewSchema,
  checkoutSchema,
  contractInvoiceSchema,
  contractPeriodSchema,
  contractQuerySchema,
  contractTermsSchema,
  editOccupantSchema,
  emailAgreementSchema,
  maxDocumentBytes,
  moveOutSchema,
  renewContractSchema,
  settleContractDepositSchema,
} from "@/shared/schemas/contract.schema";
import { application } from "../../config/application";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import * as service from "./contract.service";

type Context = { params: Promise<{ id: string }> };
type OccupantContext = {
  params: Promise<{ id: string; occupantId: string }>;
};
type DocumentContext = {
  params: Promise<{ id: string; documentId: string }>;
};

const headers = { "Cache-Control": "private, no-store" };
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers });
const saved = (result: { duplicate: boolean; sample: boolean }) =>
  json(result, result.duplicate || result.sample ? 200 : 201);

// Session first, so signed-out callers get 401 rather than a validation error.
const handle = (run: () => Promise<Response>) =>
  handleRequest(async () => {
    if (!application.demo) await requireAuth();
    return run();
  });

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}
const body = async <T extends z.ZodType>(schema: T, request: Request) =>
  parse(schema, await readJson(request));
const query = (request: Request) =>
  Object.fromEntries(
    [...new URL(request.url).searchParams].filter(([, value]) => value),
  );

export const listContractsRoute = (request: Request) =>
  handle(async () =>
    json(
      await service.getContracts(parse(contractQuerySchema, query(request))),
    ),
  );

export const readContract = (_request: Request, { params }: Context) =>
  handle(async () => json(await service.getContract((await params).id)));

export const patchContract = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = await body(contractTermsSchema, request);
    return json(await service.changeContract((await params).id, input));
  });

export const patchCapacity = (request: Request, { params }: Context) =>
  handle(async () => {
    const { capacity } = await body(capacitySchema, request);
    return json(await service.changeCapacity((await params).id, capacity));
  });

export const postRenewal = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = await body(renewContractSchema, request);
    return saved(await service.createRenewal((await params).id, input));
  });

export const postOccupant = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = await body(addOccupantSchema, request);
    return saved(await service.createOccupant((await params).id, input));
  });

export const patchOccupant = (request: Request, { params }: OccupantContext) =>
  handle(async () => {
    const input = await body(editOccupantSchema, request);
    const { id, occupantId } = await params;
    return json(await service.changeOccupant(id, occupantId, input));
  });

export const postMoveOut = (request: Request, { params }: OccupantContext) =>
  handle(async () => {
    const { date } = await body(moveOutSchema, request);
    const { id, occupantId } = await params;
    return json(await service.closeOccupant(id, occupantId, date));
  });

// POST, because each look is recorded and must never be cached or prefetched.
export const postRevealId = (_request: Request, { params }: OccupantContext) =>
  handle(async () => {
    const { id, occupantId } = await params;
    return json(await service.showIdNumber(id, occupantId));
  });

export const readInvoicePreview = (request: Request, { params }: Context) =>
  handle(async () => {
    const { period } = parse(contractPeriodSchema, query(request));
    return json(await service.getInvoicePreview((await params).id, period));
  });

export const postContractInvoice = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = await body(contractInvoiceSchema, request);
    return saved(await service.createContractInvoice((await params).id, input));
  });

export const postSettlement = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = await body(settleContractDepositSchema, request);
    return saved(await service.settleDeposit((await params).id, input));
  });

export const postCheckoutPreview = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = await body(checkoutPreviewSchema, request);
    return json(await service.getCheckoutPreview((await params).id, input));
  });

export const postCheckout = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = await body(checkoutSchema, request);
    return saved(await service.confirmCheckout((await params).id, input));
  });

export const postEmail = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = await body(emailAgreementSchema, request);
    return saved(await service.sendAgreement((await params).id, input));
  });

// Room for the form around a file of the largest size.
const maxUpload = maxDocumentBytes + 64 * 1024;

export const postDocument = (request: Request, { params }: Context) =>
  handle(async () => {
    const type = request.headers.get("content-type") ?? "";
    if (!type.toLowerCase().startsWith("multipart/form-data"))
      throw new AppError("UNSUPPORTED_MEDIA");
    const length = Number(request.headers.get("content-length"));
    // Refuse before reading, so an oversized body is never held in memory.
    if (!length || length > maxUpload) throw new AppError("INVALID_INPUT");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const requestKey = parse(z.uuid(), form?.get("requestKey"));
    if (!(file instanceof File) || !file.size || file.size > maxDocumentBytes)
      throw new AppError("INVALID_INPUT");
    const bytes = new Uint8Array(await file.arrayBuffer());
    return saved(
      await service.uploadDocument(
        (await params).id,
        { name: file.name, bytes },
        requestKey,
      ),
    );
  });

// The plain name for old browsers, and the exact one (such as Khmer) encoded.
function disposition(kind: "inline" | "attachment", name: string) {
  const plain = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const exact = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `${kind}; filename="${plain}"; filename*=UTF-8''${exact}`;
}

const fileResponse = (
  file: { bytes: Uint8Array; name: string; type: string },
  kind: "inline" | "attachment",
) =>
  new Response(new Uint8Array(file.bytes), {
    headers: {
      ...headers,
      "Content-Type": file.type,
      "Content-Disposition": disposition(kind, file.name),
      "X-Content-Type-Options": "nosniff",
    },
  });

export const readDocumentFile = (
  request: Request,
  { params }: DocumentContext,
) =>
  handle(async () => {
    const { id, documentId } = await params;
    const file = await service.readDocument(id, documentId);
    const download = new URL(request.url).searchParams.has("download");
    return fileResponse(file, download ? "attachment" : "inline");
  });

const localeOf = (value: string): Locale => {
  const found = locales.find((locale) => locale === value);
  if (!found) throw new AppError("NOT_FOUND");
  return found;
};

export const readAgreementPdf = (request: Request, { params }: Context) =>
  handle(async () => {
    const language = new URL(request.url).searchParams.get("language") ?? "km";
    const { id } = await params;
    const file = await service.getAgreementPdf(id, localeOf(language));
    return fileResponse({ ...file, type: "application/pdf" }, "attachment");
  });

export const printAgreement = (
  _request: Request,
  { params }: { params: Promise<{ id: string; locale: string }> },
) =>
  handle(async () => {
    const { id, locale } = await params;
    const html = await service.getAgreementHtml(id, localeOf(locale));
    return new Response(html, {
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    });
  });

export const readTerms = () =>
  handle(async () => json(await service.getTerms()));

export const patchTerms = (request: Request) =>
  handle(async () =>
    json(await service.saveTerms(await body(agreementTermsSchema, request))),
  );
