export type PropertyType = "Villa" | "Apartment" | "Flat";
export type PropertyLocation = "BKK1" | "Toul Kork" | "Daun Penh" | "Sen Sok";
export type PriceRangeValue = "any" | "under-1000" | "1000-2000" | "over-2000";

export type Listing = {
  id: string;
  title: string;
  location: PropertyLocation;
  city: string;
  type: PropertyType;
  pricePerMonth: number;
  beds: number;
  baths: number;
  sqm: number;
  image: string;
  imageAlt: string;
  badge: string;
  // Detail page of a real published room. Sample cards have none.
  href?: string;
};

export type SearchFilters = {
  location: "any" | PropertyLocation;
  type: "any" | PropertyType;
  priceRange: PriceRangeValue;
};

export const INITIAL_FILTERS: SearchFilters = {
  location: "any",
  type: "any",
  priceRange: "any",
};

export const LOCATION_OPTIONS: readonly { value: SearchFilters["location"]; label: string }[] = [
  { value: "any", label: "Any Location" },
  { value: "BKK1", label: "BKK1" },
  { value: "Toul Kork", label: "Toul Kork" },
  { value: "Daun Penh", label: "Daun Penh" },
  { value: "Sen Sok", label: "Sen Sok" },
];

export const TYPE_OPTIONS: readonly { value: SearchFilters["type"]; label: string }[] = [
  { value: "any", label: "Any Type" },
  { value: "Villa", label: "Villa" },
  { value: "Apartment", label: "Apartment" },
  { value: "Flat", label: "Flat" },
];

export const PRICE_OPTIONS: readonly { value: PriceRangeValue; label: string }[] = [
  { value: "any", label: "Any Price" },
  { value: "under-1000", label: "Under $1,000" },
  { value: "1000-2000", label: "$1,000 to $2,000" },
  { value: "over-2000", label: "Over $2,000" },
];

// Replace this array with an API call when connecting to the backend.
export const SUMMIT_LISTINGS: readonly Listing[] = [
  {
    id: "villa-toul-kork-4br",
    title: "4 Bedroom Villa",
    location: "Toul Kork",
    city: "Phnom Penh",
    type: "Villa",
    pricePerMonth: 1800,
    beds: 4,
    baths: 5,
    sqm: 250,
    image: "/images/villa-1.jpg",
    imageAlt: "Modern four-bedroom villa exterior in Toul Kork, Phnom Penh",
    badge: "For rent",
  },
  {
    id: "apartment-bkk1-3br",
    title: "3 Bedroom Apartment",
    location: "BKK1",
    city: "Phnom Penh",
    type: "Apartment",
    pricePerMonth: 1200,
    beds: 3,
    baths: 3,
    sqm: 150,
    image: "/images/apartment-1.jpg",
    imageAlt: "Bright three-bedroom apartment living room in BKK1, Phnom Penh",
    badge: "For rent",
  },
  {
    id: "flat-daun-penh-2br",
    title: "2 Bedroom Flat",
    location: "Daun Penh",
    city: "Phnom Penh",
    type: "Flat",
    pricePerMonth: 650,
    beds: 2,
    baths: 2,
    sqm: 120,
    image: "/images/flat-1.jpg",
    imageAlt: "Contemporary two-bedroom flat building in Daun Penh, Phnom Penh",
    badge: "For rent",
  },
  {
    id: "villa-sen-sok-5br",
    title: "5 Bedroom Villa",
    location: "Sen Sok",
    city: "Phnom Penh",
    type: "Villa",
    pricePerMonth: 2500,
    beds: 5,
    baths: 6,
    sqm: 300,
    image: "/images/villa-2.jpg",
    imageAlt: "Spacious five-bedroom villa with pool in Sen Sok, Phnom Penh",
    badge: "For rent",
  },
];

export function matchesFilters(listing: Listing, filters: SearchFilters): boolean {
  if (filters.location !== "any" && listing.location !== filters.location) {
    return false;
  }
  if (filters.type !== "any" && listing.type !== filters.type) {
    return false;
  }
  switch (filters.priceRange) {
    case "under-1000":
      return listing.pricePerMonth < 1000;
    case "1000-2000":
      return listing.pricePerMonth >= 1000 && listing.pricePerMonth <= 2000;
    case "over-2000":
      return listing.pricePerMonth > 2000;
    default:
      return true;
  }
}

export function formatMonthlyPrice(price: number): string {
  return `$${price.toLocaleString("en-US")}`;
}
