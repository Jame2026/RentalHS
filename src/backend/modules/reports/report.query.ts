import { Prisma, type PrismaClient } from "@prisma/client";
import { reportPageSize } from "@/shared/schemas/report.schema";
import type {
  ReportColumn,
  ReportColumnType,
  ReportChart,
  ReportRow,
  ReportTone,
  ReportView,
  Text,
} from "@/shared/types/report.types";
import { AppError } from "../../errors/app-error";

export type ReportScope = {
  propertyIds: string[];
  // Those where the user may open a tenant's ledger.
  ledgerIds: string[];
  filters: Record<string, string>;
  today: string;
};
export type Aggregate = { value: Prisma.Sql; khr?: Prisma.Sql };

export type ReportSource = {
  columns: ReportColumn[];
  query: (scope: ReportScope) => Prisma.Sql;
  sort: { column: string; dir: "asc" | "desc" };
  // A time field that puts the newest first within equal values.
  newestFirst?: string;
  totals: Record<string, Aggregate>;
  // The number of rows in words, with {count}.
  totalCount?: Text;
  cards: ({
    label: Text;
    type: ReportColumnType;
    suffix?: Text;
    tone?: ReportTone;
  } & Aggregate)[];
  // Filters the cards do not follow.
  cardsIgnore?: string[];
  // Shown below the table, with {count}, when the count is above zero.
  warnings?: { value: Prisma.Sql; text: Text }[];
  chart?: { title: Text } & (
    | { kind: "bars"; type: ReportColumnType; rows: Prisma.Sql }
    | {
        kind: "stacked";
        series: Extract<ReportChart, { kind: "stacked" }>["series"];
        rows: Prisma.Sql;
      }
  );
};

function name(key: string) {
  if (!/^[a-z][a-zA-Z]*$/.test(key)) throw new Error("Bad column " + key);
  return Prisma.raw(`"${key}"`);
}
export const countRows: Aggregate = { value: Prisma.sql`count(*)` };
export const sum = (key: string): Aggregate => ({
  value: Prisma.sql`coalesce(sum(${name(key)}), 0)`,
});
export const sumMoney = (key: string): Aggregate => ({
  ...sum(key),
  khr: sum(key + "Khr").value,
});

const toText = (value: unknown) => {
  if (value === null || value === undefined) return null;
  return value instanceof Date
    ? value.toISOString().slice(0, 10)
    : String(value);
};
const toRow = (row: Record<string, unknown>): ReportRow =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, toText(value)]),
  );

const counted = ({ en, km }: Text, count: string): Text => ({
  en: en.replace("{count}", count),
  km: km.replace("{count}", count),
});

function toChart(
  chart: ReportSource["chart"],
  rows: ReportRow[],
): ReportChart | null {
  if (!chart) return null;
  const { title } = chart;
  if (chart.kind === "stacked")
    return { kind: "stacked", title, series: chart.series, rows };
  const points = rows.map(({ label, value }) => ({
    label: label ?? "",
    value: value ?? "0",
  }));
  return { kind: "bars", title, type: chart.type, points };
}

export type ReportOrder = { sort?: string; dir?: string; page?: string };

export async function runReport(
  db: PrismaClient,
  source: ReportSource,
  scope: ReportScope,
  order: ReportOrder,
  all = false,
): Promise<
  Pick<
    ReportView,
    | "columns"
    | "rows"
    | "totals"
    | "totalCount"
    | "cards"
    | "chart"
    | "notes"
    | "sort"
    | "dir"
    | "page"
    | "limit"
    | "total"
  >
> {
  const { totals, cards, chart, newestFirst, warnings = [] } = source;
  const columns = source.columns.filter(
    (column) => !column.allProperties || !scope.filters.propertyId,
  );
  const sort = order.sort || source.sort.column;
  const dir = order.dir || (order.sort ? "asc" : source.sort.dir);
  const page = Number(order.page || 1);
  if (
    !columns.some((column) => column.key === sort && !column.fixed) ||
    (dir !== "asc" && dir !== "desc") ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 100_000
  )
    throw new AppError("INVALID_INPUT");

  const report = Prisma.sql`WITH report AS (${source.query(scope)})`;
  const forCards = source.cardsIgnore
    ? Prisma.sql`WITH report AS (${source.query({
        ...scope,
        filters: Object.fromEntries(
          Object.entries(scope.filters).filter(
            ([key]) => !source.cardsIgnore?.includes(key),
          ),
        ),
      })})`
    : report;
  const newest = newestFirst
    ? Prisma.sql`${name(newestFirst)} DESC,`
    : Prisma.empty;
  const direction = Prisma.raw(dir === "asc" ? "ASC" : "DESC");
  const limit = all
    ? Prisma.empty
    : Prisma.sql`LIMIT ${reportPageSize} OFFSET ${(page - 1) * reportPageSize}`;
  const aggregates = (values: ({ key: string } & Aggregate)[]) =>
    Prisma.join([
      Prisma.sql`count(*) AS "rowCount"`,
      ...values.flatMap(({ key, value, khr }) => [
        Prisma.sql`${value} AS ${Prisma.raw(`"${key}"`)}`,
        ...(khr ? [Prisma.sql`${khr} AS ${Prisma.raw(`"${key}Khr"`)}`] : []),
      ]),
    ]);
  const totalValues = [
    ...Object.entries(totals).map(([key, total]) => ({ key, ...total })),
    ...warnings.map(({ value }, index) => ({ key: "warning" + index, value })),
  ];
  const cardValues = cards.map(({ value, khr }, index) => ({
    key: "card" + index,
    value,
    khr,
  }));
  type Rows = Record<string, unknown>[];
  const [rows, [figures], [cardFigures], chartRows] = await db.$transaction(
    [
      db.$queryRaw<Rows>`${report} SELECT * FROM report
        ORDER BY ${name(sort)} ${direction} NULLS LAST, ${newest} "id" ${limit}`,
      db.$queryRaw<Rows>`${report} SELECT ${aggregates(totalValues)} FROM report`,
      db.$queryRaw<Rows>`${forCards} SELECT ${aggregates(cardValues)} FROM report`,
      chart
        ? db.$queryRaw<Rows>`${report} ${chart.rows}`
        : db.$queryRaw<Rows>`SELECT 1 WHERE false`,
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const { rowCount, ...values } = toRow(figures);
  const shown = toRow(cardFigures);
  // A page after the last one.
  if (page > 1 && !all && !rows.length) throw new AppError("INVALID_INPUT");
  return {
    columns,
    rows: rows.map(toRow),
    totals: Object.fromEntries(
      Object.entries(values).filter(([key]) => !/^warning\d/.test(key)),
    ),
    totalCount: source.totalCount
      ? counted(source.totalCount, rowCount ?? "0")
      : null,
    cards: cards.map(({ label, type, suffix, tone }, index) => ({
      label,
      type,
      suffix,
      tone,
      value: shown["card" + index],
      khr: shown[`card${index}Khr`] ?? null,
    })),
    notes: warnings.flatMap((warning, index) => {
      const count = values["warning" + index] ?? "0";
      return count === "0" ? [] : [counted(warning.text, count)];
    }),
    chart: toChart(chart, chartRows.map(toRow)),
    sort,
    dir,
    page,
    limit: reportPageSize,
    total: Number(rowCount),
  };
}
