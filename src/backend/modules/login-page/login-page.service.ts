import type { PrismaClient } from "@prisma/client";
import {
  enabledSlides,
  loginImagePath,
  maxLoginImageBytes,
  readLoginPage,
  uploadedImageId,
  type LoginPageSettings,
} from "@/shared/schemas/login-page.schema";
import { application } from "../../config/application";
import { AppError } from "../../errors/app-error";
import {
  readStoredFile,
  saveFile,
  storedFileExists,
  sweepFiles,
} from "../../integrations/storage/private-files";
import { logger } from "../../lib/logger";
import type { AdminActor } from "../users/user.policy";

const key = "login-page";
const folder = "login";
const day = 24 * 60 * 60 * 1000;

// One sign-in page serves every organization, so an organization's owner is
// not enough: only a Super Admin or this installation's owner may change it.
export const canEditLoginPage = (actor: AdminActor) =>
  actor.role === "super_admin" || actor.userId === application.ownerId;

export async function loadLoginPage(db: Pick<PrismaClient, "setting">) {
  const row = await db.setting.findUnique({ where: { key } });
  return readLoginPage(row?.value);
}

/** The settings a signed-out visitor may see. */
export function published(settings: LoginPageSettings): LoginPageSettings {
  return { ...settings, slides: enabledSlides(settings) };
}

const imageIds = (settings: LoginPageSettings) =>
  [
    ...settings.slides.map((slide) => slide.image),
    settings.logo,
    settings.logoLight,
  ]
    .map(uploadedImageId)
    .filter((id) => id !== null);

/** The real type, read from the first bytes. SVG can hold scripts: refused. */
export function imageType(bytes: Uint8Array) {
  const head = Buffer.from(bytes.subarray(0, 12)).toString("latin1");
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("RIFF") && head.slice(8) === "WEBP") return "image/webp";
  return null;
}

/** Stores a picture. Visitors cannot open it until it is published. */
export async function storeLoginImage(actor: AdminActor, bytes: Uint8Array) {
  if (!canEditLoginPage(actor)) throw new AppError("FORBIDDEN");
  if (bytes.length > maxLoginImageBytes) throw new AppError("INVALID_INPUT");
  if (!imageType(bytes)) throw new AppError("UNSUPPORTED_MEDIA");
  const stored = await saveFile(folder, bytes);
  return loginImagePath + stored.slice(folder.length + 1);
}

export async function publishedImage(
  db: Pick<PrismaClient, "setting">,
  id: string,
) {
  if (!imageIds(published(await loadLoginPage(db))).includes(id))
    throw new AppError("NOT_FOUND");
  return readImage(id);
}

export async function readImage(id: string) {
  const bytes = await readStoredFile(`${folder}/${id}`).catch(() => null);
  const type = bytes && imageType(bytes);
  if (!type) throw new AppError("NOT_FOUND");
  return { bytes, type };
}

export async function saveLoginPage(
  db: PrismaClient,
  actor: AdminActor,
  input: LoginPageSettings,
): Promise<LoginPageSettings> {
  if (!canEditLoginPage(actor)) throw new AppError("FORBIDDEN");
  const ids = imageIds(input);
  for (const id of ids)
    if (!(await storedFileExists(`${folder}/${id}`)))
      throw new AppError("INVALID_INPUT");
  const value = { ...input, version: input.version + 1 };
  await db.$transaction(async (tx) => {
    const result =
      input.version === 0
        ? await tx.setting.createMany({
            data: [{ key, value }],
            skipDuplicates: true,
          })
        : await tx.setting.updateMany({
            where: {
              key,
              value: { path: ["version"], equals: input.version },
            },
            data: { value },
          });
    if (!result.count) throw new AppError("CONFLICT");
    await tx.auditLog.create({
      data: {
        userId: actor.userId,
        action: "login-page.update",
        entity: "setting",
        entityId: key,
        metadata: { version: value.version, slides: value.slides.length },
      },
    });
  });
  // Replaced pictures and uploads that were never saved. A day's grace keeps
  // another administrator's unsaved uploads.
  await sweepFiles(folder, new Set(ids), day).catch((error) =>
    logger.error("Login image cleanup failed", error),
  );
  return value;
}
