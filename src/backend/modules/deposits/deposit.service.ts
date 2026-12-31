import type {
  DepositQuery,
  DepositReasonInput,
  DepositSettlement,
  RecordDepositInput,
} from "@/shared/schemas/deposit.schema";
import type {
  DepositActionResult,
  DepositContract,
  DepositDetail,
  DepositList,
} from "@/shared/types/deposit.types";
import { contractMoneyProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { requireAuth } from "../../guards/require-auth";
import { requireBillingScope } from "../billing/billing.policy";
import {
  activeContracts,
  depositDetail,
  depositSummary,
  listDeposits,
  recordDeposit,
  reverseSettlement,
  settleDeposit,
} from "./deposit.repository";
import {
  sampleContracts,
  sampleDeposit,
  sampleDeposits,
  sampleSummary,
} from "./deposit.sample";

// Viewing needs invoices:read. Recording, settling and reversing need both
// payments:record and contracts:manage, so staff who take payments cannot move
// deposit money. Owners and managers hold both.
async function manageScope() {
  const actor = await requireAuth();
  const propertyIds = contractMoneyProperties(actor);
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  return { userId: actor.userId, propertyIds };
}

// Demo mode answers like the real service but saves nothing.
const demoResult = (depositId: string): DepositActionResult => ({
  depositId,
  transactionId: null,
  duplicate: false,
  sample: true,
});

export async function getDeposits(query: DepositQuery): Promise<DepositList> {
  const paging = { page: query.page, limit: query.limit };
  if (application.demo)
    return {
      ...sampleDeposits(query),
      ...paging,
      summary: sampleSummary(),
      canManage: true,
      sample: true,
    };
  const { propertyIds } = await requireBillingScope("invoices:read");
  const [list, summary, actor] = await Promise.all([
    listDeposits(prisma, propertyIds, query),
    depositSummary(prisma, propertyIds),
    requireAuth(),
  ]);
  return {
    ...list,
    ...paging,
    summary,
    canManage: contractMoneyProperties(actor).length > 0,
    sample: false,
  };
}

export async function getDeposit(id: string): Promise<DepositDetail> {
  if (application.demo) {
    const sample = sampleDeposit(id);
    if (!sample) throw new AppError("NOT_FOUND");
    return sample;
  }
  const { propertyIds } = await requireBillingScope("invoices:read");
  const deposit = await depositDetail(prisma, propertyIds, id);
  if (!deposit) throw new AppError("NOT_FOUND");
  const actor = await requireAuth();
  return {
    ...deposit,
    canManage: contractMoneyProperties(actor).length > 0,
    sample: false,
  };
}

// Active contracts a new deposit can be recorded for.
export async function getDepositContracts(): Promise<DepositContract[]> {
  if (application.demo) return sampleContracts();
  return activeContracts(prisma, (await manageScope()).propertyIds);
}

export async function createDeposit(input: RecordDepositInput) {
  if (application.demo) return demoResult("sample-deposit-new");
  return recordDeposit(prisma, await manageScope(), input);
}

export async function createSettlement(id: string, input: DepositSettlement) {
  if (application.demo) return demoResult(id);
  return settleDeposit(prisma, await manageScope(), id, input);
}

export async function createReversal(
  id: string,
  transactionId: string,
  input: DepositReasonInput,
) {
  if (application.demo) return demoResult(id);
  return reverseSettlement(
    prisma,
    await manageScope(),
    id,
    transactionId,
    input,
  );
}
