"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  homepageDefaults,
  type HomepageSettings,
} from "@/shared/schemas/homepage.schema";
import { Footer } from "./components/Footer";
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
  const t = useTranslations();
  const locale = useLocale();
  // Text still equal to the built-in default follows the visitor's language.
  // Text staff have edited is shown exactly as saved.
  const text = (stored: string, fallback: string, key: string) =>
    stored === fallback ? t(key) : stored;
  const services = settings.services.map((service, index) => ({
    title: text(
      service.title,
      homepageDefaults.services[index]?.title ?? "",
      `smSvc${index + 1}Title`,
    ),
    description: text(
      service.description,
      homepageDefaults.services[index]?.description ?? "",
      `smSvc${index + 1}Desc`,
    ),
  }));
  const heroLine1 = text(
    settings.heroTitleLine1,
    homepageDefaults.heroTitleLine1,
    "smHeroLine1",
  );
  const heroLine2 = text(
    settings.heroTitleLine2,
    homepageDefaults.heroTitleLine2,
    "smHeroLine2",
  );
  const heroSubtitle = text(
    settings.heroSubtitle,
    homepageDefaults.heroSubtitle,
    "smHeroSubtitle",
  );
  const listPropertyHref = settings.listPropertyHref.replace(
    /^\/(en|km)(?=\/|$)/,
    `/${locale}`,
  );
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
    <div
      lang={locale}
      className="@container min-h-screen overflow-x-clip bg-[#F7F8FA] text-[#0B1A2E]"
      style={{
        fontFamily: "var(--font-figtree), var(--rhms-font-km), sans-serif",
        lineHeight: locale === "km" ? 1.7 : undefined,
      }}
    >
      <Header listPropertyHref={listPropertyHref} />
      <main>
        <Hero
          onExplore={scrollToResults}
          titleLine1={heroLine1}
          titleLine2={heroLine2}
          subtitle={heroSubtitle}
          ctaLabel={text(
            settings.heroCtaLabel,
            homepageDefaults.heroCtaLabel,
            "smHeroCta",
          )}
          image={settings.heroImage}
        >
          <SearchBar
            filters={filters}
            onChange={setFilters}
            onSearch={scrollToResults}
            buttonLabel={text(
              settings.searchButtonLabel,
              homepageDefaults.searchButtonLabel,
              "smSearchBtn",
            )}
          />
        </Hero>
        <PropertyGrid
          listings={filteredListings}
          savedIds={savedIds}
          onToggleSave={toggleSave}
          onClearFilters={() => setFilters(INITIAL_FILTERS)}
          heading={text(
            settings.popularTitle,
            homepageDefaults.popularTitle,
            "smPopularTitle",
          )}
          viewAllLabel={text(
            settings.viewAllLabel,
            homepageDefaults.viewAllLabel,
            "smViewAll",
          )}
        />
        <ServicesStrip items={services} />
      </main>
      <Footer
        headline={`${heroLine1} ${heroLine2}`}
        tagline={heroSubtitle}
        listPropertyHref={listPropertyHref}
        serviceTitles={services.map((service) => service.title)}
        listings={listings}
        onSelectLocation={(location) => {
          setFilters({ ...INITIAL_FILTERS, location });
          scrollToResults();
        }}
        onSelectType={(type) => {
          setFilters({ ...INITIAL_FILTERS, type });
          scrollToResults();
        }}
      />
    </div>
  );
}
