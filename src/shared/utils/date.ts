export const timeZone = "Asia/Phnom_Penh";

export function formatDate(date: Date, locale = "en") {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone,
  }).format(date);
}

// Use local calendar boundaries when grouping timestamps by billing month.
export function billingMonth(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")!.value;
  const month = parts.find((part) => part.type === "month")!.value;
  return `${year}-${month}`;
}

function partsOf(date: Date, options: Intl.DateTimeFormatOptions) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, ...options })
    .formatToParts(date)
    .map((part) => [part.type, part.value]);
  return Object.fromEntries(parts) as Record<string, string>;
}

// DD/MM/YYYY in Phnom Penh time. Accepts a Date or a YYYY-MM-DD string.
export function formatDayMonthYear(value: Date | string) {
  const date =
    typeof value === "string" && value.length === 10
      ? new Date(value + "T12:00:00+07:00")
      : new Date(value);
  const { day, month, year } = partsOf(date, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return `${day}/${month}/${year}`;
}

// DD/MM/YYYY HH:mm (24-hour) in Phnom Penh time: the one date-time format
// shown across the system.
export function formatDateTime(value: Date | string) {
  const { day, month, year, hour, minute } = partsOf(new Date(value), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return `${day}/${month}/${year} ${hour}:${minute}`;
}

// Not every browser knows Khmer month names, so they are kept here. Otherwise
// the server and the browser would show different text.
export const khmerMonths = [
  "មករា",
  "កុម្ភៈ",
  "មីនា",
  "មេសា",
  "ឧសភា",
  "មិថុនា",
  "កក្កដា",
  "សីហា",
  "កញ្ញា",
  "តុលា",
  "វិច្ឆិកា",
  "ធ្នូ",
];

// "2026-11-01" to "Nov" or "វិច្ឆិកា".
export function formatMonthName(day: string, locale: string) {
  const date = new Date(day + "T00:00:00Z");
  return locale === "km"
    ? khmerMonths[date.getUTCMonth()]
    : new Intl.DateTimeFormat("en-US", {
        month: "short",
        timeZone: "UTC",
      }).format(date);
}

// "2026-11-01" to "Nov 1, 2026", or "1 វិច្ឆិកា 2026" in Khmer.
export function formatDay(day: string, locale: string) {
  const date = new Date(day + "T00:00:00Z");
  if (locale === "km")
    return `${date.getUTCDate()} ${khmerMonths[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export function formatWeekday(date: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone }).format(
    date,
  );
}

// "YYYY-MM" to a short localized month label, such as "Dec 2025".
export function formatMonthLabel(month: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(month + "-15T00:00:00Z"));
}

// The billing months ending with the current Phnom Penh month, oldest first.
export function recentMonths(count: number, now = new Date()) {
  const [year, month] = billingMonth(now).split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1));
    return date.toISOString().slice(0, 7);
  });
}

// Midnight UTC on the first day of the current Phnom Penh month, matching how
// Prisma stores PostgreSQL DATE values.
export function monthStart(now = new Date()) {
  return new Date(billingMonth(now) + "-01T00:00:00Z");
}

// Today's date in Phnom Penh as YYYY-MM-DD.
export function localDate(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
