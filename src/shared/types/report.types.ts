import type { PropertyRole } from "../constants/permissions.ts";

export type Text = { en: string; km: string };
export type ReportGroup =
  "tenants" | "rooms" | "billing" | "collections" | "development";

export type ReportChoice = { value: string; label: Text };
export type ReportFilter =
  | { kind: "property" | "tenant" | "dates" | "month" | "months" }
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
  // False shows "Coming soon" and keeps the report closed.
  ready: boolean;
};
export type ReportCard = Omit<ReportEntry, "roles" | "filters">;

export type ReportColumnType = "text" | "date" | "number" | "percent" | "money";
export type ReportColumn = {
  key: string;
  label: Text;
  type: ReportColumnType;
  // The field holding the Khmer form of a name.
  kmKey?: string;
  // Readable names for stored codes, such as a status.
  choices?: ReportChoice[];
};

// Values travel as text, so no amount passes through a float. Money is in US
// cents under the column key, with whole riel under the key plus "Khr".
export type ReportRow = Record<string, string | null>;
export type ReportCardValue = {
  label: Text;
  type: ReportColumnType;
  value: string | null;
  khr: string | null;
};
export type ReportOption = { id: string; name: string; nameKm: string | null };

export type ReportView = {
  report: Omit<ReportEntry, "roles">;
  today: string;
  // The filters in use, by URL parameter.
  filters: Record<string, string>;
  options: { properties: ReportOption[]; tenants: ReportOption[] };
  columns: ReportColumn[];
  rows: ReportRow[];
  // Over every filtered row, not only this page.
  totals: ReportRow;
  cards: ReportCardValue[];
  chart: {
    title: Text;
    type: ReportColumnType;
    points: { label: string; value: string }[];
  } | null;
  sort: string;
  dir: "asc" | "desc";
  page: number;
  limit: number;
  total: number;
};
