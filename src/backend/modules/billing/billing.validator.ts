import type { z } from "zod";
import {
  automationSchema,
  billingGenerateSchema,
  billingPreviewSchema,
  billingQuerySchema,
  overdueApplySchema,
  overduePreviewSchema,
} from "@/shared/schemas/billing.schema";
import { AppError } from "../../errors/app-error";

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}

export function parseQuery(request: Request) {
  const params = new URL(request.url).searchParams;
  return parse(billingQuerySchema, {
    period: params.get("period") ?? undefined,
    propertyId: params.get("propertyId") || undefined,
  });
}

export const parsePreview = (body: unknown) =>
  parse(billingPreviewSchema, body);
export const parseGenerate = (body: unknown) =>
  parse(billingGenerateSchema, body);
export const parseOverduePreview = (body: unknown) =>
  parse(overduePreviewSchema, body);
export const parseOverdueApply = (body: unknown) =>
  parse(overdueApplySchema, body);
export const parseAutomation = (body: unknown) => parse(automationSchema, body);
