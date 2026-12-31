"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { formatMonthlyPrice, type Listing } from "../data/listings";

type PropertyCardProps = {
  listing: Listing;
  saved: boolean;
  onToggleSave: (id: string) => void;
};

export function PropertyCard({
  listing,
  saved,
  onToggleSave,
}: PropertyCardProps) {
  const [imageMissing, setImageMissing] = useState(false);
  const t = useTranslations();
  // Known areas, types and the sample titles have translations. Anything
  // typed by staff in the database is shown as written.
  const word = (prefix: string, value: string) =>
    t.has(`${prefix}${value}`) ? t(`${prefix}${value}`) : value;
  const location = word("smLoc_", listing.location);
  const type = word("smType_", listing.type);
  const sample = /^(\d+) Bedroom (Villa|Apartment|Flat)$/.exec(listing.title);
  const title = sample
    ? t("smBedroomTitle", { count: sample[1], type: word("smType_", sample[2]) })
    : listing.title;
  const badge = listing.badge === "For rent" ? t("smForRent") : listing.badge;

  return (
    <article className="relative flex flex-col overflow-hidden rounded-[10px] border border-[#E1E5EB] bg-white transition-shadow hover:shadow-md">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-[#354B66] via-[#53687E] to-[#C8A878]">
        {!imageMissing ? (
          // eslint-disable-next-line @next/next/no-img-element -- Local placeholder image added by user
          <img
            src={listing.image}
            alt={listing.imageAlt}
            loading="lazy"
            onError={() => setImageMissing(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-full w-full items-center justify-center text-xs font-medium text-white/90"
          >
            {type} · {location}
          </div>
        )}

        <span className="absolute top-3 left-3 rounded-[6px] bg-[#0B1A2E] px-2.5 py-1 text-[12px] font-semibold text-white">
          {badge}
        </span>

        <button
          type="button"
          aria-label={
            saved
              ? t("smUnsaveAria", { title, location })
              : t("smSaveAria", { title, location })
          }
          aria-pressed={saved}
          onClick={() => onToggleSave(listing.id)}
          className="absolute top-1.5 right-1.5 z-10 inline-flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[#0B1A2E]/45 text-white backdrop-blur-[2px] transition-colors hover:bg-[#0B1A2E]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill={saved ? "#D9AE55" : "none"}
            stroke={saved ? "#D9AE55" : "currentColor"}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 20.5l-1.4-1.28C5.4 14.5 2 11.4 2 7.6 2 4.6 4.4 2.5 7.2 2.5c1.7 0 3.4.8 4.8 2.2 1.4-1.4 3.1-2.2 4.8-2.2 2.8 0 5.2 2.1 5.2 5.1 0 3.8-3.4 6.9-8.6 11.62L12 20.5z" />
          </svg>
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-[16px] font-semibold leading-snug text-[#0B1A2E]">
          {listing.href ? (
            // The link covers the whole card. The save button sits above it.
            <a
              href={listing.href}
              className="after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]"
            >
              {title}
            </a>
          ) : (
            title
          )}
        </h3>
        <p className="mt-0.5 text-[13px] text-[#4A586B]">
          {location}, {word("smCity_", listing.city)}
        </p>

        <p className="mt-2.5 text-[16px] font-bold text-[#83600F]">
          {formatMonthlyPrice(listing.pricePerMonth)}
          <span className="text-[13px] font-normal text-[#4A586B]">
            {" "}
            {t("smPerMonth")}
          </span>
        </p>

        <div className="mt-auto pt-3.5">
          <div className="flex items-center justify-between gap-2 border-t border-[#E1E5EB] pt-3 text-[12px] font-medium text-[#4A586B]">
            <span>{t("smBeds", { count: listing.beds })}</span>
            <span>{t("smBaths", { count: listing.baths })}</span>
            <span>{t("smSqm", { count: listing.sqm })}</span>
          </div>
        </div>
      </div>
    </article>
  );
}
