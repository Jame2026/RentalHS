import {
  exchangeRateSchema,
  type ExchangeRateView,
} from "@/shared/schemas/exchange-rate.schema";
import { localDate } from "@/shared/utils/date";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import { sampleExchangeRate } from "../billing/billing.sample";
import { loadRateView, saveRate } from "./exchange-rate.repository";

const reply = (body: ExchangeRateView) =>
  Response.json(body, { headers: { "Cache-Control": "private, no-store" } });

// Only the organization's owner sets its rate.
async function owner() {
  const { userId, organizationId, ownsOrganization } = await requireAuth();
  if (!organizationId || !ownsOrganization) throw new AppError("FORBIDDEN");
  return { userId, organizationId };
}

export const getExchangeRate = () =>
  handleRequest(async () => {
    if (application.demo)
      return reply({
        current: sampleExchangeRate,
        history: [sampleExchangeRate],
        sample: true,
      });
    const { organizationId } = await owner();
    return reply({
      ...(await loadRateView(prisma, organizationId, localDate())),
      sample: false,
    });
  });

export const putExchangeRate = (request: Request) =>
  handleRequest(async () => {
    if (application.demo) throw new AppError("FORBIDDEN");
    const actor = await owner();
    const input = exchangeRateSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    await saveRate(prisma, actor, input.data);
    return reply({
      ...(await loadRateView(prisma, actor.organizationId, localDate())),
      sample: false,
    });
  });
