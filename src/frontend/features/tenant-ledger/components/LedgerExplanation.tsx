"use client";
import { useTranslations } from "next-intl";

export function LedgerExplanation() {
  const t = useTranslations();
  return (
    <p className="text-xs leading-relaxed text-secondary-text khmer-safe md:text-right">
      {t("ledgerExplanation")}
    </p>
  );
}
