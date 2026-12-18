"use client";
import { useLocale } from "next-intl";
export function LanguageSwitcher() {
  const locale = useLocale();
  const next = locale === "en" ? "km" : "en";
  function switchLanguage() {
    const url = new URL(window.location.href);
    url.pathname = url.pathname.replace(/^\/(en|km)(?=\/|$)/, "/" + next);
    document.cookie = "locale=" + next + "; Path=/; SameSite=Lax";
    window.location.assign(url.href);
  }
  return (
    <button className="btn btn-ghost" onClick={switchLanguage}>
      {next === "km" ? "ខ្មែរ" : "English"}
    </button>
  );
}
