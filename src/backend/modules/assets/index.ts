import { z } from "zod";
import {
  assetCreateSchema,
  assetQuerySchema,
  assetTransferSchema,
  assetUpdateSchema,
} from "@/shared/schemas/asset.schema";
import { permittedProperties } from "../../auth/authorize";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import {
  createAsset,
  softDeleteAsset,
  transferAsset,
  updateAsset,
} from "./asset.actions";
import { listAssets } from "./asset.queries";

type Context = { params: Promise<{ id: string }> };
type PropertyContext = { params: Promise<{ propertyId: string }> };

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

export const readPropertyAssets = (
  request: Request,
  { params }: PropertyContext,
) =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const { propertyId } = await params;
    if (!permittedProperties(actor, "properties:read").includes(propertyId))
      throw new AppError("NOT_FOUND");
    const filter = parse(assetQuerySchema, query(request));
    return json(await listAssets(prisma, propertyId, filter));
  });

export const postAsset = (request: Request) =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const propertyIds = permittedProperties(actor, "properties:update");
    if (!propertyIds.length) throw new AppError("FORBIDDEN");
    const input = parse(assetCreateSchema, await readJson(request));
    return json(
      await createAsset(prisma, { userId: actor.userId, propertyIds }, input),
      201,
    );
  });

export const patchAsset = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const propertyIds = permittedProperties(actor, "properties:update");
    if (!propertyIds.length) throw new AppError("FORBIDDEN");
    const { id } = await params;
    const input = parse(assetUpdateSchema, await readJson(request));
    return json(
      await updateAsset(prisma, { userId: actor.userId, propertyIds }, id, input),
    );
  });

export const deleteAsset = (_request: Request, { params }: Context) =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const propertyIds = permittedProperties(actor, "properties:update");
    if (!propertyIds.length) throw new AppError("FORBIDDEN");
    const { id } = await params;
    return json(
      await softDeleteAsset(prisma, { userId: actor.userId, propertyIds }, id),
    );
  });

export const postAssetTransfer = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const propertyIds = permittedProperties(actor, "properties:update");
    if (!propertyIds.length) throw new AppError("FORBIDDEN");
    const { id } = await params;
    const input = parse(assetTransferSchema, await readJson(request));
    return json(
      await transferAsset(
        prisma,
        { userId: actor.userId, propertyIds },
        id,
        input,
      ),
    );
  });
