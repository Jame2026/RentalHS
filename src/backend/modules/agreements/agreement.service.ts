import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import type { Prisma } from "@prisma/client";
import type {
  AgreementDraftInput,
  CreateContractAgreementInput,
  UpdateAgreementTenantInput,
  UpdateContractAgreementInput,
} from "../../../shared/schemas/agreement.schema.ts";
import { maxDocumentBytes } from "../../../shared/schemas/contract.schema.ts";
import {
  buildAgreementFieldValues,
  fillClauseBlanks,
  findUnknownAgreementFields,
  renderAgreementParts,
  type AgreementLanguage,
} from "../../../shared/utils/agreement-template.ts";
import { fullAddress } from "../../../shared/utils/address.ts";
import { minorOf } from "../tenant-ledger/tenant-ledger.repository.ts";
import { toKhmerNumber } from "../../../shared/utils/khmer-number.ts";
import { prisma } from "../../database/prisma.ts";
import { AppError } from "../../errors/app-error.ts";
import { requireAuth } from "../../guards/require-auth.ts";
import {
  deleteFile,
  readStoredFile,
  saveFile,
} from "../../integrations/storage/private-files.ts";
import { requireBillingScope } from "../billing/billing.policy.ts";
import { detectType } from "../contracts/contract.documents.ts";
import { escapeHtml } from "../tenant-ledger/tenant-ledger.export.ts";
import { loadAdminActor } from "../users/user.repository.ts";
import {
  assertCanManageAgreementTemplates,
  canManageAgreementTemplates,
} from "./agreement.policy.ts";
import {
  buildValuesForContractAgreement,
  contractUtilityRates,
  createPublishedVersion,
  findDraftTemplate,
  findScopedContractWithAgreement,
  latestPublishedTemplate,
  listPublishedTemplates,
  propertyLandlord,
  templateToSnapshot,
  toContractAgreementView,
  toTemplateView,
  upsertDraftTemplate,
} from "./agreement.repository.ts";

async function requireTemplateAdmin() {
  const actor = await loadAdminActor(prisma, await requireAuth());
  assertCanManageAgreementTemplates(actor);
  return { userId: actor.userId, organizationId: actor.organizationId! };
}

function isSignedLocked(agreement: {
  signedAt: Date | null;
  signedFilePaths: string[];
}) {
  return agreement.signedAt !== null && agreement.signedFilePaths.length > 0;
}

export async function getAgreementTemplates() {
  const principal = await requireAuth();
  if (!principal.organizationId) throw new AppError("FORBIDDEN");
  const [draft, versions, admin] = await Promise.all([
    findDraftTemplate(prisma, principal.organizationId),
    listPublishedTemplates(prisma, principal.organizationId),
    loadAdminActor(prisma, principal),
  ]);
  return {
    draft: draft ? toTemplateView(draft) : null,
    versions: versions.map(toTemplateView),
    canEdit: canManageAgreementTemplates(admin),
  };
}

export async function saveAgreementDraft(input: AgreementDraftInput) {
  const { userId, organizationId } = await requireTemplateAdmin();
  if (input.rules.cutoffDay <= input.rules.dueDay)
    throw new AppError("INVALID_INPUT");
  const saved = await upsertDraftTemplate(prisma, organizationId, userId, input);
  return toTemplateView(saved);
}

export async function publishAgreementDraft() {
  const { userId, organizationId } = await requireTemplateAdmin();
  return prisma.$transaction(async (tx) => {
    const draft = await findDraftTemplate(tx, organizationId);
    if (!draft) throw new AppError("NOT_FOUND");
    const snapshot = templateToSnapshot(draft);
    if (
      snapshot.rules.dueDay < 1 ||
      snapshot.rules.dueDay > 28 ||
      snapshot.rules.cutoffDay < 1 ||
      snapshot.rules.cutoffDay > 28 ||
      snapshot.rules.cutoffDay <= snapshot.rules.dueDay ||
      snapshot.rules.lateFeePerDay < 0
    ) {
      throw new AppError("INVALID_INPUT");
    }
    const texts = [
      snapshot.openingParagraph,
      ...snapshot.clauses
        .filter((c) => c.enabled)
        .flatMap((c) => [c.title, c.text]),
      snapshot.signatureLine,
    ];
    if (texts.some((text) => findUnknownAgreementFields(text).length > 0)) {
      throw new AppError("INVALID_INPUT");
    }
    const published = await createPublishedVersion(
      tx,
      organizationId,
      userId,
      draft,
    );
    return toTemplateView(published);
  });
}

async function latestVersionFor(
  tx: Prisma.TransactionClient | typeof prisma,
  contract: NonNullable<
    Awaited<ReturnType<typeof findScopedContractWithAgreement>>
  >,
) {
  const orgId =
    contract.organizationId ?? contract.room.floor.property.organizationId;
  const latest = await latestPublishedTemplate(tx, orgId);
  return latest?.version ?? null;
}

export async function getContractAgreement(contractId: string) {
  const { propertyIds } = await requireBillingScope("contracts:read");
  const contract = await findScopedContractWithAgreement(
    prisma,
    propertyIds,
    contractId,
  );
  if (!contract) throw new AppError("NOT_FOUND");
  if (!contract.agreement) return null;
  const latestVersion = await latestVersionFor(prisma, contract);
  return toContractAgreementView(contract, latestVersion);
}

export async function createContractAgreement(
  contractId: string,
  input: CreateContractAgreementInput,
) {
  const { propertyIds } = await requireBillingScope("contracts:manage");
  return prisma.$transaction(async (tx) => {
    const contract = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    if (!contract) throw new AppError("NOT_FOUND");
    if (contract.agreement) throw new AppError("CONFLICT");
    const orgId =
      contract.organizationId ?? contract.room.floor.property.organizationId;
    const latest = await latestPublishedTemplate(tx, orgId);
    if (!latest || latest.version === null) throw new AppError("NOT_FOUND");
    const snapshot = templateToSnapshot(latest);
    await tx.contractAgreement.create({
      data: {
        contractId: contract.id,
        templateId: latest.id,
        templateVersion: latest.version,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        minStayMonths: input.minStayMonths ?? snapshot.rules.defaultMinStayMonths,
      },
    });
    const refreshed = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    return toContractAgreementView(refreshed!, latest.version)!;
  });
}

export async function deleteContractAgreement(contractId: string) {
  const { propertyIds } = await requireBillingScope("contracts:manage");
  return prisma.$transaction(async (tx) => {
    const contract = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    if (!contract?.agreement) throw new AppError("NOT_FOUND");
    if (isSignedLocked(contract.agreement)) throw new AppError("CONFLICT");
    await tx.contractAgreement.delete({
      where: { id: contract.agreement.id },
    });
    return { deleted: true };
  });
}

export async function refreshContractAgreement(contractId: string) {
  const { propertyIds } = await requireBillingScope("contracts:manage");
  return prisma.$transaction(async (tx) => {
    const contract = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    if (!contract?.agreement) throw new AppError("NOT_FOUND");
    if (isSignedLocked(contract.agreement)) throw new AppError("CONFLICT");
    const orgId =
      contract.organizationId ?? contract.room.floor.property.organizationId;
    const latest = await latestPublishedTemplate(tx, orgId);
    if (!latest || latest.version === null) throw new AppError("NOT_FOUND");
    const snapshot = templateToSnapshot(latest);
    await tx.contractAgreement.update({
      where: { id: contract.agreement.id },
      data: {
        templateId: latest.id,
        templateVersion: latest.version,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
      },
    });
    const refreshed = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    return toContractAgreementView(refreshed!, latest.version)!;
  });
}

export async function updateContractAgreement(
  contractId: string,
  input: UpdateContractAgreementInput,
) {
  const { propertyIds } = await requireBillingScope("contracts:manage");
  return prisma.$transaction(async (tx) => {
    const contract = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    if (!contract?.agreement) throw new AppError("NOT_FOUND");
    if (isSignedLocked(contract.agreement)) throw new AppError("CONFLICT");
    const nextSignedAt =
      input.signedAt !== undefined
        ? input.signedAt
          ? new Date(input.signedAt)
          : null
        : contract.agreement.signedAt;
    const shouldFreeze =
      nextSignedAt !== null && contract.agreement.signedFilePaths.length > 0;
    let nextSnapshot: Prisma.InputJsonValue | undefined;
    if (shouldFreeze || input.customValues !== undefined) {
      const { parsed, values } = buildValuesForContractAgreement(contract);
      const mergedCustom =
        input.customValues !== undefined
          ? { ...(parsed.customValues ?? {}), ...input.customValues }
          : parsed.customValues;
      const mergedValues =
        input.customValues !== undefined
          ? { ...values, ...input.customValues }
          : values;
      nextSnapshot = {
        ...parsed,
        ...(mergedCustom ? { customValues: mergedCustom } : {}),
        ...(shouldFreeze ? { frozenValues: mergedValues } : {}),
      } as unknown as Prisma.InputJsonValue;
    }
    await tx.contractAgreement.update({
      where: { id: contract.agreement.id },
      data: {
        ...(input.minStayMonths !== undefined
          ? { minStayMonths: input.minStayMonths }
          : {}),
        ...(input.printedAt !== undefined
          ? { printedAt: input.printedAt ? new Date(input.printedAt) : null }
          : {}),
        ...(input.signedAt !== undefined ? { signedAt: nextSignedAt } : {}),
        ...(nextSnapshot ? { snapshot: nextSnapshot } : {}),
      },
    });
    const refreshed = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    const latestVersion = await latestVersionFor(tx, refreshed!);
    return toContractAgreementView(refreshed!, latestVersion)!;
  });
}

export async function updateContractAgreementTenant(
  contractId: string,
  input: UpdateAgreementTenantInput,
) {
  const { propertyIds } = await requireBillingScope("contracts:manage");
  return prisma.$transaction(async (tx) => {
    const contract = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    if (!contract?.agreement) throw new AppError("NOT_FOUND");
    if (isSignedLocked(contract.agreement)) throw new AppError("CONFLICT");
    const tenant = contract.tenants[0]?.tenant;
    if (!tenant) throw new AppError("NOT_FOUND");
    await tx.tenant.update({
      where: { id: tenant.id },
      data: {
        ...(input.sex !== undefined ? { gender: input.sex || null } : {}),
        ...(input.year !== undefined ? { birthYear: input.year } : {}),
        ...(input.ethnicity !== undefined
          ? { ethnicity: input.ethnicity || null }
          : {}),
        ...(input.occupation !== undefined
          ? { occupation: input.occupation || null }
          : {}),
        ...(input.nationalId !== undefined
          ? { nationalId: input.nationalId || null }
          : {}),
        ...(input.homeAddress !== undefined
          ? { homeAddress: input.homeAddress || null }
          : {}),
        ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
      },
    });
    const refreshed = await findScopedContractWithAgreement(
      tx,
      propertyIds,
      contractId,
    );
    const latestVersion = await latestVersionFor(tx, refreshed!);
    return toContractAgreementView(refreshed!, latestVersion)!;
  });
}

export async function uploadSignedAgreementFile(
  contractId: string,
  bytes: Uint8Array,
) {
  const type = detectType(bytes);
  if (!type || bytes.length > maxDocumentBytes)
    throw new AppError("INVALID_INPUT");
  const { propertyIds } = await requireBillingScope("contracts:manage");
  let key: string | null = null;
  try {
    return await prisma.$transaction(async (tx) => {
      const contract = await findScopedContractWithAgreement(
        tx,
        propertyIds,
        contractId,
      );
      if (!contract?.agreement) throw new AppError("NOT_FOUND");
      key = await saveFile("agreements", bytes);
      const signedAt = contract.agreement.signedAt ?? new Date();
      const { parsed, values } = buildValuesForContractAgreement(contract);
      const frozenSnapshot = {
        ...parsed,
        frozenValues: parsed.frozenValues ?? values,
      } as unknown as Prisma.InputJsonValue;
      await tx.contractAgreement.update({
        where: { id: contract.agreement.id },
        data: {
          signedFilePaths: { push: key },
          signedAt,
          snapshot: frozenSnapshot,
        },
      });
      const refreshed = await findScopedContractWithAgreement(
        tx,
        propertyIds,
        contractId,
      );
      const latestVersion = await latestVersionFor(tx, refreshed!);
      return {
        key,
        agreement: toContractAgreementView(refreshed!, latestVersion)!,
      };
    });
  } catch (error) {
    if (key) await deleteFile(key);
    throw error;
  }
}

export async function openSignedAgreementFile(
  contractId: string,
  fileKey: string,
) {
  const { propertyIds } = await requireBillingScope("contracts:read");
  const contract = await findScopedContractWithAgreement(
    prisma,
    propertyIds,
    contractId,
  );
  if (
    !contract?.agreement ||
    !contract.agreement.signedFilePaths.includes(fileKey)
  ) {
    throw new AppError("NOT_FOUND");
  }
  const bytes = await readStoredFile(fileKey);
  const detected = detectType(bytes);
  return {
    bytes,
    type: detected?.type ?? "application/octet-stream",
  };
}

// Shared A4 HTML builder used by both Chromium PDF export and Word (.doc) export.
async function buildContractAgreementHtml(
  contractId: string,
  language: AgreementLanguage = "km",
  { word = false }: { word?: boolean } = {},
) {
  const { propertyIds } = await requireBillingScope("contracts:read");
  const contract = await findScopedContractWithAgreement(
    prisma,
    propertyIds,
    contractId,
  );
  if (!contract?.agreement) throw new AppError("NOT_FOUND");
  const isEn = language === "en";
  const { parsed, values: kmValues } = buildValuesForContractAgreement(contract);
  const tenant = contract.tenants[0]?.tenant;
  const deposit = contract.deposits[0];
  const rentFormatted =
    contract.currency === "USD"
      ? String(Number(minorOf(contract.rent, contract.currency)) / 100)
      : minorOf(contract.rent, contract.currency).toString();
  const depositFormatted = deposit
    ? deposit.currency === "USD"
      ? String(Number(minorOf(deposit.amount, deposit.currency)) / 100)
      : minorOf(deposit.amount, deposit.currency).toString()
    : "";
  const { electricityRate, waterRate } = contractUtilityRates(contract);
  const values = isEn
    ? {
        ...buildAgreementFieldValues(
          {
            rent: rentFormatted,
            deposit: depositFormatted,
            startDate: contract.startDate,
            minStayMonths: contract.agreement.minStayMonths,
            dueDay:
              contract.dueDay ??
              contract.room.floor.property.dueDay ??
              parsed.rules.dueDay,
            lateFeePerDay: parsed.rules.lateFeePerDay,
            cutoffDay: parsed.rules.cutoffDay,
            electricityRate,
            waterRate,
            room: contract.room.unit,
            propertyAddress: fullAddress(contract.room.floor.property),
            tenant: tenant
              ? {
                  name: tenant.name || tenant.nameKm,
                  sex: tenant.gender,
                  year: tenant.birthYear,
                  birthDate: tenant.birthDate,
                  ethnicity: tenant.ethnicity,
                  occupation: tenant.occupation,
                  nationalId: tenant.nationalId,
                  homeAddress: tenant.homeAddress,
                  phone: tenant.phone,
                }
              : undefined,
            landlord: propertyLandlord(contract.room.floor.property),
            signDate: contract.agreement.signedAt,
          },
          "en",
        ),
        ...(parsed.customValues ?? {}),
        ...(parsed.frozenValues ?? {}),
      }
    : kmValues;
  const e = escapeHtml;
  const renderText = (text: string) =>
    renderAgreementParts(text, values)
      .map((part) => {
        if (part.type === "text") return e(part.value);
        return part.empty ? "................" : e(part.value);
      })
      .join("");
  const enabledClauses = parsed.clauses.filter((c) => c.enabled);
  const clausesHtml = enabledClauses
    .map(
      (clause, index) =>
        `<li><span class="num">${isEn ? `Clause ${index + 1} :` : `ប្រការ ${toKhmerNumber(index + 1)} ៖`}</span><span class="txt">${renderText(fillClauseBlanks(clause.text, clause.id, parsed.customValues))}</span></li>`,
    )
    .join("");
  const landlordName = values.a_name ? e(values.a_name) : "........................";
  const tenantName = values.tenant_name
    ? e(values.tenant_name)
    : "........................";
  const dividerBase64 = await readFile(
    join(process.cwd(), "public/images/khmer-divider.png"),
  )
    .then((buf) => `data:image/png;base64,${buf.toString("base64")}`)
    .catch(() => "");
  const ns = word
    ? ` xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"`
    : "";
  const html = `<!DOCTYPE html><html${ns} lang="${language}"><head><meta charset="utf-8">
<title>Agreement</title>
${
  isEn || word
    ? ""
    : `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Battambang:wght@400;700&family=Moul&display=swap" rel="stylesheet">`
}
<style>
@page{size:A4;margin:18mm 18mm 18mm}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:#0f172a;font:400 13.5px/1.95 ${isEn ? "system-ui,-apple-system,'Segoe UI',sans-serif" : "'Battambang',sans-serif"}}
header{text-align:center;margin-bottom:20px}
.heading{font-family:${isEn ? "inherit" : "'Moul',serif"};font-weight:${isEn ? "700" : "400"};${isEn ? "text-transform:uppercase;letter-spacing:.03em" : ""}}
.kingdom{font-size:19px;margin:0;line-height:2}
.motto{font-size:17px;margin:0;line-height:2}
.ornament{margin:4px auto 0;display:flex;justify-content:center}
h1{display:inline-block;font-size:15px;margin:16px 0 0;padding-bottom:2px;border-bottom:1.5px solid #0f172a;line-height:1.9}
.opening{text-indent:2rem;text-align:justify;white-space:pre-line;margin:0 0 8px}
.intro{text-align:center;font-weight:700;margin:12px 0 14px}
.intro p{margin:0;text-decoration:underline;text-underline-offset:4px}
ol{list-style:none;margin:0;padding:0}
li{display:grid;grid-template-columns:5.5rem 1fr;gap:8px;margin:0 0 10px;break-inside:avoid;page-break-inside:avoid}
.num{font-weight:700;white-space:nowrap;text-decoration:underline;text-underline-offset:4px}
.txt{text-align:justify;white-space:pre-line}
footer{margin-top:28px;break-inside:avoid;page-break-inside:avoid}
.copies{margin:0 0 18px;font-size:13px;line-height:1.9}
.copies p{margin:0}
.date{text-align:right;margin:0 0 14px}
.signs{width:100%;table-layout:fixed;border-collapse:collapse;text-align:center}
.space{height:76px}
</style></head><body>
<header>
  <p class="heading kingdom">${isEn ? "Kingdom of Cambodia" : "ព្រះរាជាណាចក្រកម្ពុជា"}</p>
  <p class="heading motto">${isEn ? "Nation Religion King" : "ជាតិ សាសនា ព្រះមហាក្សត្រ"}</p>
  <div class="ornament">${dividerBase64 ? `<img src="${dividerBase64}" alt="" style="height:20px;width:auto">` : ""}</div>
  <h1 class="heading">${isEn ? "Room Rental Agreement" : "កិច្ចព្រមព្រៀងជួលបន្ទប់"}</h1>
</header>
${parsed.openingParagraph
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => `<p class="opening">${renderText(line)}</p>`)
  .join("")}
<div class="intro">
  <p>${isEn ? "Both parties agree to enter into this room rental agreement" : "ភាគីទាំងពីរបានព្រមព្រៀងគ្នាក្នុងការចុះកិច្ចសន្យាជួលបន្ទប់"}</p>
  <p>${isEn ? "under the following terms and conditions:" : "ដោយគោរពតាមលក្ខខណ្ឌដូចខាងក្រោម៖"}</p>
</div>
<ol>${clausesHtml}</ol>
<footer>
  <div class="copies">
    <p><strong>${isEn ? "Copies issued to:" : "កិច្ចសន្យានេះជូន"}</strong></p>
    <p>${isEn ? "- Party “A”: 1 copy" : "- ភាគី “ក” ១ច្បាប់"}</p>
    <p>${isEn ? "- Party “B”: 1 copy" : "- ភាគី “ខ” ១ច្បាប់"}</p>
  </div>
  ${parsed.signatureLine.trim() ? `<p class="date">${renderText(parsed.signatureLine)}</p>` : ""}
  <table class="signs" style="width:100%;border-collapse:collapse;text-align:center"><tr>
    <td style="width:33.3%;vertical-align:top"><p><strong>${isEn ? "Party “A” Thumbprint" : "ស្នាមមេដៃភាគី “ក”"}</strong></p><div class="space"></div><p>${landlordName}</p></td>
    <td style="width:33.3%;vertical-align:top"><p><strong>${isEn ? "Witness Thumbprint" : "ស្នាមមេដៃសាក្សី"}</strong></p><div class="space"></div></td>
    <td style="width:33.3%;vertical-align:top"><p><strong>${isEn ? "Party “B” Thumbprint" : "ស្នាមមេដៃភាគី “ខ”"}</strong></p><div class="space"></div><p>${tenantName}</p></td>
  </tr></table>
</footer>
</body></html>`;
  return { id: contract.id, html };
}

// Generates a clean A4 PDF via headless Chromium in Khmer (Moul + Battambang)
// or English so shaping never breaks. No sidebar, buttons, or highlight colors.
export async function renderContractAgreementPdf(
  contractId: string,
  language: AgreementLanguage = "km",
) {
  const { id, html } = await buildContractAgreementHtml(contractId, language);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const bytes = new Uint8Array(
      await page.pdf({ preferCSSPageSize: true, printBackground: false }),
    );
    return {
      name: `agreement-${id}-${language}.pdf`,
      bytes,
    };
  } finally {
    await browser.close();
  }
}

// Exports the same A4 agreement as a Word-compatible .doc file (opens cleanly
// in Microsoft Word, LibreOffice, and Google Docs with zero extra dependencies).
export async function renderContractAgreementDoc(
  contractId: string,
  language: AgreementLanguage = "km",
) {
  const { id, html } = await buildContractAgreementHtml(contractId, language, {
    word: true,
  });
  return {
    name: `agreement-${id}-${language}.doc`,
    bytes: new TextEncoder().encode("\uFEFF" + html),
  };
}
