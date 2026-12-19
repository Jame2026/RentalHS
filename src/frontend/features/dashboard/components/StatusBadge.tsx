"use client";
import { useTranslations } from "next-intl";
import { Badge } from "@/frontend/components/ui/Badge";
import { statusBadges } from "./status";

export function StatusBadge({ status }: { status: string }) {
  const t = useTranslations();
  const badge = statusBadges[status];
  return <Badge tone={badge.tone}>{t(badge.key)}</Badge>;
}

export function useStatusOptions(statuses: string[]) {
  const t = useTranslations();
  return statuses.map((value) => ({
    value,
    label: t(statusBadges[value].key),
  }));
}
