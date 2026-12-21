import { useTranslations } from "next-intl";

// First stop for keyboard users. Jumps past the header and navigation.
export function SkipLink() {
  const t = useTranslations();
  return (
    <a
      href="#main"
      className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:h-11 focus:px-4"
    >
      {t("skipToContent")}
    </a>
  );
}
