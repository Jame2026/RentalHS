import { useTranslations } from "next-intl";
import type { RoomStatus } from "@/shared/enums/room-status";
import { formatLedgerDate } from "@/shared/utils/ledger-text";
import { Badge } from "@/frontend/components/ui/Badge";

// Always the word as well as the color, and the day a signed tenant moves in.
export function RoomStatusBadge({
  status,
  movesIn = null,
}: {
  status: RoomStatus;
  movesIn?: string | null;
}) {
  const t = useTranslations();
  return (
    <span className="grid justify-items-start gap-1">
      <Badge
        tone={
          status === "occupied"
            ? "occupied"
            : status === "available"
              ? "success"
              : "neutral"
        }
      >
        {t(status)}
      </Badge>
      {movesIn && (
        <span className="text-xs whitespace-nowrap text-secondary-text khmer-safe">
          {t("roomMovesIn", { date: formatLedgerDate(movesIn) })}
        </span>
      )}
    </span>
  );
}
