"use client";
import { useLocale } from "next-intl";
import { FlagIcon } from "../ui/FlagIcon";
export function LanguageSwitcher({
  className = "btn btn-ghost",
  compact = false,
}: {
  className?: string;
  /** Show only the flag on phones. */
  compact?: boolean;
}) {
  const locale = useLocale();
  const next = locale === "en" ? "km" : "en";
  function switchLanguage() {
    const url = new URL(window.location.href);
    url.pathname = url.pathname.replace(/^\/(en|km)(?=\/|$)/, "/" + next);
    document.cookie = "locale=" + next + "; Path=/; SameSite=Lax";
    window.location.assign(url.href);
  }
  return (
    <button
      type="button"
      className={className}
      lang={next}
      onClick={switchLanguage}
    >
      <FlagIcon locale={next} />
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}>
        {next === "km" ? "ខ្មែរ" : "English"}
      </span>
    </button>
  );
}
