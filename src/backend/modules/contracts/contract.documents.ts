import type { PrismaClient } from "@prisma/client";
import { maxDocumentBytes } from "../../../shared/schemas/contract.schema.ts";
import type { ContractActionResult } from "../../../shared/types/contract.types.ts";
import { AppError } from "../../errors/app-error.ts";
import {
  deleteFile,
  readStoredFile,
  saveFile,
} from "../../integrations/storage/private-files.ts";
import {
  activityRoom,
  audit,
  contractActivity,
  inScope,
  isUniqueViolation,
  lockContract,
  type ContractActor,
} from "./contract.common.ts";

const signatures = [
  {
    type: "application/pdf",
    extension: "pdf",
    bytes: [0x25, 0x50, 0x44, 0x46, 0x2d],
  },
  { type: "image/jpeg", extension: "jpg", bytes: [0xff, 0xd8, 0xff] },
  {
    type: "image/png",
    extension: "png",
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
];

// The type from the first bytes. The name and the type the browser reports
// can both be wrong.
export function detectType(bytes: Uint8Array) {
  return (
    signatures.find((item) =>
      item.bytes.every((byte, index) => bytes[index] === byte),
    ) ?? null
  );
}

// A display name without folders or control characters, ending in the
// extension of the real type.
export function safeFileName(name: string, extension: string) {
  const base = (name.split(/[\\/]/).pop() ?? "")
    .replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "")
    .replace(/\.[^.]*$/, "")
    .trim()
    .slice(0, 100);
  return `${base || "agreement"}.${extension}`;
}

// Stores a signed copy. The previous one is marked replaced and kept.
export async function addDocument(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  file: { name: string; bytes: Uint8Array },
  requestKey: string,
): Promise<ContractActionResult> {
  const { bytes } = file;
  const type = detectType(bytes);
  if (!type || bytes.length > maxDocumentBytes)
    throw new AppError("INVALID_INPUT");
  let key: string | null = null;
  try {
    const result = await db.$transaction(async (tx) => {
      const contract = await lockContract(tx, actor, id);
      const first = await tx.contractDocument.findUnique({
        where: { id: requestKey },
        select: { contractId: true },
      });
      if (first) {
        if (first.contractId !== id) throw new AppError("CONFLICT");
        return { id, duplicate: true, sample: false };
      }
      key = await saveFile("agreements", bytes);
      await tx.contractDocument.updateMany({
        where: { contractId: id, replacedAt: null },
        data: { replacedAt: new Date() },
      });
      await tx.contractDocument.create({
        data: {
          id: requestKey,
          contractId: id,
          storageKey: key,
          fileName: safeFileName(file.name, type.extension),
          mimeType: type.type,
          sizeBytes: bytes.length,
          uploadedById: actor.userId,
        },
      });
      await contractActivity(
        tx,
        actor.userId,
        contract,
        "contract.document.upload",
      );
      await audit(tx, actor.userId, "contract.document.upload", id, {
        documentId: requestKey,
        sizeBytes: bytes.length,
      });
      return { id, duplicate: false, sample: false };
    });
    return result;
  } catch (error) {
    // Nothing refers to the file, so do not leave it behind.
    if (key) await deleteFile(key);
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

export async function openDocument(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  documentId: string,
) {
  const document = await db.contractDocument.findFirst({
    where: {
      id: documentId,
      contractId: id,
      contract: inScope(actor.propertyIds),
    },
    include: {
      contract: {
        select: { id: true, number: true, room: { select: activityRoom } },
      },
    },
  });
  if (!document) throw new AppError("NOT_FOUND");
  const bytes = await readStoredFile(document.storageKey);
  await db.$transaction(async (tx) => {
    await contractActivity(
      tx,
      actor.userId,
      document.contract,
      "contract.document.open",
    );
    await audit(tx, actor.userId, "contract.document.open", id, { documentId });
  });
  return { bytes, name: document.fileName, type: document.mimeType };
}
