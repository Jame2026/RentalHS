import { randomUUID } from "node:crypto";
import type { FileCategory, PrismaClient } from "@prisma/client";
import { AppError } from "../../errors/app-error";
import {
  putObject,
  readObject,
  removeObject,
} from "../../integrations/storage/object-store";

const day = 24 * 60 * 60 * 1000;
export const unusedAfterMs = day;
const keepDeletedMs = 30 * day;

const imageExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

/** The real type, read from the first bytes. SVG can hold scripts: refused. */
export function imageType(bytes: Uint8Array) {
  const head = Buffer.from(bytes.subarray(0, 12)).toString("latin1");
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("RIFF") && head.slice(8) === "WEBP") return "image/webp";
  return null;
}

type NewFile = {
  folder: `private/${string}`;
  uploadedById: string;
  organizationId: string | null;
};

/**
 * Stores bytes under a random name and returns the file ID. The row comes
 * first, as pending, so a failed upload leaves a trace that purgeFiles clears.
 */
async function store(
  db: PrismaClient,
  bytes: Uint8Array,
  type: { mimeType: string; extension: string; category: FileCategory },
  { folder, ...owner }: NewFile,
) {
  const id = randomUUID();
  const key = `${folder}/${id}.${type.extension}`;
  const { mimeType, category } = type;
  await db.storedFile.create({
    data: { id, key, mimeType, category, sizeBytes: bytes.length, ...owner },
  });
  await putObject(key, bytes, mimeType);
  await db.storedFile.update({ where: { id }, data: { status: "ready" } });
  return id;
}

export async function storeImage(
  db: PrismaClient,
  bytes: Uint8Array,
  file: NewFile,
) {
  const mimeType = imageType(bytes);
  if (!mimeType) throw new AppError("UNSUPPORTED_MEDIA");
  const extension = imageExtensions[mimeType];
  return store(db, bytes, { mimeType, extension, category: "photo" }, file);
}

/** The original of a file in this folder. The caller checks access first. */
export async function readFileIn(
  db: Pick<PrismaClient, "storedFile">,
  folder: string,
  id: string,
) {
  const file = await db.storedFile.findFirst({
    where: { id, status: "ready", key: { startsWith: folder + "/" } },
  });
  if (!file) throw new AppError("NOT_FOUND");
  return { bytes: await readObject(file.key), type: file.mimeType };
}

/** Removes failed uploads after a day and deleted files after 30 days. */
export async function purgeFiles(db: PrismaClient, now = Date.now()) {
  const files = await db.storedFile.findMany({
    where: {
      OR: [
        { status: "pending", createdAt: { lt: new Date(now - day) } },
        { status: "deleted", deletedAt: { lt: new Date(now - keepDeletedMs) } },
      ],
    },
    select: { id: true, key: true, publicKey: true },
    take: 100,
  });
  for (const { id, key, publicKey } of files) {
    // The row goes last, so an interrupted purge is repeated.
    if (publicKey) await removeObject(publicKey);
    await removeObject(key);
    await db.storedFile.delete({ where: { id } });
  }
}
