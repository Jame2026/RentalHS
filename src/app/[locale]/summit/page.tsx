import type { Metadata } from "next";
import { DM_Serif_Display, Figtree } from "next/font/google";
import {
  homepageDefaults,
  readHomepageSettings,
  type HomepageSettings,
} from "@/shared/schemas/homepage.schema";
import type { PublicListingSummary } from "@/shared/schemas/listing.schema";
import {
  SUMMIT_LISTINGS,
  type Listing,
  type PropertyLocation,
  type PropertyType,
} from "@/frontend/features/summit/data/listings";
import { SummitHome } from "@/frontend/features/summit/SummitHome";

const dmSerifDisplay = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-dm-serif-display",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Juol/ជួល — Find Your Perfect Home in Phnom Penh",
  description:
    "Discover verified villas, apartments, and flats for rent across BKK1, Toul Kork, Daun Penh, and Sen Sok in Phnom Penh, Cambodia.",
};

function apiOrigin() {
  return (process.env.API_URL ?? "http://127.0.0.1:5000").replace(/\/$/, "");
}

async function fetchHomepageSettings(): Promise<HomepageSettings> {
  try {
    const response = await fetch(`${apiOrigin()}/api/v1/homepage`, {
      cache: "no-store",
    });
    if (!response.ok) return homepageDefaults;
    return readHomepageSettings(await response.json());
  } catch {
    return homepageDefaults;
  }
}

function normalizeLocation(value: string | null): PropertyLocation {
  const text = (value ?? "").toLowerCase();
  if (text.includes("bkk")) return "BKK1";
  if (text.includes("daun penh")) return "Daun Penh";
  if (text.includes("sen sok")) return "Sen Sok";
  return "Toul Kork";
}

function normalizeType(value: string | null): PropertyType {
  const text = (value ?? "").toLowerCase();
  if (text.includes("villa")) return "Villa";
  if (text.includes("flat")) return "Flat";
  return "Apartment";
}

async function fetchLiveListings(
  locale: string,
): Promise<readonly Listing[]> {
  try {
    const response = await fetch(`${apiOrigin()}/api/v1/public/listings`, {
      cache: "no-store",
    });
    if (!response.ok) return SUMMIT_LISTINGS;
    const data = (await response.json()) as {
      listings?: PublicListingSummary[];
    };
    const items = data.listings ?? [];
    if (!items.length) return SUMMIT_LISTINGS;
    return items.map((item) => {
      const location = normalizeLocation(item.property.address);
      const type = normalizeType(item.roomType ?? item.title);
      return {
        id: item.id,
        title: item.title || `Room ${item.unit}`,
        location,
        city: "Phnom Penh",
        type,
        pricePerMonth: Math.round(Number(item.rent)),
        beds: item.bedCount,
        baths: item.bathroomCount,
        sqm: item.areaSqm ? Math.round(Number(item.areaSqm)) : 0,
        image: item.coverImageUrl || "/images/apartment-1.jpg",
        imageAlt: `${item.title || `Room ${item.unit}`} in ${item.property.name}`,
        badge: "For rent",
        href: `/${locale}/listings/${encodeURIComponent(item.id)}`,
      };
    });
  } catch {
    return SUMMIT_LISTINGS;
  }
}

export default async function SummitPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const settings = await fetchHomepageSettings();
  const listings = settings.useLiveListings
    ? await fetchLiveListings(locale)
    : SUMMIT_LISTINGS;

  return (
    <div className={`${dmSerifDisplay.variable} ${figtree.variable}`}>
      <SummitHome settings={settings} listings={listings} />
    </div>
  );
}
