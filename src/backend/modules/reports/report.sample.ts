import { Prisma } from "@prisma/client";
import { paymentChoices } from "@/shared/constants/reports";
import {
  countRows,
  sum,
  sumMoney,
  type ReportScope,
  type ReportSource,
} from "./report.query";

const properties = [
  { id: "sample-a", name: "Sample Residence", nameKm: "អគារគំរូ" },
  { id: "sample-b", name: "Riverside Sample", nameKm: "អគារគំរូមាត់ទន្លេ" },
];
const tenants = [
  { id: "sample-1", name: "Kim Sophea", nameKm: "គឹម សុភា" },
  { id: "sample-2", name: "Chea Vannak", nameKm: "ជា វណ្ណៈ" },
  { id: "sample-3", name: "Sok Dara", nameKm: "សុខ ដារ៉ា" },
  { id: "sample-4", name: "Ly Bopha", nameKm: "លី បុប្ផា" },
  { id: "sample-5", name: "Nuon Ratha", nameKm: "នួន រដ្ឋា" },
];

const list = (values: string[]) => Prisma.sql`ARRAY[${Prisma.join(values)}]`;
const pick = (rows: typeof tenants, key: "id" | "name" | "nameKm") =>
  list(rows.map((row) => row[key]));

const rows = Prisma.sql`
  SELECT n AS "id",
    DATE '2026-01-04' + n * 5 AS "date",
    'SAMPLE-' || lpad(n::text, 4, '0') AS "reference",
    (${pick(tenants, "id")})[n % 5 + 1] AS "tenantId",
    (${pick(tenants, "name")})[n % 5 + 1] AS "tenant",
    (${pick(tenants, "nameKm")})[n % 5 + 1] AS "tenantKm",
    (${pick(properties, "id")})[n % 2 + 1] AS "propertyId",
    (${pick(properties, "name")})[n % 2 + 1] AS "property",
    (${pick(properties, "nameKm")})[n % 2 + 1] AS "propertyKm",
    (${list(paymentChoices.map(({ value }) => value))})[n % 4 + 1] AS "status",
    8000 + n * 125 AS "amount",
    CASE WHEN DATE '2026-01-04' + n * 5 < DATE '2026-06-01'
      THEN 4000 ELSE 4100 END AS "rate"
  FROM generate_series(1, 60) AS n`;

function query({ propertyIds, filters }: ReportScope) {
  const { tenantId, from, to, status } = filters;
  const where = [
    Prisma.sql`"propertyId" IN (${Prisma.join(propertyIds)})`,
    ...(tenantId ? [Prisma.sql`"tenantId" = ${tenantId}`] : []),
    ...(from ? [Prisma.sql`"date" >= ${from}::date`] : []),
    ...(to ? [Prisma.sql`"date" <= ${to}::date`] : []),
    ...(status ? [Prisma.sql`"status" = ${status}`] : []),
  ];
  return Prisma.sql`
    SELECT *, round("amount" * "rate" / 100.0)::bigint AS "amountKhr"
    FROM (${rows}) AS sample WHERE ${Prisma.join(where, " AND ")}`;
}

export const sampleReport: ReportSource = {
  options: { properties, tenants },
  query,
  sort: { column: "date", dir: "asc" },
  columns: [
    { key: "date", label: { en: "Date", km: "កាលបរិច្ឆេទ" }, type: "date" },
    {
      key: "reference",
      label: { en: "Reference", km: "លេខយោង" },
      type: "text",
    },
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: { en: "Tenant", km: "អ្នកជួល" },
      type: "text",
    },
    {
      key: "property",
      kmKey: "propertyKm",
      label: { en: "Property", km: "អគារ" },
      type: "text",
    },
    {
      key: "status",
      label: { en: "Status", km: "ស្ថានភាព" },
      type: "text",
      choices: paymentChoices,
    },
    { key: "rate", label: { en: "Rate", km: "អត្រាប្តូរប្រាក់" }, type: "number" },
    { key: "amount", label: { en: "Amount", km: "ចំនួន" }, type: "money" },
  ],
  totals: { amount: sumMoney("amount") },
  cards: [
    {
      label: { en: "Payments", km: "ការបង់ប្រាក់" },
      type: "number",
      ...countRows,
    },
    {
      label: { en: "Total amount", km: "ទឹកប្រាក់សរុប" },
      type: "money",
      ...sumMoney("amount"),
    },
    {
      label: { en: "Average", km: "មធ្យម" },
      type: "money",
      value: Prisma.sql`coalesce(round(avg("amount")), 0)`,
      khr: Prisma.sql`coalesce(round(avg("amountKhr")), 0)`,
    },
    {
      label: { en: "Tenants", km: "អ្នកជួល" },
      type: "number",
      value: Prisma.sql`count(DISTINCT "tenantId")`,
    },
  ],
  chart: {
    title: { en: "Amount per month", km: "ទឹកប្រាក់តាមខែ" },
    type: "money",
    points: Prisma.sql`SELECT to_char("date", 'YYYY-MM') AS "label",
      ${sum("amount").value} AS "value" FROM report GROUP BY 1 ORDER BY 1`,
  },
};
