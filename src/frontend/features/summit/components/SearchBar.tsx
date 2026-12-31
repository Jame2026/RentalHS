"use client";

import {
  LOCATION_OPTIONS,
  PRICE_OPTIONS,
  TYPE_OPTIONS,
  type PriceRangeValue,
  type SearchFilters,
} from "../data/listings";

type SearchBarProps = {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  onSearch: () => void;
  buttonLabel?: string;
};

export function SearchBar({
  filters,
  onChange,
  onSearch,
  buttonLabel = "Search Properties",
}: SearchBarProps) {
  return (
    <form
      role="search"
      aria-label="Filter rental properties"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch();
      }}
      className="grid grid-cols-1 items-end gap-4 rounded-[10px] bg-[#0B1A2E]/95 p-5 shadow-lg sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
    >
      <div className="grid gap-1.5">
        <label
          htmlFor="summit-filter-location"
          className="text-[13px] font-medium text-[#C7D0DC]"
        >
          Location
        </label>
        <div className="relative">
          <select
            id="summit-filter-location"
            value={filters.location}
            onChange={(event) =>
              onChange({
                ...filters,
                location: event.target.value as SearchFilters["location"],
              })
            }
            className="min-h-[44px] w-full appearance-none rounded-[6px] border border-[#52647C] bg-[#15283F] pr-10 pl-3.5 text-[14px] text-white transition-colors hover:border-[#D9AE55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]"
          >
            {LOCATION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown />
        </div>
      </div>

      <div className="grid gap-1.5">
        <label
          htmlFor="summit-filter-type"
          className="text-[13px] font-medium text-[#C7D0DC]"
        >
          Property Type
        </label>
        <div className="relative">
          <select
            id="summit-filter-type"
            value={filters.type}
            onChange={(event) =>
              onChange({
                ...filters,
                type: event.target.value as SearchFilters["type"],
              })
            }
            className="min-h-[44px] w-full appearance-none rounded-[6px] border border-[#52647C] bg-[#15283F] pr-10 pl-3.5 text-[14px] text-white transition-colors hover:border-[#D9AE55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]"
          >
            {TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown />
        </div>
      </div>

      <div className="grid gap-1.5">
        <label
          htmlFor="summit-filter-price"
          className="text-[13px] font-medium text-[#C7D0DC]"
        >
          Price Range
        </label>
        <div className="relative">
          <select
            id="summit-filter-price"
            value={filters.priceRange}
            onChange={(event) =>
              onChange({
                ...filters,
                priceRange: event.target.value as PriceRangeValue,
              })
            }
            className="min-h-[44px] w-full appearance-none rounded-[6px] border border-[#52647C] bg-[#15283F] pr-10 pl-3.5 text-[14px] text-white transition-colors hover:border-[#D9AE55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]"
          >
            {PRICE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown />
        </div>
      </div>

      <button
        type="submit"
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] border border-[#B98A2E] bg-[#D9AE55] px-6 text-[14px] font-semibold text-[#0B1A2E] transition-colors hover:bg-[#E2BC6B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:w-auto"
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span>{buttonLabel}</span>
      </button>
    </form>
  );
}

function ChevronDown() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#C7D0DC"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
