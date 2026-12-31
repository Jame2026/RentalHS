import { describe, expect, test } from "vitest";
import {
  createListingInquirySchema,
  publicListingsQuerySchema,
  updateRoomListingSchema,
} from "@/shared/schemas/listing.schema";

describe("public listings schemas", () => {
  test("validates listing publish toggle payload", () => {
    expect(
      updateRoomListingSchema.parse({
        isListed: true,
        listingTitle: "  Bright Studio  ",
        listingDescription: "Close to market",
      }),
    ).toEqual({
      isListed: true,
      listingTitle: "Bright Studio",
      listingDescription: "Close to market",
    });
    expect(
      updateRoomListingSchema.safeParse({ isListed: "yes" }).success,
    ).toBe(false);
  });

  test("validates inquiry form input", () => {
    expect(
      createListingInquirySchema.safeParse({
        name: "សុខ ដារ៉ា",
        phone: "012 345 678",
        preferredMoveIn: "2027-01-15",
        message: "Can I visit tomorrow?",
      }).success,
    ).toBe(true);
    expect(
      createListingInquirySchema.safeParse({
        name: "",
        phone: "abc",
      }).success,
    ).toBe(false);
  });

  test("coerces public search query filters", () => {
    expect(
      publicListingsQuerySchema.parse({
        q: "HG Residence",
        minRent: "50",
        maxRent: "200",
        capacity: "2",
      }),
    ).toEqual({
      q: "HG Residence",
      minRent: 50,
      maxRent: 200,
      capacity: 2,
    });
    expect(
      publicListingsQuerySchema.safeParse({ minRent: "-10" }).success,
    ).toBe(false);
  });
});
