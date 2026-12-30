import { logActivity } from "../audit-logs/activity.service.ts";
import type { PrismaClient, PropertyFile } from "@prisma/client";
import { maxDocumentBytes } from "../../../shared/schemas/contract.schema.ts";
import {
  fileTypes,
  imageTypes,
  maxPropertyFiles,
  type PropertyFileInput,
} from "../../../shared/schemas/property.schema.ts";
import type { PropertyFileView } from "../../../shared/types/property.types.ts";
import { AppError } from "../../errors/app-error.ts";
import {
  deleteFile,
  readStoredFile,
  saveFile,
} from "../../integrations/storage/private-files.ts";
import { asDate, dayOf } from "../billing/billing.repository.ts";
import type { ContractActor } from "../contracts/contract.common.ts";
import { detectType, safeFileName } from "../contracts/contract.documents.ts";
import { audit, lockProperty } from "./property.actions.ts";

// billingPropertyIds: where the actor may change the payment QR code.
export type FileActor = ContractActor & {
  billingPropertyIds: readonly string[];
};

// Legal documents are for users who may edit the property.
const isPrivate = (kind: PropertyFile["kind"]) => kind === "legal";

export function toFiles(
  files: PropertyFile[],
  seesPrivate: boolean,
  today: string,
): PropertyFileView[] {
  return files
    .filter((file) => seesPrivate || !isPrivate(file.kind))
    .map((file) => {
      const expiresOn = file.expiresOn ? dayOf(file.expiresOn) : null;
      return {
        id: file.id,
        kind: file.kind,
        title: file.title ?? "",
        fileName: file.fileName,
        image: imageTypes.includes(file.mimeType),
        expiresOn,
        expired: !!expiresOn && expiresOn < today,
      };
    });
}

const mayChange = (
  actor: FileActor,
  id: string,
  kind: PropertyFile["kind"],
) => {
  // Tenants pay to this code, so it needs the same permission as the account.
  if (kind === "payment_qr" && !actor.billingPropertyIds.includes(id))
    throw new AppError("FORBIDDEN");
};

// The real type decides, not the name. A new cover or QR code replaces the old.
export async function addPropertyFile(
  db: PrismaClient,
  actor: FileActor,
  id: string,
  input: PropertyFileInput,
  file: { name: string; bytes: Uint8Array },
) {
  const { bytes } = file;
  const type = detectType(bytes);
  if (
    !type ||
    !fileTypes(input.kind).includes(type.type) ||
    bytes.length > maxDocumentBytes
  )
    throw new AppError("INVALID_INPUT");
  mayChange(actor, id, input.kind);
  let key: string | null = null;
  try {
    const { fileId, replaced } = await db.$transaction(async (tx) => {
      const property = await lockProperty(tx, actor, id);
      if (property.archivedAt) throw new AppError("CONFLICT");
      const replaced =
        input.kind === "cover" || input.kind === "payment_qr"
          ? await tx.propertyFile.findMany({
              where: { propertyId: id, kind: input.kind },
            })
          : [];
      await tx.propertyFile.deleteMany({
        where: { id: { in: replaced.map((row) => row.id) } },
      });
      const count = await tx.propertyFile.count({ where: { propertyId: id } });
      if (count >= maxPropertyFiles) throw new AppError("CONFLICT");
      key = await saveFile("properties", bytes);
      const saved = await tx.propertyFile.create({
        data: {
          propertyId: id,
          kind: input.kind,
          title: input.title || null,
          expiresOn: input.expiresOn ? asDate(input.expiresOn) : null,
          storageKey: key,
          fileName: safeFileName(file.name, type.extension),
          mimeType: type.type,
          sizeBytes: bytes.length,
          uploadedById: actor.userId,
        },
      });
      for (const old of replaced)
        await logActivity(tx, {
          actorId: actor.userId,
          action: "property.file.remove",
          propertyId: property.id,
          organizationId: property.organizationId,
          recordId: old.id,
          before: { kind: old.kind },
        });
      await logActivity(tx, {
        actorId: actor.userId,
        action: "property.file.add",
        propertyId: property.id,
        organizationId: property.organizationId,
        recordId: saved.id,
        after: { kind: saved.kind },
      });
      await audit(tx, actor, "property.file.add", id, {
        fileId: saved.id,
        kind: input.kind,
      });
      return { fileId: saved.id, replaced };
    });
    for (const old of replaced) await deleteFile(old.storageKey);
    return fileId;
  } catch (error) {
    // Nothing refers to the file, so do not leave it behind.
    if (key) await deleteFile(key);
    throw error;
  }
}

export async function removePropertyFile(
  db: PrismaClient,
  actor: FileActor,
  id: string,
  fileId: string,
) {
  const removed = await db.$transaction(async (tx) => {
    const property = await lockProperty(tx, actor, id);
    if (property.archivedAt) throw new AppError("CONFLICT");
    const file = await tx.propertyFile.findFirst({
      where: { id: fileId, propertyId: id },
    });
    if (!file) throw new AppError("NOT_FOUND");
    mayChange(actor, id, file.kind);
    await tx.propertyFile.delete({ where: { id: fileId } });
    await logActivity(tx, {
      actorId: actor.userId,
      action: "property.file.remove",
      propertyId: property.id,
      organizationId: property.organizationId,
      recordId: file.id,
      before: { kind: file.kind },
    });
    await audit(tx, actor, "property.file.remove", id, {
      fileId,
      kind: file.kind,
      title: file.title,
    });
    return file;
  });
  await deleteFile(removed.storageKey);
}

export async function openPropertyFile(
  db: PrismaClient,
  scope: { readable: readonly string[]; editable: readonly string[] },
  id: string,
  fileId: string,
) {
  const file = scope.readable.includes(id)
    ? await db.propertyFile.findFirst({
        where: { id: fileId, propertyId: id, property: { deletedAt: null } },
      })
    : null;
  if (!file || (isPrivate(file.kind) && !scope.editable.includes(id)))
    throw new AppError("NOT_FOUND");
  return {
    bytes: await readStoredFile(file.storageKey),
    name: file.fileName,
    type: file.mimeType,
  };
}
