"use client";
import { useTranslations } from "next-intl";
import type { DepositStatus } from "@/shared/types/deposit.types";
import { Badge, type BadgeTone } from "@/frontend/components/ui/Badge";

const tones: Record<DepositStatus, BadgeTone> = {
  held: "info",
  partially_settled: "warning",
  settled: "success",
  voided: "neutral",
};

export function DepositStatusBadge({ status }: { status: DepositStatus }) {
  const t = useTranslations();
  return (
    <Badge tone={tones[status]} className="h-auto min-h-5 whitespace-nowrap">
      {t("depStatus_" + status)}
    </Badge>
  );
}
