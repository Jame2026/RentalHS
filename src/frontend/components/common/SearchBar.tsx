import { Input } from "../ui/Input";
import { useTranslations } from "next-intl";
export function SearchBar({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations();
  return (
    <Input
      type="search"
      className="max-w-full"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={t("search")}
      placeholder={t("search")}
    />
  );
}
