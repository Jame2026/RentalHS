import { getLocale } from "next-intl/server";
import { getDashboardData } from "@/backend/modules/dashboard";
import { formatDayMonthYear, formatWeekday } from "@/shared/utils/date";
import { DashboardOverview } from "@/frontend/features/dashboard/DashboardOverview";

export default async function Page() {
  const now = new Date();
  const { rentals, overview } = await getDashboardData(now);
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
