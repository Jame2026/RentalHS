import { z } from "zod";
import {
  homepageDefaults,
  homepageImagePath,
  homepageSettingsSchema,
  maxHomepageImageBytes,
  readHomepageSettings,
  type HomepageAdmin,
  type HomepageSettings,
} from "@/shared/schemas/homepage.schema";
import { application } from "../../config/application";
import { ownerPrisma, prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import {
  readStoredFile,
  saveFile,
} from "../../integrations/storage/private-files";
import { logger } from "../../lib/logger";
import { readJson } from "../../lib/response";
import { detectType } from "../contracts/contract.documents";
import { canEditLoginPage } from "../login-page/login-page.service";
import { loadAdminActor } from "../users/user.repository";

const settingKey = "homepage";
const folder = "homepage";
const headers = { "Cache-Control": "private, no-store" };

function detectHomepageImageType(bytes: Uint8Array): string | null {
  const detected = detectType(bytes);
  if (detected?.type === "image/jpeg" || detected?.type === "image/png") {
    return detected.type;
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

async function administrator() {
  const actor = await loadAdminActor(prisma, await requireAuth());
  if (!canEditLoginPage(actor)) throw new AppError("FORBIDDEN");
  return actor;
}

async function loadHomepage(
  db: typeof prisma = ownerPrisma,
): Promise<HomepageSettings> {
  const row = await db.setting.findUnique({ where: { key: settingKey } });
  return readHomepageSettings(row?.value);
}

export function getPublicHomepage() {
  return handleRequest(async () => {
    const settings = application.demo
      ? homepageDefaults
      : await loadHomepage().catch((error) => {
          logger.error("Homepage settings unavailable", error);
          return homepageDefaults;
        });
    return Response.json(settings, {
      headers: { "Cache-Control": "no-store" },
    });
  });
}

export function getHomepageSettings() {
  return handleRequest(async () => {
    const demo = application.demo;
    if (!demo) await administrator();
    const settings = demo ? homepageDefaults : await loadHomepage(prisma);
    const body: HomepageAdmin = { ...settings, sample: demo };
    return Response.json(body, { headers });
  });
}

export function putHomepageSettings(request: Request) {
  return handleRequest(async () => {
    const demo = application.demo;
    if (!demo) await administrator();
    const parsed = homepageSettingsSchema.safeParse(await readJson(request));
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    if (demo) {
      const body: HomepageAdmin = { ...parsed.data, sample: true };
      return Response.json(body, { headers });
    }
    const next: HomepageSettings = {
      ...parsed.data,
      version: parsed.data.version + 1,
    };
    await prisma.setting.upsert({
      where: { key: settingKey },
      create: { key: settingKey, value: next },
      update: { value: next },
    });
    const body: HomepageAdmin = { ...next, sample: false };
    return Response.json(body, { headers });
  });
}

export function postHomepageImage(request: Request) {
  return handleRequest(async () => {
    if (application.demo) throw new AppError("FORBIDDEN");
    await administrator();
    const length = Number(request.headers.get("content-length"));
    if (length && length > maxHomepageImageBytes) {
      await request.body?.pipeTo(new WritableStream());
      throw new AppError("INVALID_INPUT");
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.length || bytes.length > maxHomepageImageBytes) {
      throw new AppError("INVALID_INPUT");
    }
    if (!detectHomepageImageType(bytes)) {
      throw new AppError("INVALID_INPUT");
    }
    const key = await saveFile(folder, bytes);
    const id = key.slice(folder.length + 1);
    return Response.json(
      { image: `${homepageImagePath}${id}` },
      { status: 201, headers },
    );
  });
}

export function getHomepageImage(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleRequest(async () => {
    if (application.demo) throw new AppError("NOT_FOUND");
    const id = z.uuid().safeParse((await context.params).id);
    if (!id.success) throw new AppError("NOT_FOUND");
    const url = `${homepageImagePath}${id.data}`;
    const current = await loadHomepage();
    const isPublished = current.heroImage === url;
    if (!isPublished) {
      await administrator();
    }
    const bytes = await readStoredFile(`${folder}/${id.data}`).catch(() => {
      throw new AppError("NOT_FOUND");
    });
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Cache-Control": isPublished
          ? "public, max-age=300"
          : "private, no-store",
        "Content-Type": detectHomepageImageType(bytes) ?? "image/jpeg",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
