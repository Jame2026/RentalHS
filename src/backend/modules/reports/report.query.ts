import { Prisma, type PrismaClient } from "@prisma/client";
import { reportPageSize } from "@/shared/schemas/report.schema";
import type {
  ReportColumn,
  ReportColumnType,
  ReportOption,
  ReportRow,
  ReportView,
  Text,
} from "@/shared/types/report.types";
import { AppError } from "../../errors/app-error";

export type ReportScope = {
  propertyIds: string[];
  filters: Record<string, string>;
  today: string;
};
export type Aggregate = { value: Prisma.Sql; khr?: Prisma.Sql };

export type ReportSource = {
  columns: ReportColumn[];
  query: (scope: ReportScope) => Prisma.Sql;
  sort: { column: string; dir: "asc" | "desc" };
  totals: Record<string, Aggregate>;
  cards: ({ label: Text; type: ReportColumnType } & Aggregate)[];
  chart?: { title: Text; type: ReportColumnType; points: Prisma.Sql };
  options?: { properties: ReportOption[]; tenants: ReportOption[] };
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
    | "cards"
    | "chart"
    | "sort"
    | "dir"
    | "page"
    | "limit"
    | "total"
  >
> {
  const { columns, totals, cards, chart } = source;
  const sort = order.sort || source.sort.column;
  const dir = order.dir || (order.sort ? "asc" : source.sort.dir);
  const page = Number(order.page || 1);
  if (
    !columns.some((column) => column.key === sort) ||
    (dir !== "asc" && dir !== "desc") ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 100_000
  )
    throw new AppError("INVALID_INPUT");

  const report = Prisma.sql`WITH report AS (${source.query(scope)})`;
  const direction = Prisma.raw(dir === "asc" ? "ASC" : "DESC");
  const limit = all
    ? Prisma.empty
    : Prisma.sql`LIMIT ${reportPageSize} OFFSET ${(page - 1) * reportPageSize}`;
  const aggregates = [
    Prisma.sql`count(*) AS "rowCount"`,
    ...[
      ...Object.entries(totals).map(([key, total]) => ({ key, ...total })),
      ...cards.map((card, index) => ({ key: "card" + index, ...card })),
    ].flatMap(({ key, value, khr }) => [
      Prisma.sql`${value} AS ${Prisma.raw(`"${key}"`)}`,
      ...(khr ? [Prisma.sql`${khr} AS ${Prisma.raw(`"${key}Khr"`)}`] : []),
    ]),
  ];
  type Rows = Record<string, unknown>[];
  const [rows, [figures], points] = await db.$transaction(
    [
      db.$queryRaw<Rows>`${report} SELECT * FROM report
        ORDER BY ${name(sort)} ${direction} NULLS LAST, "id" ${limit}`,
      db.$queryRaw<Rows>`${report} SELECT ${Prisma.join(aggregates)} FROM report`,
      chart
        ? db.$queryRaw<Rows>`${report} ${chart.points}`
        : db.$queryRaw<Rows>`SELECT 1 WHERE false`,
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const { rowCount, ...values } = toRow(figures);
  return {
    columns,
    rows: rows.map(toRow),
    totals: Object.fromEntries(
      Object.entries(values).filter(([key]) => !/^card\d/.test(key)),
    ),
    cards: cards.map(({ label, type }, index) => ({
      label,
      type,
      value: values["card" + index],
      khr: values[`card${index}Khr`] ?? null,
    })),
    chart: chart
      ? {
          title: chart.title,
          type: chart.type,
          points: points.map(toRow).map(({ label, value }) => ({
            label: label ?? "",
            value: value ?? "0",
          })),
        }
      : null,
    sort,
    dir,
    page,
    limit: reportPageSize,
    total: Number(rowCount),
  };
}
