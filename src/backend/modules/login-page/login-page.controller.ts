import {
  loginPageDefaults,
  loginPageSchema,
  maxLoginImageBytes,
  type LoginPageAdmin,
  type PublicLoginPage,
} from "@/shared/schemas/login-page.schema";
import { idSchema } from "@/shared/utils/validation";
import { configuredProviders } from "../../config/env";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { mailSender } from "../../integrations/email/smtp";
import { requireAuth } from "../../guards/require-auth";
import { logger } from "../../lib/logger";
import { readJson } from "../../lib/response";
import { loadAdminActor } from "../users/user.repository";
import {
  canEditLoginPage,
  loadLoginPage,
  published,
  publishedImage,
  readImage,
  saveLoginPage,
  storeLoginImage,
} from "./login-page.service";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };

async function administrator() {
  const actor = await loadAdminActor(prisma, await requireAuth());
  if (!canEditLoginPage(actor)) throw new AppError("FORBIDDEN");
  return actor;
}

// Public. A database problem must not take the sign-in page down with it.
export function getLoginPage() {
  return handleRequest(async () => {
    const settings = application.demo
      ? loginPageDefaults
      : await loadLoginPage(prisma).catch((error) => {
          logger.error("Login page settings unavailable", error);
          return loginPageDefaults;
        });
    const body: PublicLoginPage = {
      ...published(settings),
      providers: configuredProviders(),
      signUp: !application.demo && mailSender() !== null,
    };
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  });
}

// The demo shows the editor with the defaults and saves nothing.
export function getLoginPageSettings() {
  return handleRequest(async () => {
    const demo = application.demo;
    if (!demo) await administrator();
    const settings = demo ? loginPageDefaults : await loadLoginPage(prisma);
    const body: LoginPageAdmin = { ...settings, sample: demo };
    return Response.json(body, { headers });
  });
}

export function putLoginPageSettings(request: Request) {
  return handleRequest(async () => {
    const actor = application.demo ? null : await administrator();
    const parsed = loginPageSchema.safeParse(await readJson(request));
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const saved = actor
      ? await saveLoginPage(prisma, actor, parsed.data)
      : parsed.data;
    const body: LoginPageAdmin = { ...saved, sample: !actor };
    return Response.json(body, { headers });
  });
}

// The body is the picture itself.
export function postLoginImage(request: Request) {
  return handleRequest(async () => {
    if (application.demo) throw new AppError("FORBIDDEN");
    const actor = await administrator();
    const length = Number(request.headers.get("content-length"));
    if (!length || length > maxLoginImageBytes) {
      // Discard it unread in memory; a body left waiting blocks the connection.
      await request.body?.pipeTo(new WritableStream());
      throw new AppError("INVALID_INPUT");
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    const image = await storeLoginImage(actor, bytes);
    return Response.json({ image }, { status: 201, headers });
  });
}

// Public for pictures on the published page. An administrator also sees those
// of disabled slides, for the editor.
export function getLoginImage(_request: Request, { params }: Context) {
  return handleRequest(async () => {
    const id = idSchema.safeParse((await params).id);
    if (!id.success || application.demo) throw new AppError("NOT_FOUND");
    let shared = true;
    const { bytes, type } = await publishedImage(prisma, id.data).catch(
      async (error) => {
        if (!(error instanceof AppError)) throw error;
        shared = false;
        await administrator().catch(() => {
          throw new AppError("NOT_FOUND");
        });
        return readImage(id.data);
      },
    );
    return new Response(new Uint8Array(bytes), {
      headers: {
        // Each upload has its own ID, so its content never changes.
        "Cache-Control": shared
          ? "public, max-age=86400, immutable"
          : "private, no-store",
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
