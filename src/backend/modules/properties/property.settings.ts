import { logExport } from "../audit-logs/export.activity";
import { z } from "zod";
import {
  propertySettingsSchema,
  settingsRecord,
  settingsValues,
  validateSettings,
} from "@/shared/schemas/property-settings";
import { propertyUpdateSchema } from "@/shared/schemas/property.schema";
import {
  authorize,
  mayCreateProperty,
  permittedProperties,
} from "../../auth/authorize";
import { application } from "../../config/application";
import { requireAuth } from "../../guards/require-auth";
import { prisma } from "../../database/prisma";
import { handleRequest } from "../../errors/error-handler";
import { AppError } from "../../errors/app-error";
import { readJson } from "../../lib/response";
import { createProperty, updateProperty } from "./property.actions";
import { propertyWorkbook, readPropertyWorkbook } from "./property.workbook";
import { resolveProperty } from "./index";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };
const current = async () => (application.demo ? null : requireAuth());
const invalid = (errors: unknown) =>
  Response.json({ error: "INVALID_INPUT", errors }, { headers, status: 422 });
const detail = (id: string, actor: Awaited<ReturnType<typeof current>>) =>
  resolveProperty(id, { q: "", page: 1 }, actor);

export const readSettings = (_request: Request, { params }: Context) =>
  handleRequest(async () => {
    const property = await detail((await params).id, await current());
    return Response.json(
      {
        id: property.id,
        version: property.version,
        ...settingsRecord(property.profile),
      },
      { headers },
    );
  });

export const downloadWorkbook = (_request: Request, context?: Context) =>
  handleRequest(async () => {
    const actor = await current();
    const property = context
      ? await detail((await context.params).id, actor)
      : null;
    if (property && !property.profile.billing) throw new AppError("FORBIDDEN");
    const book = await propertyWorkbook(property?.profile);
    const bytes = new Uint8Array(await book.xlsx.writeBuffer());
    const response = new Response(bytes, {
      headers: {
        ...headers,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="RHMS-Property-v4.xlsx"',
        "X-Content-Type-Options": "nosniff",
      },
    });
    if (property) await logExport("property.export", property.id, [property.id]);
    return response;
  });

async function upload(request: Request) {
  const size = Number(request.headers.get("content-length"));
  if (!size || size > 2065536) throw new AppError("INVALID_INPUT");
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size || file.size > 2000000)
    throw new AppError("INVALID_INPUT");
  return readPropertyWorkbook(await file.arrayBuffer()).catch(() => {
    throw new AppError("INVALID_INPUT");
  });
}

export const saveSettings = (request: Request, context?: Context) =>
  handleRequest(async () => {
    const actor = await current();
    const importing = new URL(request.url).pathname.endsWith("/import");
    let id = context ? (await context.params).id : "";
    if (actor && !id && !mayCreateProperty(actor))
      throw new AppError("FORBIDDEN");
    const workbook = importing ? await upload(request) : undefined;
    if (workbook?.errors.length) return invalid(workbook.errors);
    const body = importing ? undefined : await readJson(request);
    const version = z.object({ version: z.iso.datetime() }).safeParse(body);
    if (id && !version.success) throw new AppError("INVALID_INPUT");
    const parsed = workbook?.data
      ? { success: true as const, data: workbook.data }
      : propertySettingsSchema.safeParse(
          id
            ? Object.fromEntries(
                Object.entries(body as object).filter(
                  ([key]) => key !== "version",
                ),
              )
            : body,
        );
    if (!parsed.success)
      return invalid(
        parsed.error.issues.map((i) => ({
          key: i.path.join("."),
          message: i.message,
        })),
      );
    const input = parsed.data;
    if (importing && input.code && actor) {
      const match = await prisma.property.findFirst({
        where: {
          code: input.code,
          deletedAt: null,
          id: { in: permittedProperties(actor, "properties:manage") },
        },
        select: { id: true, archivedAt: true },
      });
      if (match?.archivedAt) throw new AppError("CONFLICT");
      id = match?.id ?? "";
    }
    const existing = id ? await detail(id, actor) : null;
    if (
      existing &&
      (!existing.can.edit || !existing.can.billing || !existing.profile.billing)
    )
      throw new AppError("FORBIDDEN");
    if (!actor)
      return Response.json({ id: id || "demo", sample: true }, { headers });
    const source = importing ? "property.import" : "property.settings";
    if (existing) {
      const merged = validateSettings(settingsValues(input), existing.profile);
      if (!merged.data) return invalid(merged.errors);
      const update = propertyUpdateSchema.safeParse({
        ...merged.data,
        version: version.success ? version.data.version : existing.version,
      });
      if (!update.success) throw new AppError("INVALID_INPUT");
      await updateProperty(
        prisma,
        {
          userId: actor.userId,
          propertyIds: permittedProperties(actor, "properties:update"),
        },
        id,
        update.data,
        authorize(actor, "billing:configure", id),
        undefined,
        source,
      );
    } else id = await createProperty(prisma, actor, input, undefined, source);
    return Response.json(
      { id, sample: false },
      { headers, status: existing ? 200 : 201 },
    );
  });
