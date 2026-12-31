"use client";

import type { Listing } from "../data/listings";
import { PropertyCard } from "./PropertyCard";

type PropertyGridProps = {
  listings: readonly Listing[];
  savedIds: ReadonlySet<string>;
  onToggleSave: (id: string) => void;
  onClearFilters: () => void;
  heading?: string;
  viewAllLabel?: string;
};

export function PropertyGrid({
  listings,
  savedIds,
  onToggleSave,
  onClearFilters,
  heading = "Popular Rentals",
  viewAllLabel = "View All Properties",
}: PropertyGridProps) {
  return (
    <section
      id="popular-rentals"
      aria-labelledby="summit-popular-heading"
      className="mx-auto max-w-[1120px] scroll-mt-24 px-6 pt-12 pb-10"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h2
          id="summit-popular-heading"
          className="font-[family-name:var(--font-dm-serif-display)] text-[32px] leading-tight font-normal text-[#0B1A2E]"
        >
          {heading}
        </h2>
        <button
          type="button"
          onClick={onClearFilters}
          className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-[#B98A2E] bg-white px-5 text-[14px] font-semibold text-[#83600F] transition-colors hover:bg-[#FDF8EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]"
        >
          {viewAllLabel}
        </button>
      </div>

      {listings.length === 0 ? (
        <div
          role="status"
          className="rounded-[10px] border border-[#E1E5EB] bg-white px-6 py-12 text-center text-[15px] text-[#4A586B]"
        >
          No rentals match these filters. Choose View All Properties to clear them.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {listings.map((listing) => (
            <PropertyCard
              key={listing.id}
              listing={listing}
              saved={savedIds.has(listing.id)}
              onToggleSave={onToggleSave}
            />
          ))}
        </div>
      )}
    </section>
  );
}
