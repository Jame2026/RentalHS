"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BrandMark } from "@/frontend/components/ui/BrandMark";
import type {
  Listing,
  PropertyLocation,
  PropertyType,
} from "../data/listings";

type FooterProps = {
  headline: string;
  tagline: string;
  listPropertyHref: string;
  serviceTitles: readonly string[];
  listings: readonly Listing[];
  onSelectLocation: (location: PropertyLocation) => void;
  onSelectType: (type: PropertyType) => void;
};

const PAGE_BG = "#F7F8FA";
const linkClass =
  "inline-flex min-h-[36px] items-center gap-2.5 text-[15px] text-white/80 transition-colors hover:text-[#D9AE55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]";

function countBy<T extends string>(values: readonly T[]) {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function Chevron() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#D9AE55"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#D9AE55"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5" />
    </svg>
  );
}

function Column({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className="border-b border-white/15 pb-4 text-[17px] font-semibold text-white">
        {title}
      </h2>
      <ul className="mt-4 grid gap-0.5">{children}</ul>
    </div>
  );
}

// Every value here comes from the saved homepage settings or the live
// listings, so the footer never shows contact details or claims we don't hold.
export function Footer({
  headline,
  tagline,
  listPropertyHref,
  serviceTitles,
  listings,
  onSelectLocation,
  onSelectType,
}: FooterProps) {
  const t = useTranslations();
  const km = useLocale() === "km";
  const word = (prefix: string, value: string) =>
    t.has(`${prefix}${value}`) ? t(`${prefix}${value}`) : value;
  const areas = useMemo(
    () => countBy(listings.map((listing) => listing.location)),
    [listings],
  );
  const types = useMemo(
    () => countBy(listings.map((listing) => listing.type)),
    [listings],
  );
  const flare = (corner: "0% 100%" | "100% 100%") => ({
    background: `radial-gradient(circle at ${corner}, transparent 39px, ${PAGE_BG} 40px)`,
  });

  return (
    <footer
      aria-label={t("smFooterAria")}
      className="relative mt-4 rounded-t-[48px] bg-[#0B1A2E] text-white"
    >
      {/* Light tab hanging from the top edge, joined by concave curves */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2">
        <div className="relative">
          <span
            aria-hidden="true"
            className="absolute top-0 -left-10 h-10 w-10"
            style={flare("0% 100%")}
          />
          <span
            aria-hidden="true"
            className="absolute top-0 -right-10 h-10 w-10"
            style={flare("100% 100%")}
          />
          <div className="flex min-w-[min(88vw,640px)] flex-col items-center gap-3 rounded-b-[40px] bg-[#F7F8FA] px-8 pt-6 pb-8 text-center text-[#0B1A2E] @min-[40rem]:flex-row @min-[40rem]:justify-between @min-[40rem]:text-left">
            <p className="text-[15px] font-medium">
              {t("smOwnProperty")}
            </p>
            <a
              href={listPropertyHref}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#D9AE55] px-6 text-[14px] font-semibold text-[#0B1A2E] transition-colors hover:bg-[#E5BE6C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1A2E]"
            >
              {t("smListProperty")}
            </a>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1120px] px-6 pt-44 pb-8 @min-[40rem]:pt-36">
        <div className="grid gap-10 @min-[48rem]:grid-cols-2 @min-[64rem]:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="grid content-start gap-5">
            <a
              href="#top"
              className="inline-flex items-center gap-2.5"
              aria-label={t("smHomeAria")}
            >
              <BrandMark className="h-9 w-auto shrink-0 text-white" />
              <span className="flex flex-col leading-tight">
                <span className="text-[19px] font-bold tracking-tight">
                  Juol
                </span>
                <span lang="km" className="text-[13px] font-medium text-white/70">
                  ជួល
                </span>
              </span>
            </a>
            <p
              className={`font-[family-name:var(--font-dm-serif-display)] text-[26px] leading-tight text-[#D9AE55] ${km ? "" : "italic"}`}
            >
              {headline}
            </p>
            <p className="max-w-[360px] text-[15px] leading-relaxed text-white/80">
              {tagline}
            </p>
            {serviceTitles.length > 0 && (
              <ul aria-label={t("smOurServices")} className="flex flex-wrap gap-2.5">
                {serviceTitles.map((title) => (
                  <li
                    key={title}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 px-3.5 py-1.5 text-[13px] text-white/85"
                  >
                    <CheckIcon />
                    {title}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Column title={t("smFooterExplore")}>
            <li>
              <a href="#popular-rentals" className={linkClass}>
                <Chevron />
                {t("smNavProperties")}
              </a>
            </li>
            <li>
              <a href="#services" className={linkClass}>
                <Chevron />
                {t("smNavServices")}
              </a>
            </li>
            <li>
              <a href={listPropertyHref} className={linkClass}>
                <Chevron />
                {t("smListProperty")}
              </a>
            </li>
            <li>
              <a href="#top" className={linkClass}>
                <Chevron />
                {t("smBackToTop")}
              </a>
            </li>
          </Column>

          {areas.length > 0 && (
            <Column title={t("smBrowseArea")}>
              {areas.map(([area, count]) => (
                <li key={area}>
                  <button
                    type="button"
                    onClick={() => onSelectLocation(area)}
                    className={linkClass}
                  >
                    <Chevron />
                    {word("smLoc_", area)}
                    <span className="text-[13px] text-white/50">({count})</span>
                  </button>
                </li>
              ))}
            </Column>
          )}

          {types.length > 0 && (
            <Column title={t("smPropertyTypes")}>
              {types.map(([type, count]) => (
                <li key={type}>
                  <button
                    type="button"
                    onClick={() => onSelectType(type)}
                    className={linkClass}
                  >
                    <Chevron />
                    {word("smType_", type)}
                    <span className="text-[13px] text-white/50">({count})</span>
                  </button>
                </li>
              ))}
            </Column>
          )}
        </div>

        {/* Divider that rises into a curve behind the copyright line */}
        <div className="relative mt-14">
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 40"
            preserveAspectRatio="none"
            className="block h-10 w-full"
          >
            <path
              d="M0 39 H330 C405 39 420 2 500 2 C580 2 595 39 670 39 H1000"
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <p className="absolute inset-x-0 top-3 text-center text-[14px] text-white/80">
            {t("smRights", { year: new Date().getFullYear() })}
          </p>
        </div>
      </div>
    </footer>
  );
}
