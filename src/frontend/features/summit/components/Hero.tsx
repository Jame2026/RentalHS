"use client";

import type { ReactNode } from "react";

type HeroProps = {
  onExplore: () => void;
  titleLine1?: string;
  titleLine2?: string;
  subtitle?: string;
  ctaLabel?: string;
  image?: string;
  children?: ReactNode;
};

export function Hero({
  onExplore,
  titleLine1 = "Find Your",
  titleLine2 = "Perfect Home",
  subtitle = "Discover beautiful and affordable rental properties in the best locations.",
  ctaLabel = "Explore Properties",
  image = "/images/hero.jpg",
  children,
}: HeroProps) {
  return (
    <section
      id="top"
      aria-labelledby="summit-hero-heading"
      className="relative isolate overflow-hidden bg-[#1D1610]"
    >
      {/* Background photograph with graceful warm dusk fallback */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-20 bg-gradient-to-br from-[#2B2118] via-[#243248] to-[#3B2E22]"
      />
      {image.trim() && (
        // eslint-disable-next-line @next/next/no-img-element -- Local placeholder or configured hero image
        <img
          src={image}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-center"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
      {/* Dark left-to-right gradient for guaranteed >= 4.5:1 text contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0B1A2E]/90 via-[#0B1A2E]/70 to-[#0B1A2E]/35"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[#0B1A2E]/85 to-transparent"
      />

      <div className="mx-auto flex max-w-[1120px] flex-col justify-between gap-10 px-6 pt-14 pb-8 @min-[40rem]:pt-20 @min-[48rem]:gap-14">
        <div className="max-w-[540px]">
          <h1
            id="summit-hero-heading"
            className="font-[family-name:var(--font-dm-serif-display)] text-[40px] leading-[1.08] font-normal tracking-tight text-white @min-[40rem]:text-[54px]"
          >
            {titleLine1}
            <span className="block text-[#D9AE55]">{titleLine2}</span>
          </h1>
          <p className="mt-4 max-w-[440px] text-[16px] leading-relaxed text-[#E7ECF2]">
            {subtitle}
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="mt-7 inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-[#B98A2E] bg-[#D9AE55] px-6 text-[15px] font-semibold text-[#0B1A2E] transition-colors hover:bg-[#E2BC6B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {ctaLabel}
          </button>
        </div>

        {children}
      </div>
    </section>
  );
}
