import { z } from "zod";
import type { Permission } from "@/shared/constants/permissions";
import { maxDocumentBytes } from "@/shared/schemas/contract.schema";
import {
  transferSchema,
  adjustmentSchema,
  historyQuerySchema,
  inventoryItemSchema,
  inventoryItemUpdateSchema,
  inventoryPageSize,
  inventoryQuerySchema,
  purchaseSchema,
  reversalSchema,
  usageSchema,
  type HistoryQuery,
  type InventoryQuery,
} from "@/shared/schemas/inventory.schema";
import type {
  InventoryActionResult,
  InventoryDetail,
  InventoryList,
} from "@/shared/types/inventory.types";
import { permittedProperties } from "../../auth/authorize";
import type { Principal } from "../../auth/roles";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import {
  listAssetRoomOptions,
  listAssetsForProperties,
} from "../assets/asset.queries";
import {
  transferStock,
  adjustStock,
  buyStock,
  createItem,
  reverseMovement,
  setArchived,
  updateItem,
  useStock as takeStock,
  type InventoryActor,
} from "./inventory.actions";
import {
  inventoryDetail,
  inventorySummary,
  itemRooms,
  listCategories,
  listInventory,
  openProperties,
  type InventoryScope,
} from "./inventory.queries";

type Context = { params: Promise<{ id: string }> };
type MovementContext = {
  params: Promise<{ id: string; movementId: string }>;
};

function scopeOf(actor: Principal): InventoryScope {
  const scope = (permission: Permission) =>
    permittedProperties(actor, permission);
  return {
    readable: scope("inventory:read"),
    usable: scope("inventory:use"),
    managed: scope("inventory:manage"),
    adjustable: scope("inventory:adjust"),
    expenses: scope("expenses:read"),
  };
}

// There is no demo stock: without a database the page shows zeros.
export async function getInventory(
  query: InventoryQuery,
): Promise<InventoryList> {
  if (application.demo)
    return {
      rows: [],
      page: 1,
      limit: inventoryPageSize,
      total: 0,
      summary: { items: 0, low: 0, values: [] },
      properties: [],
      managed: [],
      categories: [],
      canSeeExpenses: true,
      demo: true,
    };
  const scope = scopeOf(await requireAuth());
  const [list, summary, options] = await Promise.all([
    listInventory(prisma, scope, query),
    inventorySummary(prisma, scope),
    inventoryOptions(scope),
  ]);
  return {
    ...list,
    summary,
    ...options,
    canSeeExpenses: scope.expenses.length > 0,
    demo: false,
  };
}

async function inventoryOptions(scope: InventoryScope) {
  const [categories, properties, locations, suppliers] = await Promise.all([
    listCategories(prisma),
    openProperties(prisma, scope.readable),
    prisma.inventoryItem.findMany({
      where: { propertyId: { in: [...scope.managed] } },
      select: {
        propertyId: true,
        storageLocation: true,
        preferredSupplier: true,
      },
      distinct: ["propertyId", "storageLocation", "preferredSupplier"],
    }),
    prisma.expense.findMany({
      where: {
        propertyId: {
          in: scope.managed.filter((id) => scope.expenses.includes(id)),
        },
        supplier: { not: null },
      },
      select: { propertyId: true, supplier: true },
      distinct: ["propertyId", "supplier"],
    }),
  ]);
  return {
    suggestions: [
      ...locations.map((r) => ({
        propertyId: r.propertyId,
        storageLocation: r.storageLocation ?? "",
        preferredSupplier: r.preferredSupplier ?? "",
      })),
      ...suppliers.map((r) => ({
        propertyId: r.propertyId,
        storageLocation: "",
        preferredSupplier: r.supplier ?? "",
      })),
    ],
    categories,
    properties: properties.map(({ id, name }) => ({ id, name })),
    managed: properties.filter(({ id }) => scope.managed.includes(id)),
  };
}

export async function getInventoryOptions() {
  if (application.demo)
    return {
      list: { managed: [], categories: [] },
      demo: true,
      assetManaged: [],
      assetRooms: [],
    };
  const actor = await requireAuth();
  const scope = scopeOf(actor);
  if (!scope.managed.length) throw new AppError("FORBIDDEN");
  const { managed, categories, suggestions } = await inventoryOptions(scope);
  const editable = new Set(permittedProperties(actor, "properties:update"));
  const assetManaged = managed.filter((p) => editable.has(p.id));
  const assetRooms = await listAssetRoomOptions(
    prisma,
    assetManaged.map((p) => p.id),
  );
  return {
    list: { managed, categories, suggestions },
    assetManaged,
    assetRooms,
  };
}

export async function getInventoryView(query: InventoryQuery) {
  const list = await getInventory(query);
  if (application.demo) return { list, assetRooms: [], assets: [] };
  const actor = await requireAuth();
  const readable = new Set(permittedProperties(actor, "properties:read"));
  const editable = new Set(permittedProperties(actor, "properties:update"));
  const [assetRooms, assets] = await Promise.all([
    listAssetRoomOptions(
      prisma,
      list.managed.map((p) => p.id).filter((id) => editable.has(id)),
    ),
    listAssetsForProperties(
      prisma,
      list.properties.map((p) => p.id).filter((id) => readable.has(id)),
    ).catch(() => []),
  ]);
  return {
    list,
    assetRooms,
    assets,
  };
}

// An item outside the user's properties is reported as absent.
export async function getInventoryItem(
  id: string,
  query: HistoryQuery,
): Promise<InventoryDetail> {
  if (application.demo) throw new AppError("NOT_FOUND");
  const scope = scopeOf(await requireAuth());
  const found = await inventoryDetail(prisma, scope, id, query);
  if (!found) throw new AppError("NOT_FOUND");
  return found;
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

// The caller and the properties where they hold the permission. An item they
// can see but not change is a refusal, not an absence.
async function actorFor(permission: Permission, itemId?: string) {
  if (application.demo) throw new AppError("FORBIDDEN");
  const actor = await requireAuth();
  const propertyIds = permittedProperties(actor, permission);
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  if (itemId) {
    const item = await prisma.inventoryItem.findUnique({
      where: { id: itemId },
      select: { propertyId: true },
    });
    const readable = permittedProperties(actor, "inventory:read");
    if (!item || !readable.includes(item.propertyId))
      throw new AppError("NOT_FOUND");
    if (!propertyIds.includes(item.propertyId)) throw new AppError("FORBIDDEN");
  }
  return { userId: actor.userId, propertyIds };
}
const change = (
  permission: Permission,
  params: Context["params"] | null,
  run: (actor: InventoryActor, id: string) => Promise<InventoryActionResult>,
) =>
  handleRequest(async () => {
    const id = params ? (await params).id : "";
    const result = await run(await actorFor(permission, id || undefined), id);
    const created = !result.duplicate && (!!result.movementId || !id);
    return json(result, created ? 201 : 200);
  });

export const getItems = (request: Request) =>
  handleRequest(async () =>
    json(await getInventory(parse(inventoryQuerySchema, query(request)))),
  );
export const getItem = (request: Request, { params }: Context) =>
  handleRequest(async () =>
    json(
      await getInventoryItem(
        (await params).id,
        parse(historyQuerySchema, query(request)),
      ),
    ),
  );
export const getItemRooms = (_request: Request, { params }: Context) =>
  handleRequest(async () => {
    const { id } = await params;
    await actorFor("inventory:use", id);
    const { propertyId } = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id },
      select: { propertyId: true },
    });
    return json(await itemRooms(prisma, propertyId));
  });

export const postItem = (request: Request) =>
  change("inventory:manage", null, async (actor) =>
    createItem(
      prisma,
      actor,
      parse(inventoryItemSchema, await readJson(request)),
    ),
  );
export const patchItem = (request: Request, { params }: Context) =>
  change("inventory:manage", params, async (actor, id) =>
    updateItem(
      prisma,
      actor,
      id,
      parse(inventoryItemUpdateSchema, await readJson(request)),
    ),
  );
export const postArchive = (_request: Request, { params }: Context) =>
  change("inventory:manage", params, (actor, id) =>
    setArchived(prisma, actor, id, true),
  );
export const postRestore = (_request: Request, { params }: Context) =>
  change("inventory:manage", params, (actor, id) =>
    setArchived(prisma, actor, id, false),
  );

// JSON in the "data" field, with an optional receipt file.
async function readPurchase(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data"))
    return { data: await readJson(request), receipt: null };
  const length = Number(request.headers.get("content-length"));
  // Refuse before reading, so an oversized body is never held in memory.
  if (!length || length > maxDocumentBytes + 64 * 1024)
    throw new AppError("INVALID_INPUT");
  try {
    const form = await request.formData();
    const file = form.get("receipt");
    const data: unknown = JSON.parse(String(form.get("data")));
    if (!(file instanceof File) || !file.size) return { data, receipt: null };
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { data, receipt: { name: file.name, bytes } };
  } catch {
    throw new AppError("INVALID_INPUT");
  }
}
export const postPurchase = (request: Request, { params }: Context) =>
  change("inventory:manage", params, async (actor, id) => {
    const { data, receipt } = await readPurchase(request);
    if (receipt && receipt.bytes.length > maxDocumentBytes)
      throw new AppError("INVALID_INPUT");
    return buyStock(prisma, actor, id, parse(purchaseSchema, data), receipt);
  });
export const postUsage = (request: Request, { params }: Context) =>
  change("inventory:use", params, async (actor, id) =>
    takeStock(prisma, actor, id, parse(usageSchema, await readJson(request))),
  );
export const postAdjustment = (request: Request, { params }: Context) =>
  change("inventory:adjust", params, async (actor, id) =>
    adjustStock(
      prisma,
      actor,
      id,
      parse(adjustmentSchema, await readJson(request)),
    ),
  );
export const postTransferStock = (request: Request, { params }: Context) =>
  change("inventory:manage", params, async (actor, id) =>
    transferStock(
      prisma,
      actor,
      id,
      parse(transferSchema, await readJson(request)),
    ),
  );
export const postReturnStock = (
  request: Request,
  { params }: MovementContext,
) =>
  change("inventory:adjust", params, async (actor, id) =>
    reverseMovement(
      prisma,
      actor,
      id,
      (await params).movementId,
      parse(reversalSchema, await readJson(request)),
      true,
    ),
  );
export const postReversal = (request: Request, { params }: MovementContext) =>
  change("inventory:adjust", params, async (actor, id) =>
    reverseMovement(
      prisma,
      actor,
      id,
      (await params).movementId,
      parse(reversalSchema, await readJson(request)),
    ),
  );
