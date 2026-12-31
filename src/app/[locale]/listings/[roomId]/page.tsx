import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { PublicListingSummary } from "@/shared/schemas/listing.schema";
import { localName } from "@/shared/utils/localized";
import { telegramLink } from "@/shared/utils/telegram";
import { InquiryForm } from "@/frontend/features/listings/InquiryForm";
import { ListingActions } from "@/frontend/features/listings/ListingActions";
import { ListingGallery } from "@/frontend/features/listings/ListingGallery";
import { Header } from "@/frontend/features/summit/components/Header";

type Props = {
  params: Promise<{ locale: string; roomId: string }>;
};

type Translate = Awaited<ReturnType<typeof getTranslations>>;

function formatRent(rent: string, currency: "USD" | "KHR") {
  const num = Number(rent);
  if (currency === "KHR") return `${Math.round(num).toLocaleString("en-US")} ៛`;
  return `$${num.toLocaleString("en-US", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function apiOrigin() {
  return (process.env.API_URL ?? "http://127.0.0.1:5000").replace(/\/$/, "");
}

async function fetchListing(
  roomId: string,
): Promise<PublicListingSummary | null> {
  try {
    const response = await fetch(
      `${apiOrigin()}/api/v1/public/listings/${encodeURIComponent(roomId)}`,
      { cache: "no-store" },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      listing?: PublicListingSummary;
    };
    return data.listing ?? null;
  } catch {
    return null;
  }
}

// Other published rooms, the same building first.
async function fetchMoreRooms(
  current: PublicListingSummary,
): Promise<PublicListingSummary[]> {
  try {
    const response = await fetch(`${apiOrigin()}/api/v1/public/listings`, {
      cache: "no-store",
    });
    if (!response.ok) return [];
    const data = (await response.json()) as {
      listings?: PublicListingSummary[];
    };
    const others = (data.listings ?? []).filter((row) => row.id !== current.id);
    const sameBuilding = (row: PublicListingSummary) =>
      row.property.name === current.property.name ? 0 : 1;
    return others.sort((a, b) => sameBuilding(a) - sameBuilding(b)).slice(0, 3);
  } catch {
    return [];
  }
}

// Owners type the map link, so only a secure web address is ever linked.
function mapLink(listing: PublicListingSummary): string | null {
  const { mapsUrl, latitude, longitude } = listing.property;
  if (mapsUrl && URL.canParse(mapsUrl) && new URL(mapsUrl).protocol === "https:") {
    return mapsUrl;
  }
  if (latitude && longitude) {
    return `https://www.google.com/maps?q=${latitude},${longitude}`;
  }
  return null;
}

// Google's free embed. Only saved coordinates are shown, never a guess.
function embeddedMap(listing: PublicListingSummary, locale: string) {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const { latitude, longitude } = listing.property;
  if (!key || !latitude || !longitude) return null;
  const query = new URLSearchParams({
    key,
    q: `${latitude},${longitude}`,
    zoom: "16",
    language: locale === "km" ? "km" : "en",
  });
  return `https://www.google.com/maps/embed/v1/place?${query}`;
}

function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="panel grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="khmer-safe text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="khmer-safe text-sm text-secondary-text">{label}</dt>
      <dd className="khmer-safe mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

function Check({ children }: { children: React.ReactNode }) {
  return (
    <li className="khmer-safe flex items-center gap-2.5 text-[15px]">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0 text-success"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M8.5 12.5l2.5 2.5 4.5-5" />
      </svg>
      {children}
    </li>
  );
}

function features(listing: PublicListingSummary, t: Translate, km: boolean) {
  const { property } = listing;
  const items: string[] = [];
  if (listing.hasBalcony) items.push(t("roomBalcony"));
  if (listing.hasKitchen) items.push(t("roomKitchen"));
  for (const key of property.amenities) {
    const label = `propAmenity_${key}`;
    if (t.has(label)) items.push(t(label));
  }
  if (property.petsAllowed) items.push(t("propPetsAllowed"));
  if (property.smokingAllowed) items.push(t("propSmokingAllowed"));
  if (!property.curfew) items.push(km ? "ចូលចេញ ២៤ ម៉ោង" : "24-hour access");
  return items;
}

function RoomCard({
  room,
  locale,
}: {
  room: PublicListingSummary;
  locale: string;
}) {
  const km = locale === "km";
  const name = localName(room.property.name, room.property.nameKm, locale);
  const title = room.title || `${km ? "បន្ទប់" : "Room"} ${room.unit} · ${name}`;
  return (
    <Link
      href={`/${locale}/listings/${room.id}`}
      className="overflow-hidden rounded-xl border border-base-300 bg-base-100 transition-shadow hover:shadow-md"
    >
      <div className="aspect-[16/10] bg-base-200">
        {room.coverImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- Owner uploaded room photo
          <img
            src={room.coverImageUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        )}
      </div>
      <div className="grid gap-1 p-3.5">
        <h3 className="khmer-safe line-clamp-1 font-semibold">{title}</h3>
        <p className="khmer-safe line-clamp-1 text-sm text-secondary-text">
          {name}
        </p>
        <p className="font-semibold text-primary-text">
          {formatRent(room.rent, room.currency)}
          <span className="text-sm font-normal text-secondary-text">
            /{km ? "ខែ" : "mo"}
          </span>
        </p>
      </div>
    </Link>
  );
}

export default async function PublicListingDetailPage({ params }: Props) {
  const { locale, roomId } = await params;
  const km = locale === "km";
  const listing = await fetchListing(roomId);
  if (!listing) notFound();
  const [t, more] = await Promise.all([
    getTranslations(),
    fetchMoreRooms(listing),
  ]);

  const propertyLabel = localName(
    listing.property.name,
    listing.property.nameKm,
    locale,
  );
  const title =
    listing.title || `${km ? "បន្ទប់" : "Room"} ${listing.unit} · ${propertyLabel}`;
  const images = [
    ...new Set([listing.coverImageUrl, ...listing.galleryImages]),
  ].filter((url): url is string => Boolean(url));
  const included = features(listing, t, km);
  const map = mapLink(listing);
  const embed = embeddedMap(listing, locale);
  // Tells the owner which room the visitor is asking about.
  const pageUrl = `${(process.env.AUTH_URL ?? "").replace(/\/$/, "")}/${locale}/listings/${listing.id}`;
  const subject = `${title} · ${km ? "បន្ទប់" : "Room"} ${listing.unit} · ${propertyLabel}`;
  const greeting = km
    ? `សួស្តី ខ្ញុំចាប់អារម្មណ៍ ${subject}`
    : `Hello, I'm interested in ${subject}`;
  const telegram = telegramLink(
    listing.property.telegram ?? "",
    `${greeting}\n${pageUrl}`,
  );
  const furnishing = `room_${listing.furnishingStatus}`;
  const dash = "—";

  return (
    <div className="@container min-h-screen bg-base-200/40 text-base-content">
      <Header
        homeHref={`/${locale}/summit`}
        listPropertyHref={`/${locale}/listings`}
        currentKey="smNavProperties"
      />
      <div className="border-b border-base-300 bg-base-100">
        <div className="mx-auto flex max-w-6xl items-center px-4 py-3">
          <nav
            aria-label={km ? "ផ្លូវ" : "Breadcrumb"}
            className="khmer-safe flex min-w-0 items-center gap-1.5 text-sm text-secondary-text"
          >
            <Link href={`/${locale}/summit`} className="hover:underline">
              {km ? "ទំព័រដើម" : "Home"}
            </Link>
            <span aria-hidden="true">/</span>
            <Link href={`/${locale}/listings`} className="hover:underline">
              {km ? "បន្ទប់ជួល" : "Rentals"}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="truncate text-base-content" aria-current="page">
              {title}
            </span>
          </nav>
        </div>
      </div>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6">
        <ListingGallery images={images} title={title} locale={locale} />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid gap-5">
            <section className="panel grid gap-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="khmer-safe text-2xl font-semibold">{title}</h1>
                  <p className="khmer-safe mt-1 text-sm text-secondary-text">
                    {propertyLabel}
                    {listing.property.address
                      ? ` · ${listing.property.address}`
                      : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-semibold text-primary-text">
                    {formatRent(listing.rent, listing.currency)}
                    <span className="text-sm font-normal text-secondary-text">
                      /{km ? "ខែ" : "mo"}
                    </span>
                  </p>
                  {listing.deposit && (
                    <p className="khmer-safe text-sm text-secondary-text">
                      {km ? "ប្រាក់កក់" : "Deposit"}:{" "}
                      {formatRent(listing.deposit, listing.currency)}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="badge badge-success">
                  {km ? "ទំនេរ" : "Available"}
                </span>
                {listing.roomType && (
                  <span className="badge badge-outline">{listing.roomType}</span>
                )}
                {t.has(furnishing) && (
                  <span className="badge badge-outline">{t(furnishing)}</span>
                )}
              </div>
              <ListingActions roomId={listing.id} title={title} locale={locale} />
            </section>

            <Panel title={km ? "ព័ត៌មានមូលដ្ឋាន" : "Basic information"}>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                <Fact
                  label={km ? "បន្ទប់គេង" : "Bedrooms"}
                  value={String(listing.bedCount)}
                />
                <Fact
                  label={km ? "បន្ទប់ទឹក" : "Bathrooms"}
                  value={String(listing.bathroomCount)}
                />
                <Fact
                  label={km ? "ទំហំ" : "Size"}
                  value={listing.areaSqm ? `${listing.areaSqm} m²` : dash}
                />
                <Fact
                  label={km ? "ជាន់" : "Floor"}
                  value={String(listing.floor)}
                />
                <Fact
                  label={km ? "អ្នកស្នាក់នៅអតិបរមា" : "Max occupants"}
                  value={listing.capacity ? String(listing.capacity) : dash}
                />
                <Fact
                  label={t("roomFurnishing")}
                  value={t.has(furnishing) ? t(furnishing) : dash}
                />
              </dl>
            </Panel>

            {listing.description && (
              <Panel title={km ? "ពិពណ៌នា" : "Description"}>
                <p className="khmer-safe whitespace-pre-line text-[15px] leading-relaxed">
                  {listing.description}
                </p>
              </Panel>
            )}

            {included.length > 0 && (
              <Panel title={km ? "លក្ខណៈពិសេស" : "Features and amenities"}>
                <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                  {included.map((label) => (
                    <Check key={label}>{label}</Check>
                  ))}
                </ul>
              </Panel>
            )}

            {(listing.property.curfew || listing.property.houseRules) && (
              <Panel title={t("propHouseRules")}>
                {listing.property.curfew && (
                  <p className="khmer-safe text-[15px]">
                    {t("propCurfew")}: {listing.property.curfew}
                  </p>
                )}
                {listing.property.houseRules && (
                  <p className="khmer-safe whitespace-pre-line text-[15px] leading-relaxed">
                    {listing.property.houseRules}
                  </p>
                )}
              </Panel>
            )}

            {(listing.property.address || map || embed) && (
              <Panel
                title={km ? "ទីតាំង" : "Location"}
                action={
                  map && (
                    <a
                      href={map}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm btn-outline"
                    >
                      {km ? "បើកផែនទី" : "Open map"} ↗
                    </a>
                  )
                }
              >
                <p className="khmer-safe text-[15px]">
                  {listing.property.address ?? propertyLabel}
                </p>
                {embed && (
                  <iframe
                    src={embed}
                    title={km ? "ផែនទីទីតាំង" : "Location map"}
                    loading="lazy"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                    className="h-80 w-full rounded-lg border-0 bg-base-200 sm:h-[26rem]"
                  />
                )}
              </Panel>
            )}

            {more.length > 0 && (
              <Panel title={km ? "ណែនាំសម្រាប់អ្នក" : "More rooms for you"}>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {more.map((room) => (
                    <RoomCard key={room.id} room={room} locale={locale} />
                  ))}
                </div>
              </Panel>
            )}
          </div>

          <aside className="grid gap-4 lg:sticky lg:top-24">
            <section className="panel grid gap-4 p-5">
              <div>
                <p className="khmer-safe text-sm text-secondary-text">
                  {km ? "ម្ចាស់ផ្ទះ" : "Listed by"}
                </p>
                <p className="khmer-safe text-lg font-semibold">
                  {propertyLabel}
                </p>
              </div>
              {listing.property.phone && (
                <a
                  href={`tel:${listing.property.phone}`}
                  className="btn btn-primary w-full"
                >
                  {km ? "ទូរស័ព្ទ" : "Call"} · {listing.property.phone}
                </a>
              )}
              {telegram && (
                <a
                  href={telegram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline w-full"
                >
                  Telegram ↗
                </a>
              )}
            </section>
            <section className="panel p-5">
              <h2 className="text-lg font-semibold">
                {km ? "ចាប់អារម្មណ៍បន្ទប់នេះ?" : "Interested in this room?"}
              </h2>
              <p className="khmer-safe mt-1 mb-4 text-sm text-secondary-text">
                {km
                  ? "ផ្ញើព័ត៌មានទំនាក់ទំនងរបស់អ្នក ដើម្បីឱ្យម្ចាស់ផ្ទះទាក់ទងមក។"
                  : "Leave your contact details and the owner will reach out."}
              </p>
              <InquiryForm roomId={listing.id} locale={locale} />
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
