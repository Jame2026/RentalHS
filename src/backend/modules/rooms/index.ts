import {
  maxPhotoUploadBytes,
  roomMaintenanceSchema,
  roomSchema,
  roomUpdateSchema,
} from "@/shared/schemas/room.schema";
import type {
  PropertyActionResult,
  RoomActionResult,
  RoomDetail,
  RoomFormOptions,
} from "@/shared/types/property.types";
import { permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson, readWithFiles } from "../../lib/response";
import { startDueRenewals } from "../contracts/contract.rollover";
import {
  sampleRoomDetail,
  sampleRoomOptions,
} from "../properties/property.sample";
import {
  createRoom,
  deleteRoom,
  setMaintenance,
  updateRoom,
} from "./room.actions";
import { openRoomPhoto, type NewPhotos } from "./room.photos";
import { roomDetail, roomFormOptions } from "./room.queries";
import { rentals } from "./room.repository";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };

async function roomManager() {
  const actor = await requireAuth();
  const propertyIds = permittedProperties(actor, "rooms:create");
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  return { userId: actor.userId, propertyIds };
}

// The room as JSON, or a form with that JSON in "data", one "cover" and any
// number of "gallery" photos.
async function readRoomForm(request: Request) {
  const { data, files } = await readWithFiles(request, maxPhotoUploadBytes);
  const [cover = null] = files("cover");
  return {
    data,
    photos: { cover, gallery: files("gallery") } satisfies NewPhotos,
  };
}

export function postRoom(request: Request) {
  return handleRequest(async () => {
    const actor = await roomManager();
    const { data, photos } = await readRoomForm(request);
    const result = roomSchema.safeParse(data);
    if (!result.success) throw new AppError("INVALID_INPUT");
    const id = await createRoom(prisma, actor, result.data, photos);
    const room = await rentals.find(id, actor.propertyIds);
    return Response.json(room, { status: 201, headers });
  });
}

export function patchRoom(request: Request, { params }: Context) {
  return handleRequest(async () => {
    const { id } = await params;
    if (application.demo)
      return Response.json({ id, sample: true } satisfies RoomActionResult, {
        headers,
      });
    const actor = await roomManager();
    const { data, photos } = await readRoomForm(request);
    const result = roomUpdateSchema.safeParse(data);
    if (!result.success) throw new AppError("INVALID_INPUT");
    await updateRoom(prisma, actor, id, result.data, photos);
    const room = await rentals.find(id, actor.propertyIds);
    return Response.json(
      {
        id,
        sample: false,
        room: room ?? undefined,
      } satisfies RoomActionResult,
      { headers },
    );
  });
}

export function getRoomPhoto(
  _request: Request,
  { params }: { params: Promise<{ id: string; name: string }> },
) {
  return handleRequest(async () => {
    const { id, name } = await params;
    const readable = permittedProperties(await requireAuth(), "rooms:read");
    const { bytes, type } = await openRoomPhoto(prisma, readable, id, name);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": type,
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        // A photo never changes under the same address.
        "Cache-Control": "private, max-age=3600",
      },
    });
  });
}

export function removeRoom(_request: Request, { params }: Context) {
  return handleRequest(async () => {
    const { id } = await params;
    if (!application.demo) await deleteRoom(prisma, await roomManager(), id);
    return Response.json(
      { id, sample: application.demo } satisfies RoomActionResult,
      { headers },
    );
  });
}

export function patchMaintenance(request: Request, { params }: Context) {
  return handleRequest(async () => {
    const { id } = await params;
    if (application.demo)
      return Response.json(
        { id, sample: true } satisfies PropertyActionResult,
        { headers },
      );
    const actor = await roomManager();
    const result = roomMaintenanceSchema.safeParse(await readJson(request));
    if (!result.success) throw new AppError("INVALID_INPUT");
    await setMaintenance(prisma, actor, id, result.data.maintenance);
    return Response.json({ id, sample: false } satisfies PropertyActionResult, {
      headers,
    });
  });
}

export async function getRoom(id: string): Promise<RoomDetail> {
  const room = application.demo ? sampleRoomDetail(id) : await loadRoom(id);
  if (!room) throw new AppError("NOT_FOUND");
  return room;
}

async function loadRoom(id: string): Promise<RoomDetail | null> {
  const actor = await requireAuth();
  const readable = permittedProperties(actor, "rooms:read");
  if (!readable.length) throw new AppError("FORBIDDEN");
  await startDueRenewals(prisma);
  const room = await roomDetail(
    prisma,
    {
      readable,
      managed: permittedProperties(actor, "rooms:create"),
      contracts: permittedProperties(actor, "contracts:read"),
    },
    id,
  );
  return room && { ...room, sample: false };
}

export function readRoom(_request: Request, { params }: Context) {
  return handleRequest(async () =>
    Response.json(await getRoom((await params).id), { headers }),
  );
}

// Empty for users who may not add rooms.
export async function getRoomFormOptions(
  propertyId?: string,
): Promise<RoomFormOptions> {
  if (application.demo) return sampleRoomOptions();
  const allowed = permittedProperties(await requireAuth(), "rooms:create");
  const propertyIds =
    propertyId === undefined
      ? allowed
      : allowed.filter((id) => id === propertyId);
  if (!propertyIds.length) return { properties: [], types: [] };
  return roomFormOptions(prisma, propertyIds);
}
