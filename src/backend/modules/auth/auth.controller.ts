import { z } from "zod";
import { getAccountSession } from "../../auth/session";
import { application } from "../../config/application";
import { recoverySchema, resetSchema } from "@/shared/schemas/auth.schema";
import { signUpSchema } from "@/shared/schemas/user-admin.schema";
import { idSchema } from "@/shared/utils/validation";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { mailSender } from "../../integrations/email/smtp";
import { requestLocale } from "../../lib/request-locale";
import { readJson, noContent } from "../../lib/response";
import { clientAddress } from "../../server/request-context";
import { signUp } from "../users/user.signup";
import { requestRecovery, resetPassword } from "./recovery.service";
import { disableAccount } from "./account.service";
import { prisma } from "../../database/prisma";
import { acceptInvitation, confirmEmail } from "../users/user.actions";
import { throttle } from "./security";
import { logger } from "../../lib/logger";

function checkOrigin(request: Request) {
  if (application.demo) throw new AppError("FORBIDDEN");
  const origin = request.headers.get("origin");
  const expected = new URL(process.env.AUTH_URL || request.url).origin;
  if (
    origin !== expected ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    throw new AppError("FORBIDDEN");
}

export function forgotPassword(request: Request) {
  return handleRequest(async () => {
    checkOrigin(request);
    const input = recoverySchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    if (!(await throttle("forgot", "global", 60, 60)))
      throw new AppError("TOO_MANY_REQUESTS");
    const locale = requestLocale(request);
    // Delivery and account lookup happen after the same response for every address.
    setImmediate(async () => {
      try {
        await requestRecovery(input.data.email, locale);
      } catch (error) {
        logger.error("Recovery delivery failed", error);
      }
    });
    return new Response(null, {
      status: 202,
      headers: { "Cache-Control": "no-store" },
    });
  });
}

export function register(request: Request) {
  return handleRequest(async () => {
    checkOrigin(request);
    // Without email nobody could finish; the page says so instead of a form.
    if (!mailSender()) throw new AppError("FORBIDDEN");
    const input = signUpSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    if (
      !(await throttle("sign-up", "global", 60, 60)) ||
      !(await throttle("sign-up-ip", clientAddress() ?? "unknown", 10, 3600))
    )
      throw new AppError("TOO_MANY_REQUESTS");
    const locale = requestLocale(request);
    // As for recovery: every address gets the same response, equally fast.
    setImmediate(() =>
      signUp(prisma, input.data, locale).catch((error) =>
        logger.error("Sign-up failed", error),
      ),
    );
    return new Response(null, {
      status: 202,
      headers: { "Cache-Control": "no-store" },
    });
  });
}

export function reset(request: Request) {
  return handleRequest(async () => {
    checkOrigin(request);
    const input = resetSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    if (!(await throttle("reset", "global", 60, 60)))
      throw new AppError("TOO_MANY_REQUESTS");
    await resetPassword(input.data.token, input.data.password);
    return noContent();
  });
}

// The invited user sets their own password from the emailed link.
export function acceptInvite(request: Request) {
  return handleRequest(async () => {
    checkOrigin(request);
    const input = resetSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    if (!(await throttle("invite", "global", 60, 60)))
      throw new AppError("TOO_MANY_REQUESTS");
    await acceptInvitation(prisma, input.data.token, input.data.password);
    return noContent();
  });
}

export function verifyEmail(request: Request) {
  return handleRequest(async () => {
    checkOrigin(request);
    const input = resetSchema
      .pick({ token: true })
      .safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    if (!(await throttle("verify-email", "global", 60, 60)))
      throw new AppError("TOO_MANY_REQUESTS");
    await confirmEmail(prisma, input.data.token);
    return noContent();
  });
}

export function disable(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handleRequest(async () => {
    checkOrigin(request);
    const actor = await getAccountSession();
    if (!actor?.user?.id) throw new AppError("UNAUTHENTICATED");
    const input = z.strictObject({ id: idSchema }).safeParse(await params);
    if (!input.success) throw new AppError("INVALID_INPUT");
    await disableAccount(actor.user.id, input.data.id);
    return noContent();
  });
}
