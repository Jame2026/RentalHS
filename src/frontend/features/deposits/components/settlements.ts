import type { DepositTransactionType } from "@/shared/types/deposit.types";
import type { NavIcon } from "@/frontend/lib/navigation";
import {
  BanknotesIcon,
  DocumentTextIcon,
  NoSymbolIcon,
} from "@/frontend/lib/icons";

export type SettlementType = Exclude<DepositTransactionType, "voided">;

export const settlements: {
  type: SettlementType;
  icon: NavIcon;
  label: string;
}[] = [
  { type: "applied", icon: DocumentTextIcon, label: "depApply" },
  { type: "refunded", icon: BanknotesIcon, label: "depRefund" },
  { type: "forfeited", icon: NoSymbolIcon, label: "depForfeit" },
];
