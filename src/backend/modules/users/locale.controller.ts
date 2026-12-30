import { logActivity } from "../audit-logs/activity.service";
import { lockUser } from "../auth/security";
import { z } from "zod";
import { locales } from "@/shared/constants/locales";
import { getAccountSession } from "../../auth/session";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { noContent, readJson } from "../../lib/response";

const schema = z.strictObject({ locale: z.enum(locales) });

// Remembers the language the signed-in user picked, on every device.
export const putLocale = (request: Request) =>
  handleRequest(async () => {
    if (application.demo) return noContent();
    const id = (await getAccountSession())?.user?.id;
    if (!id) throw new AppError("UNAUTHENTICATED");
    const input = schema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    await prisma.$transaction(async (tx) => {
      if (!(await lockUser(tx, id))) throw new AppError("UNAUTHENTICATED");
      const where = { id };
      const select = { locale: true };
      const before = await tx.user.findUniqueOrThrow({ where, select });
      if (before.locale === input.data.locale) return;
      const after = await tx.user.update({ where, data: input.data, select });
      await logActivity(tx, {
        actorId: id,
        action: "user.locale.update",
        organizationId: null,
        propertyId: null,
        recordId: id,
        before,
        after,
      });
    });
    return noContent();
  });
