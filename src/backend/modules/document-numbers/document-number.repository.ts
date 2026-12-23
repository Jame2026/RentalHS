import type { Prisma, PrismaClient } from "@prisma/client";
import {
  documentKinds,
  type DocumentKind,
  type DocumentNumberChange,
  type DocumentNumberSetting,
} from "../../../shared/schemas/document-number.schema.ts";
import { AppError } from "../../errors/app-error.ts";

type Tx = Prisma.TransactionClient;

// Takes the next number of the contract's organization. The counter stays
// locked until the transaction ends, so take it after locking other rows.
// Tenants and contracts are numbered by the database when they are added.
export async function nextNumber(
  tx: Tx,
  kind: "invoice" | "payment" | "receipt",
  contractId: string,
  stamp: string,
) {
  const [row] = await tx.$queryRaw<
    { organizationId: string; number: string }[]
  >`
 SELECT organization_id AS "organizationId",
   next_document_number(organization_id, ${kind}::"DocumentKind", ${stamp}) AS number
 FROM contracts WHERE id = ${contractId}`;
  if (!row) throw new AppError("NOT_FOUND");
  return row;
}

export async function loadNumbers(
  db: Tx | PrismaClient,
  organizationId: string,
): Promise<DocumentNumberSetting[]> {
  const rows = await db.documentNumber.findMany({ where: { organizationId } });
  const byKind = (kind: DocumentKind) => rows.find((row) => row.kind === kind);
  return documentKinds.flatMap((kind) => {
    const row = byKind(kind);
    return row
      ? { kind, prefix: row.prefix, digits: row.digits, next: row.nextNumber }
      : [];
  });
}

// Changes how later records are numbered. Numbers already given out stay, and
// the next one only moves forward, so none is used twice.
export async function saveNumbers(
  db: PrismaClient,
  { userId, organizationId }: { userId: string; organizationId: string },
  changes: readonly DocumentNumberChange[],
) {
  return db.$transaction(async (tx) => {
    // Same order as the kinds, which is the order other work locks them in.
    for (const kind of documentKinds) {
      const change = changes.find((row) => row.kind === kind);
      if (!change) throw new AppError("INVALID_INPUT");
      const { prefix, digits, next } = change;
      const { count } = await tx.documentNumber.updateMany({
        where: {
          organizationId,
          kind,
          ...(next === null ? {} : { nextNumber: { lte: next } }),
        },
        data: {
          prefix,
          digits,
          ...(next === null ? {} : { nextNumber: next }),
        },
      });
      if (!count) throw new AppError("CONFLICT");
    }
    const numbers = await loadNumbers(tx, organizationId);
    await tx.auditLog.create({
      data: {
        userId,
        action: "document_numbers.update",
        entity: "organization",
        entityId: organizationId,
        metadata: { numbers },
      },
    });
    return numbers;
  });
}
