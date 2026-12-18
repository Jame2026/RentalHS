import { useTranslations } from "next-intl";
export function Footer() {
  const t = useTranslations();
  return (
    <footer className="text-center text-sm opacity-60 pb-6">
      {t("brand")}
    </footer>
  );
}
