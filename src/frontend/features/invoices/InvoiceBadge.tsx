import { useTranslations } from "next-intl";
import type { InvoiceState } from "@/shared/schemas/invoice-payment.schema";
import { Badge, type BadgeTone } from "@/frontend/components/ui/Badge";

const tones: Record<InvoiceState, BadgeTone> = {
  unpaid: "info",
  partial: "warning",
  overdue: "error",
  paid: "success",
  voided: "neutral",
};
export function InvoiceBadge({ state }: { state: InvoiceState }) {
  const t = useTranslations();
  return (
    <Badge tone={tones[state]} className="h-auto py-0.5">
      {t("invcState_" + state)}
    </Badge>
  );
}
