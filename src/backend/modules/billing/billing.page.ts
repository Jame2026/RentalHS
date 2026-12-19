import type {
  AutomationView,
  BillingCapabilities,
  BillingContractsResponse,
  BillingProperty,
  BillingSummary,
} from "@/shared/types/billing.types";
import type { BillingQuery } from "@/shared/schemas/billing.schema";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { billingCapabilities, requireBillingScope } from "./billing.policy";
import { loadProperties } from "./billing.repository";
import {
  getAutomation,
  getBillingSummary,
  listBillableContracts,
} from "./billing.service";

export type BillingPageData =
  | { state: "denied" }
  | { state: "notFound" }
  | {
      state: "ready";
      properties: BillingProperty[];
      capabilities: BillingCapabilities;
      contracts: BillingContractsResponse;
      summary: BillingSummary;
      automation: AutomationView;
    };

// Initial data for the billing page, so the first paint needs no client fetch.
export async function getBillingPage(
  query: BillingQuery,
): Promise<BillingPageData> {
  try {
    const properties = application.demo
      ? [{ id: "sample", name: "សំណង់ផ្ទះជួល A" }]
      : await loadProperties(
          prisma,
          (await requireBillingScope("invoices:read")).propertyIds,
        );
    const capabilities = application.demo
      ? { generate: true, applyPenalties: true, configure: false }
      : await billingCapabilities();
    const [contracts, summary, automation] = await Promise.all([
      listBillableContracts(query),
      getBillingSummary(query),
      getAutomation(),
    ]);
    return {
      state: "ready",
      properties,
      capabilities,
      contracts,
      summary,
      automation,
    };
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN")
      return { state: "denied" };
    if (error instanceof AppError && error.code === "NOT_FOUND")
      return { state: "notFound" };
    throw error;
  }
}
