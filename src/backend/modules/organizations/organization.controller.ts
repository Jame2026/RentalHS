import { organizationSchema } from "@/shared/schemas/user-admin.schema";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import { createOrganization } from "./organization.service";

export function postOrganization(request: Request) {
  return handleRequest(async () => {
    if (application.demo) throw new AppError("FORBIDDEN");
    const { userId } = await requireAuth();
    const input = organizationSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    const id = await createOrganization(prisma, userId, input.data.name);
    return Response.json({ id }, { status: 201 });
  });
}
