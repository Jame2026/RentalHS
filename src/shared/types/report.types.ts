import type { PropertyRole } from "../constants/permissions.ts";

export type Text = { en: string; km: string };
export type ReportGroup = "tenants" | "rooms" | "billing" | "collections";
// Blue is "occupied", as in the badges.
export type ReportTone =
  "success" | "warning" | "error" | "info" | "occupied" | "neutral";

export type ReportChoice = { value: string; label: Text; tone?: ReportTone };
export type ReportFilter =
  | { kind: "property" | "tenant" | "month" | "months" }
  // With "year", empty dates mean 1 January to today.
  | { kind: "dates"; start?: "year" }
  | {
      kind: "status" | "action" | "groupBy" | "overdue";
      choices: ReportChoice[];
    };

export type ReportEntry = {
  key: string;
  group: ReportGroup;
  title: Text;
  description: Text;
  // Without the locale, such as /reports/vacant-rooms.
  route: string;
  filters: ReportFilter[];
  roles: readonly PropertyRole[];
  // Below the title, with {date} for today.
  subtitle?: Text;
  // Below the table: how the figures are worked out.
  note?: Text;
  // Instead of an empty table.
  empty?: Text;
  // False shows "Coming soon" and keeps the report closed.
  ready: boolean;
};
export type ReportCard = Pick<
  ReportEntry,
  "key" | "group" | "title" | "description" | "route" | "ready"
>;

// "detail" is a sentence made from the row; see reportDetail.
export type ReportColumnType =
  "text" | "date" | "number" | "percent" | "money" | "detail";
export type ReportColumn = {
  key: string;
  label: Text;
  type: ReportColumnType;
  // The field holding the Khmer form of a name.
  kmKey?: string;
  // Readable names for stored codes, such as a status.
  choices?: ReportChoice[];
  // Shows the choice as a colored badge.
  badge?: true;
  // Fields with a page to open, a number of days to show below the value, and
  // an earlier value to show before it, as in "104 → 101".
  hrefKey?: string;
  daysKey?: string;
  fromKey?: string;
  // Shown when the field is empty.
  none?: Text;
  strong?: true;
  // The amount is also shown in riel.
  khr?: true;
  // Has no order of its own.
  fixed?: true;
  // Left out while one property is chosen.
  allProperties?: true;
};

// Values travel as text, so no amount passes through a float. Money is in US
// cents under the column key, with whole riel under the key plus "Khr".
export type ReportRow = Record<string, string | null>;
export type ReportCardValue = {
  label: Text;
  type: ReportColumnType;
  value: string | null;
  khr: string | null;
  // After the value, such as "/ month".
  suffix?: Text;
  tone?: ReportTone;
};
export type ReportOption = { id: string; name: string; nameKm: string | null };

export type ReportChart = { title: Text } & (
  | {
      kind: "bars";
      type: ReportColumnType;
      points: { label: string; value: string }[];
    }
  // One bar per row, split into its series, with a percentage at the end.
  | {
      kind: "stacked";
      series: { key: string; label: Text; color: string }[];
      rows: ReportRow[];
    }
);

export type ReportView = {
  report: Omit<ReportEntry, "roles">;
  // The ready reports of the same group that the user may open.
  siblings: Pick<ReportEntry, "key" | "title" | "route">[];
  canAddProperty: boolean;
  today: string;
  // The filters in use, by URL parameter.
  filters: Record<string, string>;
  options: { properties: ReportOption[]; tenants: ReportOption[] };
  columns: ReportColumn[];
  rows: ReportRow[];
  // Over every filtered row, not only this page.
  totals: ReportRow;
  // The number of rows in words, beside the totals.
  totalCount: Text | null;
  cards: ReportCardValue[];
  chart: ReportChart | null;
  // What the figures leave out, when they leave something out.
  notes: Text[];
  sort: string;
  dir: "asc" | "desc";
  page: number;
  limit: number;
  total: number;
};
