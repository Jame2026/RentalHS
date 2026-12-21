import { useTranslations } from "next-intl";
import type { PropertyStatus } from "@/shared/schemas/property.schema";
import { Badge } from "@/frontend/components/ui/Badge";

const tones = {
  active: "success",
  inactive: "neutral",
  under_construction: "info",
  maintenance: "warning",
} as const;

export function PropertyStatusBadge({
  status,
  archived,
}: {
  status: PropertyStatus;
  archived: boolean;
}) {
  const t = useTranslations();
  return (
    <Badge tone={archived ? "neutral" : tones[status]}>
      {t(archived ? "propArchived" : "propStatus_" + status)}
    </Badge>
  );
}
