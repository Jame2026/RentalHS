import { isDeepStrictEqual } from "node:util";
import { logActivity } from "../audit-logs/activity.service";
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
  copyObject,
  publicUrl,
  removeObject,
} from "../../integrations/storage/object-store";
import { logger } from "../../lib/logger";
import {
  purgeFiles,
  readFileIn,
  storeImage,
  unusedAfterMs,
} from "../files/file.service";
import type { AdminActor } from "../users/user.policy";

const settingKey = "login-page";
const draftFolder = "private/platform/drafts";
const publicFolder = "public/login";

export const canEditLoginPage = (actor: AdminActor) =>
  actor.role === "super_admin" || actor.userId === application.ownerId;

export async function loadLoginPage(db: Pick<PrismaClient, "setting">) {
  const row = await db.setting.findUnique({ where: { key: settingKey } });
  return readLoginPage(row?.value);
}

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

const publicKeyOf = (key: string) => key.replace(draftFolder, publicFolder);

/** Stores a picture. Visitors cannot open it until it is published. */
export async function storeLoginImage(
  db: PrismaClient,
  actor: AdminActor,
  bytes: Uint8Array,
) {
  if (!canEditLoginPage(actor)) throw new AppError("FORBIDDEN");
  if (bytes.length > maxLoginImageBytes) throw new AppError("INVALID_INPUT");
  const id = await storeImage(db, bytes, {
    folder: draftFolder,
    uploadedById: actor.userId,
    organizationId: null,
  });
  return loginImagePath + id;
}

export const readLoginImage = (db: PrismaClient, id: string) =>
  readFileIn(db, draftFolder, id);

export async function withPublicImages(
  db: Pick<PrismaClient, "storedFile">,
  settings: LoginPageSettings,
): Promise<LoginPageSettings> {
  const files = await db.storedFile.findMany({
    where: { id: { in: imageIds(settings) }, publicKey: { not: null } },
    select: { id: true, publicKey: true },
  });
  const urls = new Map(files.map((f) => [f.id, publicUrl(f.publicKey!)]));
  const address = <T extends string | null>(image: T): T | string =>
    urls.get(uploadedImageId(image) ?? "") ?? image;
  return {
    ...settings,
    slides: settings.slides.map((slide) => ({
      ...slide,
      image: address(slide.image),
    })),
    logo: address(settings.logo),
    logoLight: address(settings.logoLight),
  };
}

export async function saveLoginPage(
  db: PrismaClient,
  actor: AdminActor,
  input: LoginPageSettings,
): Promise<LoginPageSettings> {
  if (!canEditLoginPage(actor)) throw new AppError("FORBIDDEN");
  const used = [...new Set(imageIds(input))];
  const visible = imageIds(published(input));
  const inDrafts = { key: { startsWith: draftFolder + "/" } };
  const files = await db.storedFile.findMany({
    where: { ...inDrafts, id: { in: used }, status: "ready" },
  });
  if (files.length !== used.length) throw new AppError("INVALID_INPUT");

  // Copies exist before the page refers to them, and go after it stops.
  const added = files.filter((f) => !f.publicKey && visible.includes(f.id));
  for (const { key } of added) await copyObject(key, publicKeyOf(key));
  const value = { ...input, version: input.version + 1 };
  try {
    const hidden = await db.$transaction(async (tx) => {
      const previous = await loadLoginPage(tx);
      const result =
        input.version === 0
          ? await tx.setting.createMany({
            data: [{ key: settingKey, value }],
            skipDuplicates: true,
          })
          : await tx.setting.updateMany({
            where: {
              key: settingKey,
              value: { path: ["version"], equals: input.version },
            },
            data: { value },
          });
      if (!result.count) throw new AppError("CONFLICT");
      for (const { id, key } of added)
        await tx.storedFile.update({
          where: { id },
          data: { publicKey: publicKeyOf(key) },
        });
      const gone = {
        ...inDrafts,
        id: { notIn: visible },
        publicKey: { not: null },
      };
      const rows = await tx.storedFile.findMany({ where: gone });
      await tx.storedFile.updateMany({
        where: gone,
        data: { publicKey: null },
      });
      // A day's grace keeps another administrator's unsaved uploads.
      await tx.storedFile.updateMany({
        where: {
          ...inDrafts,
          id: { notIn: used },
          status: "ready",
          createdAt: { lt: new Date(Date.now() - unusedAfterMs) },
        },
        data: { status: "deleted", deletedAt: new Date() },
      });
      // Only send change markers, never page copy, image paths or the revision.
      const changed: Record<string, boolean> = {};
      for (const key of Object.keys(input) as (keyof LoginPageSettings)[]) {
        if (key !== "version" && !isDeepStrictEqual(previous[key], input[key]))
          changed[key] = true;
      }
      await logActivity(tx, {
        actorId: actor.userId,
        action: "settings.login_page.update",
        organizationId: null,
        propertyId: null,
        recordId: settingKey,
        before: {},
        after: changed,
      });
      return rows;
    });
    await tidy(async () => {
      for (const { key } of hidden) await removeObject(publicKeyOf(key));
      await purgeFiles(db);
    });
  } catch (error) {
    await tidy(async () => {
      // Another administrator may have published the same picture meanwhile.
      const unused = await db.storedFile.findMany({
        where: { id: { in: added.map((f) => f.id) }, publicKey: null },
      });
      for (const { key } of unused) await removeObject(publicKeyOf(key));
    });
    throw error;
  }
  return value;
}

// A leftover object is harmless; it must not fail a save that succeeded.
const tidy = (run: () => Promise<void>) =>
  run().catch((error) => logger.error("Login image cleanup failed", error));
