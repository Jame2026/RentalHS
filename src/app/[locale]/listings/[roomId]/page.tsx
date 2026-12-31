import Link from "next/link";
import { notFound } from "next/navigation";
import type { PublicListingSummary } from "@/shared/schemas/listing.schema";
import { localName } from "@/shared/utils/localized";
import { InquiryForm } from "@/frontend/features/listings/InquiryForm";

type Props = {
  params: Promise<{ locale: string; roomId: string }>;
};

function formatRent(rent: string, currency: "USD" | "KHR") {
  const num = Number(rent);
  if (currency === "KHR") return `${Math.round(num).toLocaleString("en-US")} ៛`;
  return `$${num.toLocaleString("en-US", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

async function fetchListing(
  roomId: string,
): Promise<PublicListingSummary | null> {
  const origin = (process.env.API_URL ?? "http://127.0.0.1:5000").replace(
    /\/$/,
    "",
  );
  try {
    const response = await fetch(
      `${origin}/api/v1/public/listings/${encodeURIComponent(roomId)}`,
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

export default async function PublicListingDetailPage({ params }: Props) {
  const { locale, roomId } = await params;
  const km = locale === "km";
  const listing = await fetchListing(roomId);
  if (!listing) notFound();

  const propertyLabel = localName(
    listing.property.name,
    listing.property.nameKm,
    locale,
  );
  const title =
    listing.title || `${km ? "បន្ទប់" : "Room"} ${listing.unit} · ${propertyLabel}`;

  return (
    <div className="min-h-screen bg-base-200/40 text-base-content">
      <header className="border-b border-base-300 bg-base-100">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <Link href={`/${locale}/listings`} className="btn btn-sm btn-ghost">
            ← {km ? "ត្រឡប់ទៅបញ្ជីបន្ទប់" : "Back to listings"}
          </Link>
          <Link
            href={`/${km ? "en" : "km"}/listings/${listing.id}`}
            className="btn btn-sm btn-ghost"
          >
            {km ? "EN" : "ខ្មែរ"}
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-4">
          <div className="panel overflow-hidden">
            <div className="aspect-[16/9] bg-base-200">
              {listing.coverImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={listing.coverImageUrl}
                  alt={title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-secondary-text">
                  {km ? "គ្មានរូបភាព" : "No photo"}
                </div>
              )}
            </div>
            <div className="grid gap-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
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
                    <p className="text-xs text-secondary-text">
                      {km ? "ប្រាក់កក់" : "Deposit"}:{" "}
                      {formatRent(listing.deposit, listing.currency)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <span className="badge badge-outline">
                  {listing.bedCount} {km ? "គ្រែ" : "Bed"}
                </span>
                <span className="badge badge-outline">
                  {listing.bathroomCount} {km ? "បន្ទប់ទឹក" : "Bath"}
                </span>
                {listing.capacity && (
                  <span className="badge badge-outline">
                    {km ? "អតិបរមា" : "Max"} {listing.capacity}
                  </span>
                )}
                {listing.areaSqm && (
                  <span className="badge badge-outline">
                    {listing.areaSqm} m²
                  </span>
                )}
                {listing.hasBalcony && (
                  <span className="badge badge-outline">
                    {km ? "វេរ៉ង់ដា" : "Balcony"}
                  </span>
                )}
                {listing.hasKitchen && (
                  <span className="badge badge-outline">
                    {km ? "ផ្ទះបាយ" : "Kitchen"}
                  </span>
                )}
              </div>

              {listing.description && (
                <p className="khmer-safe whitespace-pre-line text-sm leading-relaxed">
                  {listing.description}
                </p>
              )}

              {listing.property.phone && (
                <p className="text-sm">
                  <span className="text-secondary-text">
                    {km ? "ទំនាក់ទំនង" : "Contact"}:{" "}
                  </span>
                  <a
                    href={`tel:${listing.property.phone}`}
                    className="font-medium text-primary-text hover:underline"
                  >
                    {listing.property.phone}
                  </a>
                </p>
              )}
            </div>
          </div>
        </div>

        <aside className="panel h-fit p-5">
          <h2 className="text-lg font-semibold">
            {km ? "ចាប់អារម្មណ៍បន្ទប់នេះ?" : "Interested in this room?"}
          </h2>
          <p className="mt-1 mb-4 text-sm text-secondary-text">
            {km
              ? "ផ្ញើព័ត៌មានទំនាក់ទំនងរបស់អ្នក ដើម្បីឱ្យម្ចាស់ផ្ទះទាក់ទងមក។"
              : "Leave your contact details and the owner will reach out."}
          </p>
          <InquiryForm roomId={listing.id} locale={locale} />
        </aside>
      </main>
    </div>
  );
}
