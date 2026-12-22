import { oncePerRequest } from "../../server/request-context";
import { z } from "zod";
import {
  propertyFileSchema,
  propertyListSchema,
  propertyRoomsSchema,
  propertySchema,
  propertyUpdateSchema,
  type PropertyRoomsQuery,
} from "@/shared/schemas/property.schema";
import type { Permission } from "@/shared/constants/permissions";
import type {
  PropertyActionResult,
  PropertyDetail,
  PropertyExportRecord,
  PropertyList,
} from "@/shared/types/property.types";
import { mayCreateProperty, permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import type { Principal } from "../../auth/roles";
import { readJson } from "../../lib/response";
import { startDueRenewals } from "../contracts/contract.rollover";
import {
  archiveProperty,
  createProperty,
  deleteProperty,
  restoreProperty,
  updateProperty,
} from "./property.actions";
import { maxDocumentBytes } from "@/shared/schemas/contract.schema";
import {
  addPropertyFile,
  openPropertyFile,
  removePropertyFile,
} from "./property.files";
import {
  listProperties,
  listPropertyExportRecords,
  propertyDetail,
} from "./property.queries";
import { samplePropertyDetail, samplePropertyRow } from "./property.sample";

type Context = { params: Promise<{ id: string }> };

// List and export data share one authorization and renewal check per request.
const preparePropertyList = oncePerRequest(async () => {
  const actor = await requireAuth();
  await startDueRenewals(prisma);
  return actor;
});

// Everyone signed in may open the list; it shows only their properties.
export async function getProperties(archived: boolean): Promise<PropertyList> {
  if (application.demo)
    return {
      rows: archived
        ? []
        : [{ ...samplePropertyRow(), canEdit: true, canArchive: true }],
      archived,
      canCreate: true,
      sample: true,
    };
  const actor = await preparePropertyList();
  const editable = new Set(permittedProperties(actor, "properties:update"));
  const managed = new Set(permittedProperties(actor, "properties:manage"));
  const rows = await listProperties(
    prisma,
    permittedProperties(actor, "properties:read"),
    archived,
  );
  return {
    rows: rows.map((row) => ({
      ...row,
      canEdit: !row.archived && editable.has(row.id),
      canArchive: managed.has(row.id),
    })),
    archived,
    canCreate: mayCreateProperty(actor),
    sample: false,
  };
}

export async function getPropertyExportRecords(
  archived: boolean,
): Promise<PropertyExportRecord[]> {
  if (application.demo) {
    if (archived) return [];
    const sample = samplePropertyDetail("demo", { q: "", page: 1 });
    return sample
      ? [{ id: sample.id, canBill: true, values: sample.profile }]
      : [];
  }
  const actor = await preparePropertyList();
  return listPropertyExportRecords(
    prisma,
    permittedProperties(actor, "properties:read"),
    permittedProperties(actor, "contracts:read"),
    archived,
  );
}

// A property outside the user's own is reported as absent.
export async function resolveProperty(
  id: string,
  query: PropertyRoomsQuery,
  actor: Principal | null,
): Promise<PropertyDetail> {
  const found =
    actor === null
      ? samplePropertyDetail(id, query)
      : await loadProperty(id, query, actor);
  if (!found) throw new AppError("NOT_FOUND");
  return found;
}

async function loadProperty(
  id: string,
  query: PropertyRoomsQuery,
  actor: Principal,
) {
  const scope = (permission: Permission) =>
    permittedProperties(actor, permission);
  await startDueRenewals(prisma);
  const found = await propertyDetail(
    prisma,
    {
      readable: scope("properties:read"),
      roomManaged: scope("rooms:create"),
      editable: scope("properties:update"),
      managed: scope("properties:manage"),
      billing: scope("billing:configure"),
      contracts: scope("contracts:read"),
    },
    id,
    query,
  );
  return found && { ...found, sample: false };
}

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}
const query = (request: Request) =>
  Object.fromEntries(
    [...new URL(request.url).searchParams].filter(([, value]) => value),
  );

export const readProperties = (request: Request) =>
  handleRequest(async () => {
    if (!application.demo) await requireAuth();
    const { archived } = parse(propertyListSchema, query(request));
    return json(await getProperties(archived));
  });

export const readProperty = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    const actor = application.demo ? null : await requireAuth();
    return json(
      await resolveProperty(
        (await params).id,
        parse(propertyRoomsSchema, query(request)),
        actor,
      ),
    );
  });

// Demo pages have nothing to save, so the change is checked and dropped.
async function change(
  permission: Permission,
  id: string,
  run: (actor: {
    userId: string;
    organizationId: string | null;
    propertyIds: string[];
    billingPropertyIds: string[];
  }) => Promise<unknown>,
) {
  if (application.demo) return json({ id, sample: true });
  const actor = await requireAuth();
  const propertyIds = permittedProperties(actor, permission);
  // Without an ID the change is a new property.
  const allowed = id ? propertyIds.length > 0 : mayCreateProperty(actor);
  if (!allowed) throw new AppError("FORBIDDEN");
  // In reach but not permitted here is a refusal, not an absence.
  if (
    id &&
    !propertyIds.includes(id) &&
    permittedProperties(actor, "properties:read").includes(id)
  )
    throw new AppError("FORBIDDEN");
  const created = await run({
    userId: actor.userId,
    organizationId: actor.organizationId,
    propertyIds,
    billingPropertyIds: permittedProperties(actor, "billing:configure"),
  });
  return json(
    {
      id: typeof created === "string" ? created : id,
      sample: false,
    } satisfies PropertyActionResult,
    typeof created === "string" ? 201 : 200,
  );
}

export const postProperty = (request: Request) =>
  handleRequest(() =>
    change("properties:manage", "", async (actor) =>
      createProperty(
        prisma,
        actor,
        parse(propertySchema, await readJson(request)),
      ),
    ),
  );

export const patchProperty = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    const { id } = await params;
    return change("properties:update", id, async (actor) =>
      updateProperty(
        prisma,
        actor,
        id,
        parse(propertyUpdateSchema, await readJson(request)),
        actor.billingPropertyIds.includes(id),
      ),
    );
  });

export const postArchive = (_request: Request, { params }: Context) =>
  handleRequest(async () => {
    const { id } = await params;
    return change("properties:manage", id, (actor) =>
      archiveProperty(prisma, actor, id),
    );
  });

export const postRestore = (_request: Request, { params }: Context) =>
  handleRequest(async () => {
    const { id } = await params;
    return change("properties:manage", id, (actor) =>
      restoreProperty(prisma, actor, id),
    );
  });

export const removeProperty = (_request: Request, { params }: Context) =>
  handleRequest(async () => {
    const { id } = await params;
    return change("properties:manage", id, (actor) =>
      deleteProperty(prisma, actor, id),
    );
  });

type FileContext = { params: Promise<{ id: string; fileId: string }> };

export const postFile = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    const { id } = await params;
    return change("properties:update", id, async (actor) => {
      const length = Number(request.headers.get("content-length"));
      // Refuse before reading, so an oversized body is never held in memory.
      if (!length || length > maxDocumentBytes + 64 * 1024)
        throw new AppError("INVALID_INPUT");
      const form = await request.formData().catch(() => null);
      const file = form?.get("file");
      if (!(file instanceof File) || !file.size)
        throw new AppError("INVALID_INPUT");
      const input = parse(propertyFileSchema, {
        kind: form?.get("kind"),
        title: form?.get("title"),
        expiresOn: form?.get("expiresOn"),
      });
      const bytes = new Uint8Array(await file.arrayBuffer());
      await addPropertyFile(prisma, actor, id, input, {
        name: file.name,
        bytes,
      });
    });
  });

export const deleteFile = (_request: Request, { params }: FileContext) =>
  handleRequest(async () => {
    const { id, fileId } = await params;
    return change("properties:update", id, (actor) =>
      removePropertyFile(prisma, actor, id, fileId),
    );
  });

export const readFile = (_request: Request, { params }: FileContext) =>
  handleRequest(async () => {
    if (application.demo) throw new AppError("NOT_FOUND");
    const actor = await requireAuth();
    const { id, fileId } = await params;
    const file = await openPropertyFile(
      prisma,
      {
        readable: permittedProperties(actor, "properties:read"),
        editable: permittedProperties(actor, "properties:update"),
      },
      id,
      fileId,
    );
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": file.type,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase())}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
