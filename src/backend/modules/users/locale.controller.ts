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
    await prisma.user.update({
      where: { id },
      data: { locale: input.data.locale },
    });
    return noContent();
  });
