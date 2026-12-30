const PHNOM_PENH_OFFSET_MS = 7 * 60 * 60 * 1000;

function toPhnomPenhParts(date: Date) {
  const shifted = new Date(date.getTime() + PHNOM_PENH_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

function dayNumber(parts: { year: number; month: number; day: number }) {
  return Math.floor(Date.UTC(parts.year, parts.month, parts.day) / 86_400_000);
}

/**
 * Formats an ISO timestamp in Asia/Phnom_Penh as Today / Yesterday / short date
 * with the HH:mm clock time below.
 */
export function formatNotificationTime(
  iso: string,
  locale: string,
  t: (key: string) => string,
): { dateLabel: string; clockLabel: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { dateLabel: iso, clockLabel: "" };
  }
  const target = toPhnomPenhParts(date);
  const today = toPhnomPenhParts(new Date());
  const diff = dayNumber(today) - dayNumber(target);

  let dateLabel: string;
  if (diff === 0) {
    dateLabel = t("notifToday");
  } else if (diff === 1) {
    dateLabel = t("notifYesterday");
  } else {
    dateLabel = new Intl.DateTimeFormat(locale === "km" ? "km-KH" : "en-US", {
      month: "short",
      day: "numeric",
      timeZone: "Asia/Phnom_Penh",
    }).format(date);
  }

  const clockLabel = `${String(target.hour).padStart(2, "0")}:${String(target.minute).padStart(2, "0")}`;
  return { dateLabel, clockLabel };
}
