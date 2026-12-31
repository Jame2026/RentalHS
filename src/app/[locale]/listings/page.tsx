import Form from "next/form";
import Link from "next/link";
import type { PublicListingSummary } from "@/shared/schemas/listing.schema";
import { localName } from "@/shared/utils/localized";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

function formatRent(rent: string, currency: "USD" | "KHR") {
  const num = Number(rent);
  if (currency === "KHR") return `${Math.round(num).toLocaleString("en-US")} ៛`;
  return `$${num.toLocaleString("en-US", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

async function fetchListings(
  searchParams: Record<string, string | undefined>,
): Promise<PublicListingSummary[]> {
  const origin = (process.env.API_URL ?? "http://127.0.0.1:5000").replace(
    /\/$/,
    "",
  );
  const query = new URLSearchParams();
  for (const key of ["q", "minRent", "maxRent", "capacity"]) {
    const val = searchParams[key]?.trim();
    if (val) query.set(key, val);
  }
  const suffix = query.toString() ? `?${query}` : "";
  try {
    const response = await fetch(`${origin}/api/v1/public/listings${suffix}`, {
      cache: "no-store",
    });
    if (!response.ok) return [];
    const data = (await response.json()) as {
      listings?: PublicListingSummary[];
    };
    return data.listings ?? [];
  } catch {
    return [];
  }
}

export default async function PublicListingsPage({
  params,
  searchParams,
}: Props) {
  const { locale } = await params;
  const filters = await searchParams;
  const km = locale === "km";
  const otherLocale = km ? "en" : "km";
  const listings = await fetchListings(filters);

  return (
    <div className="min-h-screen bg-base-200/40 text-base-content">
      <header className="border-b border-base-300 bg-base-100">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <Link href={`/${locale}/listings`} className="text-lg font-semibold">
            {km ? "បន្ទប់ជួលទំនេរ" : "Available Rentals"}
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href={`/${otherLocale}/listings`}
              className="btn btn-sm btn-ghost"
            >
              {km ? "EN" : "ខ្មែរ"}
            </Link>
            <Link href={`/${locale}/login`} className="btn btn-sm btn-outline">
              {km ? "ចូលប្រព័ន្ធ" : "Owner Login"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6">
        <section>
          <h1 className="text-2xl font-semibold">
            {km ? "ស្វែងរកបន្ទប់ជួល" : "Find a room for rent"}
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            {km
              ? "បង្ហាញតែបន្ទប់ទំនេរដែលម្ចាស់ផ្ទះបានបើកផ្សព្វផ្សាយប៉ុណ្ណោះ។"
              : "Showing available rooms published directly by property owners."}
          </p>
        </section>

        <Form
          action={`/${locale}/listings`}
          className="panel grid items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <label className="grid gap-1 text-sm lg:col-span-2">
            <span>{km ? "ស្វែងរក" : "Search"}</span>
            <input
              name="q"
              defaultValue={filters.q ?? ""}
              className="input input-bordered w-full"
              placeholder={
                km
                  ? "ឈ្មោះអគារ តំបន់ ឬលេខបន្ទប់"
                  : "Property, district, or room unit"
              }
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span>{km ? "តម្លៃអប្បបរមា" : "Min rent"}</span>
            <input
              name="minRent"
              type="number"
              min="0"
              defaultValue={filters.minRent ?? ""}
              className="input input-bordered w-full"
              placeholder="0"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span>{km ? "តម្លៃអតិបរមា" : "Max rent"}</span>
            <input
              name="maxRent"
              type="number"
              min="0"
              defaultValue={filters.maxRent ?? ""}
              className="input input-bordered w-full"
              placeholder="500"
            />
          </label>
          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary flex-1">
              {km ? "ស្វែងរក" : "Search"}
            </button>
            <Link href={`/${locale}/listings`} className="btn btn-ghost">
              {km ? "សម្អាត" : "Clear"}
            </Link>
          </div>
        </Form>

        {listings.length === 0 ? (
          <div className="panel p-10 text-center text-sm text-secondary-text">
            {km
              ? "មិនមានបន្ទប់ជួលដែលត្រូវនឹងការស្វែងរកទេ។"
              : "No published available rooms match your search."}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((item) => {
              const title =
                item.title ||
                `${km ? "បន្ទប់" : "Room"} ${item.unit} · ${localName(item.property.name, item.property.nameKm, locale)}`;
              return (
                <Link
                  key={item.id}
                  href={`/${locale}/listings/${item.id}`}
                  className="panel overflow-hidden transition hover:border-primary"
                >
                  <div className="aspect-[16/10] bg-base-200">
                    {item.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.coverImageUrl}
                        alt={title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-secondary-text">
                        {km ? "គ្មានរូបភាព" : "No photo"}
                      </div>
                    )}
                  </div>
                  <div className="grid gap-1.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="khmer-safe font-semibold">{title}</h2>
                      <span className="shrink-0 font-semibold text-primary-text">
                        {formatRent(item.rent, item.currency)}
                        <span className="text-xs font-normal text-secondary-text">
                          /{km ? "ខែ" : "mo"}
                        </span>
                      </span>
                    </div>
                    <p className="khmer-safe text-sm text-secondary-text">
                      {localName(
                        item.property.name,
                        item.property.nameKm,
                        locale,
                      )}
                      {item.property.address ? ` · ${item.property.address}` : ""}
                    </p>
                    <p className="text-xs text-secondary-text">
                      {item.bedCount} {km ? "គ្រែ" : "bed"} ·{" "}
                      {item.bathroomCount} {km ? "បន្ទប់ទឹក" : "bath"}
                      {item.capacity
                        ? ` · ${km ? "អតិបរមា" : "max"} ${item.capacity}`
                        : ""}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
