"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  homepageDefaults,
  type HomepageSettings,
} from "@/shared/schemas/homepage.schema";
import { Header } from "./components/Header";
import { Hero } from "./components/Hero";
import { PropertyGrid } from "./components/PropertyGrid";
import { SearchBar } from "./components/SearchBar";
import { ServicesStrip } from "./components/ServicesStrip";
import {
  INITIAL_FILTERS,
  matchesFilters,
  SUMMIT_LISTINGS,
  type Listing,
  type SearchFilters,
} from "./data/listings";

const STORAGE_KEY = "summit-rentals-saved-ids";
const SAVED_EVENT = "summit-rentals-saved-change";

function subscribeSaved(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SAVED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SAVED_EVENT, onChange);
  };
}

function readSavedSnapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function SummitHome({
  settings = homepageDefaults,
  listings = SUMMIT_LISTINGS,
}: {
  settings?: HomepageSettings;
  listings?: readonly Listing[];
}) {
  const [filters, setFilters] = useState<SearchFilters>(INITIAL_FILTERS);
  const savedRaw = useSyncExternalStore(
    subscribeSaved,
    readSavedSnapshot,
    () => "[]",
  );

  const savedIds = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(savedRaw);
      if (Array.isArray(parsed)) {
        return new Set(
          parsed.filter((item): item is string => typeof item === "string"),
        );
      }
    } catch {
      // Ignore malformed storage entries.
    }
    return new Set<string>();
  }, [savedRaw]);

  function toggleSave(id: string) {
    const next = new Set(savedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
      window.dispatchEvent(new Event(SAVED_EVENT));
    } catch {
      // Ignore storage write errors (private browsing / disabled storage).
    }
  }

  function scrollToResults() {
    document
      .getElementById("popular-rentals")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const filteredListings = useMemo(
    () => listings.filter((listing) => matchesFilters(listing, filters)),
    [listings, filters],
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F7F8FA] font-[family-name:var(--font-figtree)] text-[#0B1A2E]">
      <Header listPropertyHref={settings.listPropertyHref} />
      <main>
        <Hero
          onExplore={scrollToResults}
          titleLine1={settings.heroTitleLine1}
          titleLine2={settings.heroTitleLine2}
          subtitle={settings.heroSubtitle}
          ctaLabel={settings.heroCtaLabel}
          image={settings.heroImage}
        >
          <SearchBar
            filters={filters}
            onChange={setFilters}
            onSearch={scrollToResults}
            buttonLabel={settings.searchButtonLabel}
          />
        </Hero>
        <PropertyGrid
          listings={filteredListings}
          savedIds={savedIds}
          onToggleSave={toggleSave}
          onClearFilters={() => setFilters(INITIAL_FILTERS)}
          heading={settings.popularTitle}
          viewAllLabel={settings.viewAllLabel}
        />
        <ServicesStrip items={settings.services} />
      </main>
    </div>
  );
}
