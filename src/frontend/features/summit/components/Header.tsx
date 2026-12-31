"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/frontend/components/common/LanguageSwitcher";
import { BrandMark } from "@/frontend/components/ui/BrandMark";

const NAV_ITEMS = [
  { key: "smNavHome", href: "#top" },
  { key: "smNavProperties", href: "#popular-rentals" },
  { key: "smNavServices", href: "#services" },
  { key: "smNavAbout", href: "#services" },
  { key: "smNavBlog", href: "#popular-rentals" },
  { key: "smNavContact", href: "#services" },
] as const;

type NavKey = (typeof NAV_ITEMS)[number]["key"];

type HeaderProps = {
  listPropertyHref?: string;
  // Set on other pages so the section links lead back to the homepage.
  homeHref?: string;
  currentKey?: NavKey;
};

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function Header({
  listPropertyHref = "#popular-rentals",
  homeHref = "",
  currentKey,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const t = useTranslations();
  // Tracked by key because several links share one section.
  const [picked, setActiveKey] = useState<NavKey | null>(null);
  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => "",
  );
  const activeKey =
    picked ??
    currentKey ??
    NAV_ITEMS.find((item) => item.href === hash)?.key ??
    "smNavHome";
  const navRef = useRef<HTMLElement>(null);
  const [bar, setBar] = useState<{
    left: number;
    right: number;
    forward: boolean;
  } | null>(null);

  // Also re-measures when fonts, language or screen width change the links.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const observer = new ResizeObserver(() => {
      const link = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!link?.offsetWidth) return;
      const left = link.offsetLeft;
      const right = nav.clientWidth - left - link.offsetWidth;
      setBar((prev) =>
        prev?.left === left && prev.right === right
          ? prev
          : { left, right, forward: !!prev && left > prev.left },
      );
    });
    observer.observe(nav);
    for (const link of nav.querySelectorAll("a")) observer.observe(link);
    return () => observer.disconnect();
  }, [activeKey]);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E1E5EB] bg-white">
      <div className="mx-auto flex h-[72px] max-w-[1120px] items-center justify-between gap-4 px-6">
        <a
          href={`${homeHref}#top`}
          className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]"
          aria-label={t("smHomeAria")}
        >
          <BrandMark className="h-7 w-auto shrink-0 text-[#0B1A2E]" />
          <span className="flex flex-col leading-tight">
            <span className="text-[17px] font-bold tracking-tight text-[#0B1A2E]">
              Juol
            </span>
            <span lang="km" className="text-[12px] font-medium text-[#4A586B]">
              ជួល
            </span>
          </span>
        </a>

        <nav
          ref={navRef}
          aria-label={t("smPrimaryNav")}
          className="relative hidden items-center gap-6 @min-[48rem]:flex"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.key}
              href={`${homeHref}${item.href}`}
              aria-current={item.key === activeKey ? "page" : undefined}
              onClick={() => setActiveKey(item.key)}
              className={`inline-flex min-h-[44px] items-center text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] ${
                item.key === activeKey
                  ? "text-[#83600F]"
                  : "text-[#0B1A2E] hover:text-[#83600F]"
              }`}
            >
              {t(item.key)}
            </a>
          ))}
          {bar && (
            // The leading edge moves first, so the line stretches then catches up.
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 h-[2px] bg-[#D9AE55] motion-reduce:transition-none!"
              style={{
                left: bar.left,
                right: bar.right,
                transition: `left 260ms ease ${bar.forward ? 140 : 0}ms, right 260ms ease ${bar.forward ? 0 : 140}ms`,
              }}
            />
          )}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSwitcher className="size-11 text-[#0B1A2E]" />
          <a
            href={listPropertyHref}
            className="hidden min-h-[44px] items-center justify-center rounded-[6px] bg-[#0B1A2E] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#15283F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] @min-[40rem]:inline-flex"
          >
            {t("smListProperty")}
          </a>

          <button
            type="button"
            aria-label={menuOpen ? t("smCloseMenu") : t("smOpenMenu")}
            aria-expanded={menuOpen}
            aria-controls="summit-mobile-nav"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[6px] border border-[#E1E5EB] text-[#0B1A2E] transition-colors hover:bg-[#F7F8FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] @min-[48rem]:hidden"
          >
            {menuOpen ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6L6 18" />
                <path d="M6 6l12 12" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="summit-mobile-nav"
          aria-label={t("smMobileNav")}
          className="border-t border-[#E1E5EB] bg-white px-6 py-3 @min-[48rem]:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.key}
                href={`${homeHref}${item.href}`}
                aria-current={item.key === activeKey ? "page" : undefined}
                onClick={() => {
                  setActiveKey(item.key);
                  setMenuOpen(false);
                }}
                className={`inline-flex min-h-[44px] items-center rounded-[6px] px-3 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] ${
                  item.key === activeKey
                    ? "bg-[#F7F8FA] text-[#83600F] underline decoration-[#D9AE55] decoration-2 underline-offset-4"
                    : "text-[#0B1A2E] hover:bg-[#F7F8FA]"
                }`}
              >
                {t(item.key)}
              </a>
            ))}
            <a
              href={listPropertyHref}
              onClick={() => setMenuOpen(false)}
              className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#0B1A2E] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#15283F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] @min-[40rem]:hidden"
            >
              {t("smListProperty")}
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
