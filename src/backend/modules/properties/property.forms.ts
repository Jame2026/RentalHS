import { logActivity } from "../audit-logs/activity.service.ts";
import { isDeepStrictEqual } from "node:util";
import { stockCatalog, assetCatalog } from "@/shared/schemas/inventory-forms";
import { z } from "zod";
import {
  formsSchema,
  initialForms,
  readCatalog,
} from "@/shared/schemas/property-forms";
import {
  initialRoomForms,
  readRoomCatalog,
  roomFormsSchema,
} from "@/shared/schemas/room-forms";
import type { FormCatalog } from "@/shared/schemas/form-templates";
import { mayCreateProperty, permittedProperties } from "../../auth/authorize";
import type { Principal } from "../../auth/roles";
import { application } from "../../config/application";
import { requireAuth } from "../../guards/require-auth";
import { prisma } from "../../database/prisma";
import { handleRequest } from "../../errors/error-handler";
import { AppError } from "../../errors/app-error";
import { readJson } from "../../lib/response";

const headers = { "Cache-Control": "private, no-store" };

/** GET and PATCH handlers for one record type's personal form templates. */
function templateRoutes(options: {
  kind: "property" | "room" | "stock" | "asset";
  allowed: (actor: Principal) => boolean;
  schema: z.ZodType<FormCatalog>;
  initial: FormCatalog;
  read: (value: unknown) => FormCatalog;
}) {
  const { kind, allowed, schema, initial, read } = options;
  async function owner() {
    if (application.demo) return null;
    const actor = await requireAuth();
    if (!allowed(actor)) throw new AppError("FORBIDDEN");
    return {
      organizationId: actor.organizationId,
      userId: actor.userId,
      key: kind + "-forms:" + actor.userId,
    };
  }
  const get = () =>
    handleRequest(async () => {
      const scope = await owner();
      const row = scope
        ? await prisma.setting.findUnique({ where: { key: scope.key } })
        : null;
      const catalog = row ? read(row.value) : initial;
      return Response.json({ ...catalog, sample: !scope }, { headers });
    });
  const update = (request: Request) =>
    handleRequest(async () => {
      const scope = await owner();
      const parsed = schema.safeParse(await readJson(request));
      if (!parsed.success) throw new AppError("INVALID_INPUT");
      const { version, forms } = parsed.data;
      const value = { version: version + 1, forms };
      if (scope) {
        const { key, userId } = scope;
        await prisma.$transaction(async (tx) => {
          const saved = await tx.setting.findUnique({
            where: { key },
            select: { value: true },
          });
          const previous = saved ? read(saved.value) : initial;
          if (previous.version !== version) throw new AppError("CONFLICT");
          const result =
            version === 0
              ? await tx.setting.createMany({
                  data: [{ key, value }],
                  skipDuplicates: true,
                })
              : await tx.setting.updateMany({
                  where: { key, value: { path: ["version"], equals: version } },
                  data: { value },
                });
          if (!result.count) throw new AppError("CONFLICT");
          if (isDeepStrictEqual(previous.forms, forms)) return;
          await logActivity(tx, {
            actorId: userId,
            action: kind + ".forms.update",
            organizationId: scope.organizationId,
            recordId: key,
            before: { forms: previous.forms },
            after: { forms },
          });
          await tx.auditLog.create({
            data: {
              userId,
              action: kind + ".forms.update",
              entity: "setting",
              entityId: key,
              metadata: { version: value.version, count: forms.length },
            },
          });
        });
      }
      return Response.json({ ...value, sample: !scope }, { headers });
    });
  return { get, update };
}

const propertyForms = templateRoutes({
  kind: "property",
  allowed: mayCreateProperty,
  schema: formsSchema,
  initial: initialForms,
  read: readCatalog,
});
export const getForms = propertyForms.get;
export const updateForms = propertyForms.update;

const roomForms = templateRoutes({
  kind: "room",
  allowed: (actor) => permittedProperties(actor, "rooms:create").length > 0,
  schema: roomFormsSchema,
  initial: initialRoomForms,
  read: readRoomCatalog,
});
export const getRoomForms = roomForms.get;
export const updateRoomForms = roomForms.update;
export const stockForms = templateRoutes({
  kind: "stock",
  allowed: (actor) => permittedProperties(actor, "inventory:manage").length > 0,
  ...stockCatalog,
});
export const assetForms = templateRoutes({
  kind: "asset",
  allowed: (actor) => permittedProperties(actor, "inventory:manage").length > 0,
  ...assetCatalog,
});
