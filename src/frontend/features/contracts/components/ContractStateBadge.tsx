"use client";
import { useTranslations } from "next-intl";
import type { ContractState } from "@/shared/types/contract.types";
import { Badge, type BadgeTone } from "@/frontend/components/ui/Badge";

const tones: Record<ContractState, BadgeTone> = {
  active: "success",
  scheduled: "info",
  expired: "error",
  renewed: "info",
  ended: "neutral",
  transferred: "info",
  cancelled: "neutral",
  draft: "neutral",
};

export function ContractStateBadge({ state }: { state: ContractState }) {
  const t = useTranslations();
  return (
    <Badge tone={tones[state]} className="h-auto min-h-5 whitespace-nowrap">
      {t("conState_" + state)}
    </Badge>
  );
}
