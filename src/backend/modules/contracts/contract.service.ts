import { getTranslations } from "../../lib/translations";
import type { Locale } from "@/shared/constants/locales";
import type { Permission } from "@/shared/constants/permissions";
import {
  agreementTermsSchema,
  type CheckoutInput,
  type ConfirmCheckoutInput,
  type ContractQuery,
  type ContractTermsInput,
  type EmailAgreementInput,
  type OccupantInput,
  type RenewContractInput,
  type SettleContractDepositInput,
} from "@/shared/schemas/contract.schema";
import type {
  AgreementEmailResult,
  AgreementTerms,
  CheckoutPreview,
  ContractActionResult,
  ContractDetail,
  ContractInvoicePreview,
  ContractList,
} from "@/shared/types/contract.types";
import { fullAddress } from "@/shared/utils/address";
import { localDate } from "@/shared/utils/date";
import { authorize, permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { requireAuth } from "../../guards/require-auth";
import { mailSender } from "../../integrations/email/smtp";
import { logActivity } from "../audit-logs/activity.service";
import {
  agreementHtml,
  agreementPdf,
  type Agreement,
} from "../../templates/contract/render";
import { defaultTerms, termsKey } from "../../templates/contract/terms";
import { calculateContract } from "../billing/billing.calculator";
import {
  batchOptions,
  generateInvoiceBatch,
} from "../billing/billing.generator";
import { toBillableContract } from "../billing/billing.mapper";
import { requireBillingScope } from "../billing/billing.policy";
import {
  loadContracts,
  loadExchangeRate,
  loadPolicy,
} from "../billing/billing.repository";
import {
  addOccupant,
  editOccupant,
  moveOutOccupant,
  renewContract,
  revealIdNumber,
  setCapacity,
  updateContract,
} from "./contract.actions";
import {
  checkout,
  invoiceActivity,
  previewCheckout,
} from "./contract.checkout";
import { addDocument, detectType, openDocument } from "./contract.documents";
import { emailAgreement } from "./contract.email";
import { contractDetail, listContracts } from "./contract.repository";
import { startDueRenewals } from "./contract.rollover";
import {
  sampleCheckout,
  sampleContract,
  sampleContractList,
  sampleInvoicePreview,
} from "./contract.sample";
import { settleContractDeposit } from "./contract.settlement";

// Viewing needs contracts:read and changing needs contracts:manage. Money
// also needs its own permission: payments:record to settle a deposit and
// invoices:generate to bill. Staff hold none of them.
const scope = (permission: Permission) => requireBillingScope(permission);
const manage = () => scope("contracts:manage");

// Demo mode checks that the contract exists but saves nothing.
function demo(id: string): ContractActionResult {
  sampleContract(id);
  return { id, duplicate: false, sample: true };
}

// ---------------------------------------------------------------- reading

export async function getContracts(
  query: ContractQuery,
): Promise<ContractList> {
  const paging = { page: query.page, limit: query.limit };
  if (application.demo)
    return {
      ...sampleContractList(query),
      ...paging,
      canEditTerms: true,
      sample: true,
    };
  const { propertyIds } = await scope("contracts:read");
  await startDueRenewals(prisma);
  const [list, actor] = await Promise.all([
    listContracts(prisma, propertyIds, query),
    requireAuth(),
  ]);
  return {
    ...list,
    ...paging,
    canEditTerms: permittedProperties(actor, "billing:configure").length > 0,
    sample: false,
  };
}

export async function getContract(id: string): Promise<ContractDetail> {
  if (application.demo) return sampleContract(id);
  const { propertyIds } = await scope("contracts:read");
  await startDueRenewals(prisma);
  const found = await contractDetail(prisma, propertyIds, id);
  if (!found) throw new AppError("NOT_FOUND");
  const { propertyId, ...contract } = found;
  const actor = await requireAuth();
  const has = (permission: Permission) =>
    authorize(actor, permission, propertyId);
  const manages = has("contracts:manage");
  // The room is held by this contract until someone checks out.
  const open =
    contract.state === "active" ||
    (contract.state === "expired" && !contract.movedOutOn);
  let emailBlock: ContractDetail["emailBlock"] = null;
  if (!contract.tenantEmail) emailBlock = "address";
  else if (!mailSender()) emailBlock = "setup";
  return {
    ...contract,
    can: {
      manage: manages,
      settle: manages && has("payments:record"),
      invoice: has("invoices:generate"),
      revealId: has("identity:read"),
      renew: manages && open && !contract.renewedBy,
      checkout: manages && has("payments:record") && open,
    },
    emailBlock,
    sample: false,
  };
}

// ---------------------------------------------------------------- changes

export async function changeContract(id: string, input: ContractTermsInput) {
  if (application.demo) return demo(id);
  return updateContract(prisma, await manage(), id, input);
}

export async function changeCapacity(id: string, capacity: number | null) {
  if (application.demo) return demo(id);
  return setCapacity(prisma, await manage(), id, capacity);
}

export async function createRenewal(id: string, input: RenewContractInput) {
  if (application.demo) return demo(id);
  return renewContract(prisma, await manage(), id, input);
}

export async function createOccupant(
  id: string,
  input: OccupantInput & { requestKey: string },
) {
  if (application.demo) return demo(id);
  return addOccupant(prisma, await manage(), id, input);
}

export async function changeOccupant(
  id: string,
  occupantId: string,
  input: OccupantInput,
) {
  if (application.demo) return demo(id);
  return editOccupant(prisma, await manage(), id, occupantId, input);
}

export async function closeOccupant(
  id: string,
  occupantId: string,
  date: string,
) {
  if (application.demo) return demo(id);
  return moveOutOccupant(prisma, await manage(), id, occupantId, date);
}

export async function showIdNumber(id: string, occupantId: string) {
  if (application.demo) {
    sampleContract(id);
    return { idNumber: "012345678" };
  }
  return revealIdNumber(prisma, await scope("identity:read"), id, occupantId);
}

// Checkout and deposit settlement move money, so both permissions apply.
async function settleScope() {
  const actor = await manage();
  const money = await scope("payments:record");
  return {
    userId: actor.userId,
    propertyIds: actor.propertyIds.filter((id) =>
      money.propertyIds.includes(id),
    ),
  };
}

export async function settleDeposit(
  id: string,
  input: SettleContractDepositInput,
) {
  if (application.demo) return demo(id);
  return settleContractDeposit(prisma, await settleScope(), id, input);
}

export async function getCheckoutPreview(
  id: string,
  input: CheckoutInput,
): Promise<CheckoutPreview> {
  if (application.demo) return sampleCheckout(id, input);
  return previewCheckout(prisma, await settleScope(), id, input);
}

export async function confirmCheckout(id: string, input: ConfirmCheckoutInput) {
  if (application.demo) return demo(id);
  return checkout(prisma, await settleScope(), id, input);
}

// --------------------------------------------------------------- invoices

async function billingContext(period: string) {
  const [exchangeRate, policy] = await Promise.all([
    loadExchangeRate(prisma, period),
    loadPolicy(prisma),
  ]);
  return { period, exchangeRate, policy };
}

export async function getInvoicePreview(
  id: string,
  period: string,
): Promise<ContractInvoicePreview> {
  if (application.demo) return sampleInvoicePreview(id, period);
  const { propertyIds } = await scope("invoices:generate");
  if (!(await contractDetail(prisma, propertyIds, id)))
    throw new AppError("NOT_FOUND");
  const context = await billingContext(period);
  const [input] = await loadContracts(prisma, propertyIds, period, [id]);
  return {
    period,
    contract: input
      ? toBillableContract(
          input,
          calculateContract(input, context),
          context.exchangeRate,
        )
      : null,
    sample: false,
  };
}

// The same generator as monthly billing, for one contract.
export async function createContractInvoice(
  id: string,
  input: { period: string; expectedTotalMinor: string },
): Promise<ContractActionResult> {
  if (application.demo) return demo(id);
  const { userId, propertyIds } = await scope("invoices:generate");
  const contract = await contractDetail(prisma, propertyIds, id);
  if (!contract) throw new AppError("NOT_FOUND");
  const context = await billingContext(input.period);
  return prisma.$transaction(async (tx) => {
    const [result] = await generateInvoiceBatch(
      tx,
      { actorId: userId, propertyIds, today: localDate(), context },
      [{ id, expectedTotalMinor: BigInt(input.expectedTotalMinor) }],
    );
    if (result.outcome === "failed") throw new AppError("INTERNAL");
    if (!result.invoice) throw new AppError("CONFLICT");
    await invoiceActivity(tx, userId, contract, result.invoice);
    return { id: result.invoice.id, duplicate: false, sample: false };
  }, batchOptions);
}

// ------------------------------------------------------- signed agreement

export async function uploadDocument(
  id: string,
  file: { name: string; bytes: Uint8Array },
  requestKey: string,
): Promise<ContractActionResult> {
  if (application.demo) {
    if (!detectType(file.bytes)) throw new AppError("INVALID_INPUT");
    return demo(id);
  }
  return addDocument(prisma, await manage(), id, file, requestKey);
}

export async function readDocument(id: string, documentId: string) {
  if (application.demo) throw new AppError("NOT_FOUND");
  return openDocument(prisma, await scope("contracts:read"), id, documentId);
}

async function savedTerms(): Promise<AgreementTerms> {
  const row = await prisma.setting.findUnique({ where: { key: termsKey } });
  const saved = agreementTermsSchema.safeParse(row?.value);
  return saved.success ? saved.data : defaultTerms;
}

export async function getTerms(): Promise<AgreementTerms> {
  if (application.demo) return defaultTerms;
  await scope("contracts:read");
  return savedTerms();
}

export async function saveTerms(
  terms: AgreementTerms,
): Promise<ContractActionResult> {
  if (application.demo) return { id: termsKey, duplicate: false, sample: true };
  const { userId } = await scope("billing:configure");
  const { organizationId } = await requireAuth();
  await prisma.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key: termsKey },
      update: { value: terms },
      create: { key: termsKey, value: terms },
    });
    await tx.auditLog.create({
      data: {
        userId,
        action: "contract.terms.update",
        entity: "setting",
        entityId: termsKey,
      },
    });
    await logActivity(tx, {
      actorId: userId,
      organizationId,
      action: "contract.terms.update",
      recordId: termsKey,
    });
  });
  return { id: termsKey, duplicate: false, sample: false };
}

async function loadAgreement(
  id: string,
): Promise<Agreement & { propertyId: string | null }> {
  if (application.demo) {
    const contract = sampleContract(id);
    return {
      contract,
      propertyId: null,
      landlord: "ម្ចាស់ផ្ទះជួល",
      landlordPhone: null,
      house: null,
      address: "ភ្នំពេញ",
      tenantPhone: contract.occupants[0].contact,
      terms: defaultTerms,
    };
  }
  const { propertyIds } = await scope("contracts:read");
  const contract = await contractDetail(prisma, propertyIds, id);
  if (!contract) throw new AppError("NOT_FOUND");
  const [property, terms] = await Promise.all([
    prisma.property.findUniqueOrThrow({
      where: { id: contract.propertyId },
      include: { owner: { select: { name: true } } },
    }),
    savedTerms(),
  ]);
  const signer = contract.occupants.find(
    (row) => row.tenantId === contract.tenantId,
  );
  return {
    contract,
    propertyId: contract.propertyId,
    landlord: property.ownerName ?? property.owner.name ?? property.name,
    landlordPhone: property.ownerPhone,
    address: fullAddress(property) || null,
    // Only once someone has filled in the property's rules.
    house:
      property.houseRules || property.curfew || property.ownerName
        ? {
            rules: property.houseRules ?? "",
            curfew: property.curfew,
            petsAllowed: property.petsAllowed,
            smokingAllowed: property.smokingAllowed,
          }
        : null,
    tenantPhone: signer?.contact ?? null,
    terms,
  };
}

export async function getAgreementHtml(id: string, locale: Locale) {
  return agreementHtml(await loadAgreement(id), locale, { autoPrint: true });
}

export async function getAgreementPdf(id: string, locale: Locale) {
  const agreement = await loadAgreement(id);
  const bytes = await agreementPdf(agreement, locale);
  if (agreement.propertyId) {
    const { logExport } = await import("../audit-logs/export.activity");
    await logExport("contract.export", id, [agreement.propertyId]);
  }
  return { name: `${agreement.contract.reference}.pdf`, bytes };
}

export async function sendAgreement(
  id: string,
  input: EmailAgreementInput,
): Promise<AgreementEmailResult> {
  if (application.demo) return { ...demo(id), status: "sent" };
  const actor = await manage();
  const deliver = mailSender();
  if (!deliver) throw new AppError("CONFLICT");
  const t = await getTranslations({ locale: input.language });
  const agreement = await loadAgreement(id);
  const { reference, tenant } = agreement.contract;
  const subject = t("conEmailSubject", { reference });
  return emailAgreement(prisma, actor, id, input, {
    subject,
    send: async (to) =>
      deliver({
        to,
        subject,
        text: t("conEmailBody", { tenant, reference }),
        attachment: {
          filename: `${reference}.pdf`,
          content: await agreementPdf(agreement, input.language),
        },
      }),
  });
}
