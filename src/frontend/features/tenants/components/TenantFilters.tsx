import { roomStatuses } from "@/shared/constants/statuses";
import { useTranslations } from "next-intl";
import { SearchBar } from "@/frontend/components/common/SearchBar";
import { Select } from "@/frontend/components/ui/Select";
type Props = {
  query: string;
  status: string;
  onQuery: (q: string) => void;
  onStatus: (s: string) => void;
};
export function TenantFilters({ query, status, onQuery, onStatus }: Props) {
  const t = useTranslations();
  return (
    <div className="flex flex-wrap gap-2 sm:flex-nowrap">
      <SearchBar value={query} onChange={onQuery} />
      <Select
        className="w-auto min-w-40 shrink-0"
        aria-label={t("status")}
        value={status}
        onChange={(e) => onStatus(e.target.value)}
      >
        {["all", ...roomStatuses].map((key) => (
          <option key={key} value={key}>
            {t(key)}
          </option>
        ))}
      </Select>
    </div>
  );
}
