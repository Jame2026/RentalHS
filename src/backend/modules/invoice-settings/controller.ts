import { z } from "zod";
import {
  invoiceSettingsSchema,
  invoiceTemplateSchema,
} from "@/shared/schemas/invoice-settings";
import { application } from "../../config/application";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { readJson } from "../../lib/response";
import { requireBillingScope } from "../billing/billing.policy";
import { detectType } from "../contracts/contract.documents";
import { sampleContracts } from "../billing/billing.sample";
import {
  listInvoiceProperties,
  loadInvoiceSettings,
  saveInvoiceSettings,
} from "./repository";

type Context = { params: Promise<{ id: string }> };
const propertyIdSchema = z.string().min(1).max(64);
const previewSchema = z.strictObject({
  template: invoiceTemplateSchema,
  format: z.enum(["html", "pdf"]),
});

function validateImages({ logo, qr }: { logo: string; qr: string }) {
  for (const url of [logo, qr]) {
    if (!url) continue;
    const [prefix, data] = url.split(",");
    const bytes = Buffer.from(data, "base64");
    const type = detectType(bytes);
    if (
      !type ||
      prefix !== `data:${type.type};base64` ||
      bytes.toString("base64") !== data
    )
      throw new AppError("INVALID_INPUT");
  }
}

async function privateRequest(run: () => Promise<Response>) {
  const response = await handleRequest(run);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function settingsScope(propertyId?: string) {
  if (application.demo) {
    const sample = sampleContracts()[0];
    if (propertyId && propertyId !== sample.propertyId)
      throw new AppError("NOT_FOUND");
    return {
      userId: null,
      properties: [{ id: sample.propertyId, name: sample.property }],
    };
  }
  const actor = await requireBillingScope("billing:configure", propertyId);
  const properties = await listInvoiceProperties(actor.propertyIds);
  if (propertyId && !properties.length) throw new AppError("NOT_FOUND");
  return { userId: actor.userId, properties };
}

async function scopedProperty({ params }: Context) {
  const id = propertyIdSchema.safeParse((await params).id);
  if (!id.success) throw new AppError("INVALID_INPUT");
  const { userId } = await settingsScope(id.data);
  return { propertyId: id.data, userId };
}

export const getInvoiceSettingsProperties = () =>
  privateRequest(async () => {
    const { properties } = await settingsScope();
    return Response.json({ properties, sample: application.demo });
  });

export const getInvoiceSettings = (_: Request, context: Context) =>
  privateRequest(async () => {
    const { propertyId } = await scopedProperty(context);
    return Response.json(await loadInvoiceSettings(propertyId));
  });

export const patchInvoiceSettings = (request: Request, context: Context) =>
  privateRequest(async () => {
    const { propertyId, userId } = await scopedProperty(context);
    if (!userId) throw new AppError("FORBIDDEN");
    const input = invoiceSettingsSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    input.data.templates.forEach(validateImages);
    return Response.json(
      await saveInvoiceSettings(propertyId, userId, input.data),
    );
  });

export const postInvoiceSettingsPreview = (
  request: Request,
  context: Context,
) =>
  privateRequest(async () => {
    const { propertyId } = await scopedProperty(context);
    const input = previewSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    const { template, format } = input.data;
    validateImages(template);
    const { previewInvoice } = await import("../invoices/invoice-preview");
    return previewInvoice(propertyId, template, format);
  });
