import { exportBillingResult } from "./billing.export";
import { application } from "../../config/application";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import {
  applyOverdue,
  billingHistory,
  generateBilling,
  getAutomation,
  getBillingSummary,
  listBillableContracts,
  previewBilling,
  previewOverdue,
  updateAutomation,
} from "./billing.service";
import {
  parseAutomation,
  parseGenerate,
  parseOverdueApply,
  parseOverduePreview,
  parsePreview,
  parseQuery,
} from "./billing.validator";

const handle = (run: () => Promise<Response>): Promise<Response> =>
  handleRequest(async () => {
    if (!application.demo) await requireAuth();
    return run();
  });

const json = (data: unknown) =>
  Response.json(data, { headers: { "Cache-Control": "no-store" } });

export const getSummary = (request: Request) =>
  handle(async () => json(await getBillingSummary(parseQuery(request))));

export const getContracts = (request: Request) =>
  handle(async () => json(await listBillableContracts(parseQuery(request))));

export const postPreview = (request: Request) =>
  handle(async () =>
    json(await previewBilling(parsePreview(await readJson(request)))),
  );

export const postGenerate = (request: Request) =>
  handle(async () =>
    json(await generateBilling(parseGenerate(await readJson(request)))),
  );

export const getHistory = (request: Request) =>
  handle(async () => {
    const propertyId =
      new URL(request.url).searchParams.get("propertyId") || undefined;
    return json(await billingHistory(propertyId));
  });

export const postOverduePreview = (request: Request) =>
  handle(async () =>
    json(await previewOverdue(parseOverduePreview(await readJson(request)))),
  );

export const postOverdueApply = (request: Request) =>
  handle(async () =>
    json(await applyOverdue(parseOverdueApply(await readJson(request)))),
  );

export const getAutomationSettings = () =>
  handle(async () => json(await getAutomation()));

export const patchAutomation = (request: Request) =>
  handle(async () =>
    json(await updateAutomation(parseAutomation(await readJson(request)))),
  );

export const getBillingResultCsv = (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => handle(async () => {
  const { id } = await context.params;
  const { csv, period } = await exportBillingResult(id, new URL(request.url).searchParams.get("locale"));
  return new Response(csv, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="billing-${period}.csv"`,
    "Cache-Control": "private, no-store",
  }});
});
