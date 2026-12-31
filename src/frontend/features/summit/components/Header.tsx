"use client";

import { useState } from "react";
import { BrandMark } from "@/frontend/components/ui/BrandMark";

const NAV_ITEMS = [
  { label: "Home", href: "#top", active: true },
  { label: "Properties", href: "#popular-rentals", active: false },
  { label: "Services", href: "#services", active: false },
  { label: "About Us", href: "#services", active: false },
  { label: "Blog", href: "#popular-rentals", active: false },
  { label: "Contact", href: "#services", active: false },
] as const;

type HeaderProps = {
  listPropertyHref?: string;
};

export function Header({ listPropertyHref = "#popular-rentals" }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E1E5EB] bg-white">
      <div className="mx-auto flex h-[72px] max-w-[1120px] items-center justify-between gap-4 px-6">
        <a
          href="#top"
          className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55]"
          aria-label="Summit Rentals home"
        >
          <BrandMark className="h-7 w-auto shrink-0 text-[#0B1A2E]" />
          <span className="flex flex-col leading-tight">
            <span className="text-[17px] font-bold tracking-tight text-[#0B1A2E]">
              Summit
            </span>
            <span className="text-[12px] font-medium text-[#4A586B]">
              Rentals
            </span>
          </span>
        </a>

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.label}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`relative inline-flex min-h-[44px] items-center text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] ${
                item.active
                  ? "text-[#83600F] after:absolute after:right-0 after:bottom-2 after:left-0 after:h-[2px] after:bg-[#D9AE55]"
                  : "text-[#0B1A2E] hover:text-[#83600F]"
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href={listPropertyHref}
            className="hidden min-h-[44px] items-center justify-center rounded-[6px] bg-[#0B1A2E] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#15283F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] sm:inline-flex"
          >
            List Your Property
          </a>

          <button
            type="button"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="summit-mobile-nav"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[6px] border border-[#E1E5EB] text-[#0B1A2E] transition-colors hover:bg-[#F7F8FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] md:hidden"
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
          aria-label="Mobile navigation"
          className="border-t border-[#E1E5EB] bg-white px-6 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
                className={`inline-flex min-h-[44px] items-center rounded-[6px] px-3 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] ${
                  item.active
                    ? "bg-[#F7F8FA] text-[#83600F] underline decoration-[#D9AE55] decoration-2 underline-offset-4"
                    : "text-[#0B1A2E] hover:bg-[#F7F8FA]"
                }`}
              >
                {item.label}
              </a>
            ))}
            <a
              href={listPropertyHref}
              onClick={() => setMenuOpen(false)}
              className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#0B1A2E] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#15283F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AE55] sm:hidden"
            >
              List Your Property
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
