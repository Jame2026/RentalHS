import { z } from "zod";
import { dateSchema } from "../utils/validation.ts";
import { parseTelegram } from "../utils/telegram.ts";

export const listingInquiryStatuses = ["new", "contacted", "closed"] as const;
export type ListingInquiryStatus = (typeof listingInquiryStatuses)[number];

export const updateListingInquirySchema = z.strictObject({
  status: z.enum(listingInquiryStatuses),
});

// One row of the dashboard's inquiry list, as sent by the API.
export type ListingInquiryRow = {
  id: string;
  name: string;
  phone: string;
  telegram: string | null;
  preferredMoveIn: string | null;
  message: string | null;
  status: ListingInquiryStatus;
  createdAt: string;
  room: { id: string; unit: string };
  property: { id: string; name: string; nameKm: string | null };
};

export const updateRoomListingSchema = z.object({
  isListed: z.boolean(),
  listingTitle: z.string().trim().max(160).optional().nullable(),
  listingDescription: z.string().trim().max(2000).optional().nullable(),
});

export type UpdateRoomListingInput = z.infer<typeof updateRoomListingSchema>;

export const createListingInquirySchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .trim()
    .min(6)
    .max(40)
    .regex(/^[+0-9()\s-]+$/),
  telegram: z
    .string()
    .trim()
    .max(64)
    .refine((value) => !value || parseTelegram(value) !== null)
    .optional()
    .nullable(),
  preferredMoveIn: dateSchema.optional().nullable().or(z.literal("")),
  message: z.string().trim().max(1000).optional().nullable(),
});

export type CreateListingInquiryInput = z.infer<
  typeof createListingInquirySchema
>;

export const publicListingsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  minRent: z.coerce.number().min(0).max(1_000_000).optional(),
  maxRent: z.coerce.number().min(0).max(1_000_000).optional(),
  capacity: z.coerce.number().int().min(1).max(50).optional(),
});

export type PublicListingsQuery = z.infer<typeof publicListingsQuerySchema>;

export type PublicListingSummary = {
  id: string;
  unit: string;
  title: string | null;
  description: string | null;
  rent: string;
  currency: "USD" | "KHR";
  deposit: string | null;
  capacity: number | null;
  areaSqm: string | null;
  bedCount: number;
  bathroomCount: number;
  hasBalcony: boolean;
  hasKitchen: boolean;
  furnishingStatus: string;
  roomType: string | null;
  coverImageUrl: string | null;
  galleryImages: string[];
  floor: number;
  property: {
    name: string;
    nameKm: string | null;
    address: string | null;
    phone: string | null;
    telegram: string | null;
    amenities: string[];
    petsAllowed: boolean;
    smokingAllowed: boolean;
    curfew: string | null;
    houseRules: string | null;
    latitude: string | null;
    longitude: string | null;
    mapsUrl: string | null;
  };
};
