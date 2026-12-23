import {
  changeSchema,
  choiceSchema,
  updateChoices,
} from "@/shared/schemas/inventory-choices";
import { permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };
async function manager(id: string) {
  const actor = await requireAuth();
  if (!permittedProperties(actor, "inventory:manage").includes(id))
    throw new AppError("FORBIDDEN");
  if (!(await prisma.property.count({ where: { id, archivedAt: null } })))
    throw new AppError("NOT_FOUND");
  return { userId: actor.userId, key: "inventory-choices:" + id };
}
export const getChoices = (_: Request, { params }: Context) =>
  handleRequest(async () => {
    const { id } = await params;
    if (application.demo) return Response.json({ version: 0 }, { headers });
    const { key } = await manager(id);
    const row = await prisma.setting.findUnique({ where: { key } });
    return Response.json(choiceSchema.parse(row?.value ?? { version: 0 }), {
      headers,
    });
  });
export const saveChoices = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    if (application.demo) throw new AppError("FORBIDDEN");
    const { id } = await params;
    const { userId, key } = await manager(id);
    const input = changeSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    const result = await prisma.$transaction(async (tx) => {
      const row = await tx.setting.findUnique({ where: { key } });
      const current = choiceSchema.parse(row?.value ?? { version: 0 });
      const value = updateChoices(current, input.data);
      if (!value) throw new AppError("CONFLICT");
      const saved = row
        ? await tx.setting.updateMany({
            where: {
              key,
              value: { path: ["version"], equals: current.version },
            },
            data: { value },
          })
        : await tx.setting.createMany({
            data: [{ key, value }],
            skipDuplicates: true,
          });
      if (!saved.count) throw new AppError("CONFLICT");
      await tx.auditLog.create({
        data: {
          userId,
          action: "inventory.choices.update",
          entity: "setting",
          entityId: key,
          metadata: {
            propertyId: id,
            field: input.data.field,
            version: value.version,
            count: input.data.values.length,
          },
        },
      });
      return value;
    });
    return Response.json(result, { headers });
  });
