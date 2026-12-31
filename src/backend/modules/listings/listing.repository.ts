import type { Prisma } from "@prisma/client";
import type {
  ListingInquiryStatus,
  PublicListingsQuery,
} from "../../../shared/schemas/listing.schema.ts";
import { ownerPrisma, prisma } from "../../database/prisma.ts";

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

export type SelectedPublicRoom = Prisma.RoomGetPayload<{
  select: typeof publicRoomSelect;
}>;

// "available" is the service's rule for which rooms the public may see.
export function findPublicRooms(
  available: Prisma.RoomWhereInput,
  { q, minRent, maxRent, capacity }: PublicListingsQuery,
) {
  const where: Prisma.RoomWhereInput = {
    ...available,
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
  return ownerPrisma.room.findMany({
    where,
    select: publicRoomSelect,
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: 60,
  });
}

export const findPublicRoom = (id: string, available: Prisma.RoomWhereInput) =>
  ownerPrisma.room.findFirst({
    where: { id, ...available },
    select: publicRoomSelect,
  });

export const findRoomWithPhoto = (
  id: string,
  url: string,
  available: Prisma.RoomWhereInput,
) =>
  ownerPrisma.room.findFirst({
    where: {
      id,
      ...available,
      OR: [{ coverImageUrl: url }, { galleryImages: { has: url } }],
    },
    select: { id: true },
  });

export const findInquiryRoom = (id: string, available: Prisma.RoomWhereInput) =>
  ownerPrisma.room.findFirst({
    where: { id, ...available },
    select: { id: true, floor: { select: { propertyId: true } } },
  });

export const insertInquiry = (
  data: Prisma.ListingInquiryUncheckedCreateInput,
) =>
  ownerPrisma.listingInquiry.create({
    data,
    select: { id: true, status: true, createdAt: true },
  });

export const findRoomInProperties = (id: string, propertyIds: string[]) =>
  prisma.room.findFirst({
    where: {
      id,
      archivedAt: null,
      floor: { propertyId: { in: propertyIds } },
    },
    select: { id: true },
  });

export const updateRoom = (id: string, data: Prisma.RoomUpdateInput) =>
  prisma.room.update({
    where: { id },
    data,
    select: {
      id: true,
      isListed: true,
      listingTitle: true,
      listingDescription: true,
    },
  });

export const findNewInquiries = (propertyIds: string[]) =>
  prisma.listingInquiry.findMany({
    where: { propertyId: { in: propertyIds }, status: "new" },
    select: { id: true, createdAt: true, room: { select: { unit: true } } },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

export const findInquiries = (propertyIds: string[]) =>
  prisma.listingInquiry.findMany({
    where: { propertyId: { in: propertyIds } },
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

export const updateInquiryStatusInProperties = (
  id: string,
  propertyIds: string[],
  status: ListingInquiryStatus,
) =>
  prisma.listingInquiry.updateMany({
    where: { id, propertyId: { in: propertyIds } },
    data: { status, updatedAt: new Date() },
  });
