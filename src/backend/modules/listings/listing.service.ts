import type { Prisma } from "@prisma/client";
import type {
  CreateListingInquiryInput,
  ListingInquiryStatus,
  PublicListingSummary,
  PublicListingsQuery,
  UpdateRoomListingInput,
} from "../../../shared/schemas/listing.schema.ts";
import {
  isUploadedPhoto,
  uploadedPhotoUrl,
} from "../../../shared/schemas/room.schema.ts";
import type { NotificationItem } from "../../../shared/types/dashboard.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { parseTelegram } from "../../../shared/utils/telegram.ts";
import { permittedProperties } from "../../auth/authorize.ts";
import type { Principal } from "../../auth/roles.ts";
import { AppError } from "../../errors/app-error.ts";
import { requireAuth } from "../../guards/require-auth.ts";
import { readStoredFile } from "../../integrations/storage/private-files.ts";
import { throttle } from "../auth/security.ts";
import {
  findInquiries,
  findInquiryRoom,
  findNewInquiries,
  findPublicRoom,
  findPublicRooms,
  findRoomInProperties,
  findRoomWithPhoto,
  insertInquiry,
  updateInquiryStatusInProperties,
  updateRoom,
  type SelectedPublicRoom,
} from "./listing.repository.ts";

function rewritePublicPhoto(roomId: string, url: string | null): string | null {
  if (!url) return null;
  if (!isUploadedPhoto(url)) return url;
  const name = url.split("/").at(-1);
  return name
    ? `/api/v1/public/listings/${encodeURIComponent(roomId)}/photo/${encodeURIComponent(name)}`
    : null;
}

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

// The public sees listed rooms that are free today in a live property.
function availableListedWhere(): Prisma.RoomWhereInput {
  const today = new Date(`${localDate()}T00:00:00Z`);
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
        startDate: { lte: today },
      },
    },
  };
}

export async function getPublicListingSummaries(query: PublicListingsQuery) {
  const rooms = await findPublicRooms(availableListedWhere(), query);
  return rooms.map(mapPublicListing);
}

export async function getPublicListingSummary(roomId: string) {
  const room = await findPublicRoom(roomId, availableListedWhere());
  if (!room) throw new AppError("NOT_FOUND");
  return mapPublicListing(room);
}

export async function getPublicPhoto(roomId: string, name: string) {
  const url = uploadedPhotoUrl(roomId, name);
  if (!isUploadedPhoto(url)) throw new AppError("NOT_FOUND");
  const room = await findRoomWithPhoto(roomId, url, availableListedWhere());
  if (!room) throw new AppError("NOT_FOUND");
  return readStoredFile(`rooms/${url.split("/").at(-1)}`);
}

async function limit(...rule: Parameters<typeof throttle>) {
  if (!(await throttle(...rule))) throw new AppError("TOO_MANY_REQUESTS");
}

// Counted before the body is read, so invalid requests use up the allowance too.
export const limitInquirySender = (address: string) =>
  limit("inquiry-ip", address, 10, 3600);

export async function createInquiry(
  roomId: string,
  input: CreateListingInquiryInput,
) {
  const room = await findInquiryRoom(roomId, availableListedWhere());
  if (!room) throw new AppError("NOT_FOUND");
  // A sender can fake their address, so each room has its own limit too and
  // only real rooms count against the limit shared by everyone.
  await limit("inquiry-room", room.id, 20, 3600);
  await limit("inquiry", "global", 30, 60);
  const { name, phone, telegram, preferredMoveIn, message } = input;
  return insertInquiry({
    roomId: room.id,
    propertyId: room.floor.propertyId,
    name,
    phone,
    telegram: telegram ? parseTelegram(telegram) : null,
    preferredMoveIn: preferredMoveIn
      ? new Date(`${preferredMoveIn}T00:00:00Z`)
      : null,
    message: message || null,
  });
}

export async function updateRoomListing(
  actor: Principal,
  roomId: string,
  { isListed, listingTitle, listingDescription }: UpdateRoomListingInput,
) {
  const room = await findRoomInProperties(
    roomId,
    permittedProperties(actor, "rooms:create"),
  );
  if (!room) throw new AppError("NOT_FOUND");
  return updateRoom(room.id, {
    isListed,
    ...(listingTitle !== undefined
      ? { listingTitle: listingTitle || null }
      : {}),
    ...(listingDescription !== undefined
      ? { listingDescription: listingDescription || null }
      : {}),
  });
}

// Inquiries are read and followed up only within the member's own properties.
const inquiryProperties = (actor: Principal) =>
  permittedProperties(actor, "rooms:read");

export const getInquiries = (actor: Principal) =>
  findInquiries(inquiryProperties(actor));

export async function setInquiryStatus(
  actor: Principal,
  id: string,
  status: ListingInquiryStatus,
) {
  const updated = await updateInquiryStatusInProperties(
    id,
    inquiryProperties(actor),
    status,
  );
  // Another property's inquiry reads as missing.
  if (!updated.count) throw new AppError("NOT_FOUND");
}

// Unanswered inquiries for the top bar bell.
export async function getInquiryNotifications(): Promise<NotificationItem[]> {
  const actor = await requireAuth();
  const inquiries = await findNewInquiries(inquiryProperties(actor));
  return inquiries.map((inquiry) => ({
    id: inquiry.id,
    kind: "inquiry",
    unit: inquiry.room.unit,
    time: inquiry.createdAt.toISOString(),
    unread: true,
  }));
}
