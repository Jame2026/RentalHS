"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  localized,
  slidesFor,
  type AuthPage,
  type LoginPageSettings,
} from "@/shared/schemas/login-page.schema";
import { BrandLogo } from "./BrandLogo";
import { SlideImage } from "./SlideImage";

const swipeDistance = 50;

export function ImageCarousel({
  settings,
  page,
  locale,
}: {
  settings: LoginPageSettings;
  page: AuthPage;
  locale: string;
}) {
  const t = useTranslations();
  const slides = slidesFor(settings, page);
  const count = slides.length;
  const [position, setPosition] = useState({ index: 0, previous: -1 });
  const [paused, setPaused] = useState(false);
  const swipeStart = useRef<number | null>(null);
  // The editor's preview can remove the slide being shown.
  const index = position.index < count ? position.index : 0;
  const { previous } = position;
  const next = (index + 1) % count;

  function show(target: number) {
    if (target !== index) setPosition({ index: target, previous: index });
  }

  const { autoplaySeconds } = settings;
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The editor passes NaN while its seconds box is empty.
    if (paused || still || count < 2 || !autoplaySeconds) return;
    const timer = setTimeout(
      () => setPosition({ index: next, previous: index }),
      autoplaySeconds * 1000,
    );
    return () => clearTimeout(timer);
  }, [paused, count, index, next, autoplaySeconds]);

  const slide = slides[index];
  if (!slide) return null;
  const fade = {
    animationDuration: settings.transitionMs + "ms",
  };
  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("lpCarousel")}
      className="relative isolate h-80 touch-pan-y overflow-hidden bg-stone-900 text-white select-none @3xl:h-auto"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      // Pressing on the pictures takes the focus while the pointer is there.
      onBlur={(event) => setPaused(event.currentTarget.matches(":hover"))}
      onPointerDown={(event) => {
        swipeStart.current = event.clientX;
      }}
      onPointerUp={(event) => {
        if (swipeStart.current === null) return;
        const moved = event.clientX - swipeStart.current;
        swipeStart.current = null;
        if (Math.abs(moved) >= swipeDistance)
          show(moved < 0 ? next : (index - 1 + count) % count);
      }}
      onPointerCancel={() => {
        swipeStart.current = null;
      }}
    >
      {slides.map(({ id, image }, i) => {
        // The new picture fades in over the previous one. The next one is
        // already in the page, invisible, so the browser loads it early.
        if (i !== index && i !== previous && i !== next) return null;
        const layer =
          i === index
            ? `z-10 ${previous >= 0 ? "animate-login-fade" : ""}`
            : i === previous
              ? "z-0"
              : "z-0 opacity-0";
        return (
          <SlideImage
            key={id}
            src={image}
            className={`absolute inset-0 size-full object-cover ${layer}`}
            style={i === index ? fade : undefined}
          />
        );
      })}
      <div className="absolute inset-0 z-20 bg-linear-to-t from-black/80 via-black/35 to-transparent" />
      <div className="relative z-30 flex h-full flex-col justify-end gap-4 p-7 pb-12 @3xl:p-10 @5xl:p-12">
        <BrandLogo settings={settings} light />
        <div
          key={slide.id}
          className={previous >= 0 ? "animate-login-fade" : ""}
          style={fade}
        >
          <h2 className="max-w-80 text-3xl leading-[1.1] font-bold tracking-tight text-balance khmer-safe @3xl:text-4xl @5xl:text-5xl">
            {localized(slide.title, locale)}
          </h2>
          <p className="mt-3 max-w-72 text-base text-white/90 khmer-safe @5xl:mt-5 @5xl:text-lg">
            {localized(slide.description, locale)}
          </p>
        </div>
        {count > 1 && (
          <div className="-mx-1 flex @5xl:mt-6">
            {slides.map(({ id }, i) => (
              <button
                key={id}
                type="button"
                aria-label={t("lpShowSlide", { number: i + 1 })}
                aria-current={i === index}
                onClick={() => show(i)}
                className="cursor-pointer rounded-full px-1 py-2.5 focus-visible:outline-2 focus-visible:outline-white"
              >
                <span
                  className={`block h-1.5 w-8 rounded-full transition-colors ${i === index ? "bg-white" : "bg-white/45"}`}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
