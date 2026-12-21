import { readApi } from "@/frontend/lib/server-api";
import type { Rental } from "@/shared/schemas/room.schema";
import type { DashboardOverview as Overview } from "@/shared/types/dashboard.types";
import { getLocale } from "next-intl/server";
import { formatDayMonthYear, formatWeekday } from "@/shared/utils/date";
import { DashboardOverview } from "@/frontend/features/dashboard/DashboardOverview";

export default async function Page() {
  const now = new Date();
  const { rentals, overview } = await readApi<{
    rentals: Rental[];
    overview: Overview;
  }>("dashboard");
  // Built on the server so the browser renders the same text.
  const dateLabel = `${formatWeekday(now, await getLocale())}, ${formatDayMonthYear(now)}`;
  return (
    <DashboardOverview
      initial={rentals}
      overview={overview}
      dateLabel={dateLabel}
    />
  );
}
