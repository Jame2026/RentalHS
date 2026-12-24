"use client";
import { useLocale } from "next-intl";
import type { Locale } from "@/shared/constants/locales";
import { GlobeAltIcon } from "../../lib/icons";
import { Button } from "../ui/Button";

function choose(next: Locale) {
  const url = new URL(window.location.href);
  url.pathname = url.pathname.replace(/^\/(en|km)(?=\/|$)/, "/" + next);
  document.cookie = "locale=" + next + "; Path=/; SameSite=Lax";
  // Signed out, only the browser remembers it.
  void fetch("/api/v1/viewer/locale", {
    method: "PUT",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ locale: next }),
  }).catch(() => {});
  window.location.assign(url.href);
}

// One click changes to the other language. The choice is kept for the
// signed-in user on every device.
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const next: Locale = useLocale() === "en" ? "km" : "en";
  // Named in the language it changes to, so its readers recognize it.
  const name = next === "km" ? "ខ្មែរ" : "English";
  return (
    <Button
      className={"btn-ghost btn-square btn-sm " + className}
      lang={next}
      aria-label={name}
      title={name}
      onClick={() => choose(next)}
    >
      <GlobeAltIcon aria-hidden="true" className="size-5" />
    </Button>
  );
}
