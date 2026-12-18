export function formatDate(date: Date, locale = "en") {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "Asia/Phnom_Penh",
  }).format(date);
}
