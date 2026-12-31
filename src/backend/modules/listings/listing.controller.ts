import type { Prisma } from "@prisma/client";
import {
  createListingInquirySchema,
  publicListingsQuerySchema,
  updateRoomListingSchema,
  type PublicListingSummary,
} from "../../../shared/schemas/listing.schema.ts";
import {
  isUploadedPhoto,
  uploadedPhotoUrl,
} from "../../../shared/schemas/room.schema.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { parseTelegram } from "../../../shared/utils/telegram.ts";
import { permittedProperties } from "../../auth/authorize.ts";
import { prisma } from "../../database/prisma.ts";
import { AppError } from "../../errors/app-error.ts";
import { handleRequest } from "../../errors/error-handler.ts";
import { requireAuth } from "../../guards/require-auth.ts";
import { readStoredFile } from "../../integrations/storage/private-files.ts";
import { detectType } from "../contracts/contract.documents.ts";

const publicHeaders = { "Cache-Control": "public, max-age=60" };
const privateHeaders = { "Cache-Control": "private, no-store" };

function rewritePublicPhoto(roomId: string, url: string | null): string | null {
  if (!url) return null;
  if (!isUploadedPhoto(url)) return url;
  const name = url.split("/").at(-1);
  return name
    ? `/api/v1/public/listings/${encodeURIComponent(roomId)}/photo/${encodeURIComponent(name)}`
    : null;
}

const publicRoomSelect = {
  id: true,
  unit: true,
  listingTitle: true,
  listingDescription: true,
  rent: true,
  currency: true,
  defaultDeposit: true,
  capacity: true,
  areaSqm: true,
  bedCount: true,
  bathroomCount: true,
  hasBalcony: true,
  hasKitchen: true,
  furnishingStatus: true,
  coverImageUrl: true,
  galleryImages: true,
  roomType: { select: { name: true } },
  floor: {
    select: {
      number: true,
      property: {
        select: {
          name: true,
          nameKm: true,
          address: true,
          commune: true,
          district: true,
          province: true,
          managerPhone: true,
          ownerPhone: true,
          ownerTelegram: true,
          amenities: true,
          petsAllowed: true,
          smokingAllowed: true,
          curfew: true,
          houseRules: true,
          latitude: true,
          longitude: true,
          mapsUrl: true,
        },
      },
    },
  },
} satisfies Prisma.RoomSelect;

type SelectedPublicRoom = Prisma.RoomGetPayload<{
  select: typeof publicRoomSelect;
}>;

function mapPublicListing(room: SelectedPublicRoom): PublicListingSummary {
  const p = room.floor.property;
  const addressParts = [p.address, p.commune, p.district, p.province].filter(
    Boolean,
  );
  return {
    id: room.id,
    unit: room.unit,
    title: room.listingTitle,
    description: room.listingDescription,
    rent: room.rent.toString(),
    currency: room.currency,
    deposit: room.defaultDeposit ? room.defaultDeposit.toString() : null,
    capacity: room.capacity,
    areaSqm: room.areaSqm ? room.areaSqm.toString() : null,
    bedCount: room.bedCount,
    bathroomCount: room.bathroomCount,
    hasBalcony: room.hasBalcony,
    hasKitchen: room.hasKitchen,
    furnishingStatus: room.furnishingStatus,
    roomType: room.roomType?.name ?? null,
    coverImageUrl: rewritePublicPhoto(room.id, room.coverImageUrl),
    galleryImages: room.galleryImages
      .map((url) => rewritePublicPhoto(room.id, url))
      .filter((url): url is string => Boolean(url)),
    floor: room.floor.number,
    property: {
      name: p.name,
      nameKm: p.nameKm,
      address: addressParts.length ? addressParts.join(", ") : null,
      phone: p.managerPhone || p.ownerPhone || null,
      telegram: p.ownerTelegram,
      amenities: p.amenities,
      petsAllowed: p.petsAllowed,
      smokingAllowed: p.smokingAllowed,
      curfew: p.curfew,
      houseRules: p.houseRules,
      latitude: p.latitude ? p.latitude.toString() : null,
      longitude: p.longitude ? p.longitude.toString() : null,
      mapsUrl: p.mapsUrl,
    },
  };
}

function availableListedWhere(today: string): Prisma.RoomWhereInput {
  const todayDate = new Date(`${today}T00:00:00Z`);
  return {
    isListed: true,
    archivedAt: null,
    maintenance: false,
    floor: {
      property: {
        archivedAt: null,
        deletedAt: null,
      },
    },
    contracts: {
      none: {
        status: "active",
        startDate: { lte: todayDate },
      },
    },
  };
}

export const getPublicListings = (request: Request) =>
  handleRequest(async () => {
    const raw = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = publicListingsQuerySchema.safeParse(raw);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const { q, minRent, maxRent, capacity } = parsed.data;
    const where: Prisma.RoomWhereInput = {
      ...availableListedWhere(localDate()),
      ...(capacity ? { capacity: { gte: capacity } } : {}),
      ...(minRent !== undefined || maxRent !== undefined
        ? {
            rent: {
              ...(minRent !== undefined ? { gte: minRent } : {}),
              ...(maxRent !== undefined ? { lte: maxRent } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { unit: { contains: q, mode: "insensitive" } },
              { listingTitle: { contains: q, mode: "insensitive" } },
              {
                floor: {
                  property: {
                    OR: [
                      { name: { contains: q, mode: "insensitive" } },
                      { nameKm: { contains: q, mode: "insensitive" } },
                      { address: { contains: q, mode: "insensitive" } },
                      { district: { contains: q, mode: "insensitive" } },
                      { province: { contains: q, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };
    const rooms = await prisma.room.findMany({
      where,
      select: publicRoomSelect,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: 60,
    });
    return Response.json(
      { listings: rooms.map(mapPublicListing) },
      { headers: publicHeaders },
    );
  });

export const getPublicListing = (
  _request: Request,
  context: { params: Promise<{ roomId: string }> },
) =>
  handleRequest(async () => {
    const { roomId } = await context.params;
    const room = await prisma.room.findFirst({
      where: {
        id: roomId,
        ...availableListedWhere(localDate()),
      },
      select: publicRoomSelect,
    });
    if (!room) throw new AppError("NOT_FOUND");
    return Response.json(
      { listing: mapPublicListing(room) },
      { headers: publicHeaders },
    );
  });

export const getPublicListingPhoto = (
  _request: Request,
  context: { params: Promise<{ roomId: string; name: string }> },
) =>
  handleRequest(async () => {
    const { roomId, name } = await context.params;
    const url = uploadedPhotoUrl(roomId, name);
    if (!isUploadedPhoto(url)) throw new AppError("NOT_FOUND");
    const room = await prisma.room.findFirst({
      where: {
        id: roomId,
        ...availableListedWhere(localDate()),
        OR: [{ coverImageUrl: url }, { galleryImages: { has: url } }],
      },
      select: { id: true },
    });
    if (!room) throw new AppError("NOT_FOUND");
    const bytes = await readStoredFile(`rooms/${url.split("/").at(-1)}`);
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...publicHeaders,
        "Content-Type": detectType(bytes)?.type ?? "image/jpeg",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

export const postPublicListingInquiry = (
  request: Request,
  context: { params: Promise<{ roomId: string }> },
) =>
  handleRequest(async () => {
    const { roomId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = createListingInquirySchema.safeParse(body);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const room = await prisma.room.findFirst({
      where: {
        id: roomId,
        ...availableListedWhere(localDate()),
      },
      select: { id: true, floor: { select: { propertyId: true } } },
    });
    if (!room) throw new AppError("NOT_FOUND");
    const { name, phone, telegram, preferredMoveIn, message } = parsed.data;
    const inquiry = await prisma.listingInquiry.create({
      data: {
        roomId: room.id,
        propertyId: room.floor.propertyId,
        name,
        phone,
        telegram: telegram ? parseTelegram(telegram) : null,
        preferredMoveIn: preferredMoveIn
          ? new Date(`${preferredMoveIn}T00:00:00Z`)
          : null,
        message: message || null,
      },
      select: { id: true, status: true, createdAt: true },
    });
    return Response.json(
      { inquiry },
      { status: 201, headers: privateHeaders },
    );
  });

export const patchRoomListing = (
  request: Request,
  context: { params: Promise<{ id: string }> },
) =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const { id } = await context.params;
    const writable = permittedProperties(actor, "rooms:create");
    const body = await request.json().catch(() => null);
    const parsed = updateRoomListingSchema.safeParse(body);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const existing = await prisma.room.findFirst({
      where: {
        id,
        archivedAt: null,
        floor: { propertyId: { in: writable } },
      },
      select: { id: true },
    });
    if (!existing) throw new AppError("NOT_FOUND");
    const updated = await prisma.room.update({
      where: { id: existing.id },
      data: {
        isListed: parsed.data.isListed,
        ...(parsed.data.listingTitle !== undefined
          ? { listingTitle: parsed.data.listingTitle || null }
          : {}),
        ...(parsed.data.listingDescription !== undefined
          ? { listingDescription: parsed.data.listingDescription || null }
          : {}),
      },
      select: {
        id: true,
        isListed: true,
        listingTitle: true,
        listingDescription: true,
      },
    });
    return Response.json({ room: updated }, { headers: privateHeaders });
  });

export const getListingInquiries = () =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const readable = permittedProperties(actor, "rooms:read");
    const inquiries = await prisma.listingInquiry.findMany({
      where: { propertyId: { in: readable } },
      select: {
        id: true,
        name: true,
        phone: true,
        telegram: true,
        preferredMoveIn: true,
        message: true,
        status: true,
        createdAt: true,
        room: { select: { id: true, unit: true } },
        property: { select: { id: true, name: true, nameKm: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return Response.json({ inquiries }, { headers: privateHeaders });
  });
