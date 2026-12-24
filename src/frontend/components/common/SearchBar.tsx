import { Input } from "../ui/Input";
import { useTranslations } from "next-intl";
export function SearchBar({
  value,
  onChange,
  label,
}: {
  value: string;
  /** What is searched. Units and tenants unless given. */
  label?: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations();
  const text = label ?? t("search");
  return (
    <Input
      type="search"
      className="max-w-full"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={text}
      placeholder={text}
    />
  );
}
