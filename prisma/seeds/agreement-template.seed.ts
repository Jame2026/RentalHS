import type { Prisma } from "@prisma/client";
import type { AgreementClause } from "../../src/shared/types/agreement.types.ts";
import {
  defaultClausesKm,
  defaultOpeningParagraphKm,
  defaultSignatureLineKm,
} from "../../src/shared/utils/agreement-template.ts";

// Template version 1 seed from `-_compress.pdf`. Landlord details are
// intentionally empty — enter them in the app. Never put a real ID or phone
// number in code.
export const initialAgreementClauses: AgreementClause[] = defaultClausesKm;

export const initialOpeningParagraph = defaultOpeningParagraphKm;

export const initialSignatureLine = defaultSignatureLineKm;

export async function seedAgreementTemplate(db: Prisma.TransactionClient) {
  const organizations = await db.organization.findMany({
    select: { id: true },
  });
  for (const org of organizations) {
    const existingV1 = await db.agreementTemplate.findFirst({
      where: { organizationId: org.id, status: "published", version: 1 },
      select: { id: true },
    });
    if (!existingV1) {
      await db.agreementTemplate.create({
        data: {
          organizationId: org.id,
          status: "published",
          version: 1,
          landlordName: null,
          landlordSex: null,
          landlordYear: null,
          landlordId: null,
          landlordPhone: null,
          landlordAddress: null,
          dueDay: 5,
          lateFeePerDay: 2,
          cutoffDay: 15,
          defaultMinStayMonths: 6,
          openingParagraph: initialOpeningParagraph,
          clauses: initialAgreementClauses as unknown as Prisma.InputJsonValue,
          signatureLine: initialSignatureLine,
          publishedAt: new Date(),
        },
      });
    }
    const existingDraft = await db.agreementTemplate.findFirst({
      where: { organizationId: org.id, status: "draft" },
      select: { id: true },
    });
    if (!existingDraft) {
      await db.agreementTemplate.create({
        data: {
          organizationId: org.id,
          status: "draft",
          version: null,
          landlordName: null,
          landlordSex: null,
          landlordYear: null,
          landlordId: null,
          landlordPhone: null,
          landlordAddress: null,
          dueDay: 5,
          lateFeePerDay: 2,
          cutoffDay: 15,
          defaultMinStayMonths: 6,
          openingParagraph: initialOpeningParagraph,
          clauses: initialAgreementClauses as unknown as Prisma.InputJsonValue,
          signatureLine: initialSignatureLine,
        },
      });
    }
  }
}
