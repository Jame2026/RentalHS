import type { ActivityKind, ActivityRow } from "@/shared/activity-logs";
import type { Locale } from "@/shared/constants/locales";
import { timeZone } from "@/shared/utils/date";
import { csvField } from "../tenant-ledger/tenant-ledger.calculator";

const timestamp = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  dateStyle: "short",
  timeStyle: "medium",
  hourCycle: "h23",
});

const kinds: Record<ActivityKind, [en: string, km: string]> = {
  created: ["Created", "បានបង្កើត"],
  updated: ["Updated", "បានកែប្រែ"],
  voided: ["Voided", "បានចាត់ទុកជាមោឃៈ"],
  archived: ["Archived", "បានទុកក្នុងបណ្ណសារ"],
  restored: ["Restored", "បានស្ដារឡើងវិញ"],
  exported: ["Exported", "បាននាំចេញ"],
  signed_in: ["Signed in", "បានចូលប្រព័ន្ធ"],
  signed_out: ["Signed out", "បានចេញពីប្រព័ន្ធ"],
  sign_in_failed: ["Sign-in failed", "ចូលប្រព័ន្ធមិនបានសម្រេច"],
};

function line(cells: (string | null)[]) {
  return cells.map((cell) => {
    const text = cell ?? "";
    // Spreadsheets can ignore leading whitespace before a formula trigger.
    return csvField(/^(?:[\t\r\n]|\s*[=+@-])/.test(text) ? "'" + text : text);
  }).join(",");
}

export function activityCsv(rows: readonly ActivityRow[], locale: Locale) {
  const t = (en: string, km: string) => locale === "km" ? km : en;
  const header = line([
    t("Time (Phnom Penh)", "ពេលវេលា (ភ្នំពេញ)"),
    t("User", "អ្នកប្រើប្រាស់"),
    t("Role", "តួនាទី"),
    t("Section", "ផ្នែក"),
    t("Action", "សកម្មភាព"),
    t("Event code", "កូដព្រឹត្តិការណ៍"),
    t("Property ID", "លេខសម្គាល់អចលនទ្រព្យ"),
    t("Record type", "ប្រភេទកំណត់ត្រា"),
    t("Record ID", "លេខសម្គាល់កំណត់ត្រា"),
    t("Important", "សំខាន់"),
    t("Reason", "មូលហេតុ"),
  ]);
  const records = rows.map((row) => line([
    timestamp.format(new Date(row.createdAt)).replace(",", ""),
    !row.userId && row.userName === "System" ? t("System", "ប្រព័ន្ធ") : row.userName,
    row.userRole,
    row.section,
    t(...kinds[row.kind]),
    row.action,
    row.propertyId,
    row.recordType,
    row.recordId,
    row.isImportant ? t("Yes", "បាទ/ចាស") : t("No", "ទេ"),
    row.reason,
  ]));
  return "\uFEFF" + [header, ...records].join("\r\n");
}
