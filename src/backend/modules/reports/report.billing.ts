import { Prisma } from "@prisma/client";
import type {
  ReportChoice,
  ReportColumn,
  Text,
} from "@/shared/types/report.types";
import {
  countRows,
  sum,
  type ReportScope,
  type ReportSource,
} from "./report.query";

const { sql } = Prisma;
const text = (en: string, km: string): Text => ({ en, km });
const choice = (
  value: string,
  en: string,
  km: string,
  tone?: ReportChoice["tone"],
): ReportChoice => ({ value, label: text(en, km), ...(tone ? { tone } : {}) });

const propertyColumn: ReportColumn = {
  key: "property",
  kmKey: "propertyKm",
  label: text("Property", "អគារ"),
  type: "text",
};

const paymentStatusChoices: ReportChoice[] = [
  choice("unpaid", "Unpaid", "មិនទាន់បង់", "neutral"),
  choice("partial", "Partly paid", "បង់មួយផ្នែក", "warning"),
  choice("paid", "Paid", "បានបង់", "success"),
  choice("overdue", "Overdue", "ហួសកំណត់", "error"),
];

const exchangeJoin = (orgId: Prisma.Sql, asOf: Prisma.Sql) => sql`
  LEFT JOIN LATERAL (
    SELECT e.rate FROM exchange_rates e
    WHERE e.base = 'USD' AND e.quote = 'KHR'
      AND e.effective_date <= ${asOf}::date
      AND (e.organization_id = ${orgId} OR e.organization_id IS NULL)
    ORDER BY e.organization_id IS NULL, e.effective_date DESC LIMIT 1
  ) x ON true`;

// Convert a minor unit amount (US cents or whole riel) to US cents.
const minorToCents = (
  amount: Prisma.Sql,
  currency: Prisma.Sql,
  rate: Prisma.Sql,
) => sql`round(CASE WHEN ${currency} = 'USD' THEN ${amount}
  ELSE ${amount} * 100.0 / ${rate} END)::bigint`;

const noRate = {
  text: text(
    "{count} amounts in riel are left out of the USD totals, because no exchange rate is set.",
    "ទឹកប្រាក់ជារៀលចំនួន {count} មិនបានរាប់បញ្ចូលក្នុងសរុបដុល្លារទេ ព្រោះមិនទាន់កំណត់អត្រាប្តូរប្រាក់។",
  ),
};

export const monthlyBilling: ReportSource = {
  query: ({ propertyIds, ledgerIds, filters, today }: ReportScope) => {
    const { month, status } = filters;
    return sql`
      WITH billed AS (
        SELECT
          i.id AS "id",
          i.number AS "number",
          '/invoices/' || i.id AS "invoiceHref",
          p.name AS "property",
          p.name_km AS "propertyKm",
          r.unit AS "room",
          '/rooms/' || r.id AS "roomHref",
          t.name AS "tenant",
          t.name_km AS "tenantKm",
          CASE WHEN f.property_id = ANY(${ledgerIds}::text[])
            THEN '/tenants/' || t.id || '/ledger' END AS "tenantHref",
          i.issue_date AS "issueDate",
          i.due_date AS "dueDate",
          i.currency::text AS "currency",
          COALESCE(i.exchange_rate, x.rate) AS "rate",
          i.total_minor AS "totalMinor",
          COALESCE(pa.paid_minor, 0)::bigint AS "paidMinor",
          GREATEST(i.total_minor - COALESCE(pa.paid_minor, 0), 0)::bigint AS "balanceMinor",
          i.status::text AS "invoiceStatus"
        FROM invoices i
        JOIN contracts c ON c.id = i.contract_id
        JOIN rooms r ON r.id = c.room_id
        JOIN floors f ON f.id = r.floor_id
        JOIN properties p ON p.id = f.property_id
        LEFT JOIN room_assignments a ON a.contract_id = c.id
        LEFT JOIN tenants t ON t.id = a.tenant_id
        LEFT JOIN LATERAL (
          SELECT round(sum(
            al.amount * CASE WHEN i.currency = 'USD' THEN 100 ELSE 1 END
          ))::bigint AS paid_minor
          FROM payment_allocations al
          JOIN payments py ON py.id = al.payment_id
          WHERE al.invoice_id = i.id AND py.status = 'paid'
        ) pa ON true
        ${exchangeJoin(sql`p.organization_id`, sql`i.issue_date`)}
        WHERE f.property_id = ANY(${propertyIds}::text[])
          AND p.archived_at IS NULL
          AND i.status <> 'voided'
          ${month ? sql`AND to_char(COALESCE(i.period, i.issue_date), 'YYYY-MM') = ${month}` : Prisma.empty}
      ),
      rows AS (
        SELECT
          b."id",
          b."number",
          b."invoiceHref",
          b."property",
          b."propertyKm",
          b."room",
          b."roomHref",
          b."tenant",
          b."tenantKm",
          b."tenantHref",
          b."issueDate",
          b."dueDate",
          ${minorToCents(sql`b."totalMinor"`, sql`b."currency"`, sql`b."rate"`)} AS "billed",
          CASE WHEN b."currency" = 'KHR' THEN b."totalMinor" END AS "billedKhr",
          ${minorToCents(sql`b."paidMinor"`, sql`b."currency"`, sql`b."rate"`)} AS "paid",
          CASE WHEN b."currency" = 'KHR' AND b."paidMinor" > 0 THEN b."paidMinor" END AS "paidKhr",
          ${minorToCents(sql`b."balanceMinor"`, sql`b."currency"`, sql`b."rate"`)} AS "balance",
          CASE WHEN b."currency" = 'KHR' AND b."balanceMinor" > 0 THEN b."balanceMinor" END AS "balanceKhr",
          CASE WHEN b."currency" = 'KHR' AND b."rate" IS NULL THEN 1 ELSE 0 END AS "noRate",
          CASE
            WHEN b."invoiceStatus" = 'paid' OR b."balanceMinor" = 0 THEN 'paid'
            WHEN b."dueDate" < ${today}::date THEN 'overdue'
            WHEN b."paidMinor" > 0 THEN 'partial'
            ELSE 'unpaid'
          END AS "status"
        FROM billed b
      )
      SELECT * FROM rows
      WHERE true ${status ? sql`AND "status" = ${status}` : Prisma.empty}`;
  },
  sort: { column: "number", dir: "asc" },
  cardsIgnore: ["status"],
  columns: [
    {
      key: "number",
      label: text("Invoice", "វិក្កយបត្រ"),
      type: "text",
      hrefKey: "invoiceHref",
      strong: true,
    },
    { ...propertyColumn, allProperties: true },
    {
      key: "room",
      label: text("Room", "បន្ទប់"),
      type: "text",
      hrefKey: "roomHref",
    },
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      none: text("—", "—"),
    },
    { key: "dueDate", label: text("Due date", "ថ្ងៃផុតកំណត់"), type: "date" },
    {
      key: "status",
      label: text("Status", "ស្ថានភាព"),
      type: "text",
      choices: paymentStatusChoices,
      badge: true,
    },
    {
      key: "billed",
      label: text("Billed", "ទឹកប្រាក់ចេញវិក្កយបត្រ"),
      type: "money",
      khr: true,
    },
    {
      key: "paid",
      label: text("Paid", "បានបង់"),
      type: "money",
      khr: true,
    },
    {
      key: "balance",
      label: text("Balance", "នៅជំពាក់"),
      type: "money",
      khr: true,
      strong: true,
    },
  ],
  totals: {
    billed: {
      value: sql`coalesce(sum("billed"), 0)`,
      khr: sql`NULLIF(coalesce(sum("billedKhr"), 0), 0)`,
    },
    paid: {
      value: sql`coalesce(sum("paid"), 0)`,
      khr: sql`NULLIF(coalesce(sum("paidKhr"), 0), 0)`,
    },
    balance: {
      value: sql`coalesce(sum("balance"), 0)`,
      khr: sql`NULLIF(coalesce(sum("balanceKhr"), 0), 0)`,
    },
  },
  totalCount: text("{count} invoices", "{count} វិក្កយបត្រ"),
  cards: [
    {
      label: text("Invoices", "វិក្កយបត្រ"),
      type: "number",
      ...countRows,
    },
    {
      label: text("Total billed", "សរុបចេញវិក្កយបត្រ"),
      type: "money",
      value: sql`coalesce(sum("billed"), 0)`,
      khr: sql`NULLIF(coalesce(sum("billedKhr"), 0), 0)`,
    },
    {
      label: text("Total paid", "សរុបបានបង់"),
      type: "money",
      tone: "success",
      value: sql`coalesce(sum("paid"), 0)`,
      khr: sql`NULLIF(coalesce(sum("paidKhr"), 0), 0)`,
    },
    {
      label: text("Total unpaid", "សរុបនៅជំពាក់"),
      type: "money",
      tone: "warning",
      value: sql`coalesce(sum("balance"), 0)`,
      khr: sql`NULLIF(coalesce(sum("balanceKhr"), 0), 0)`,
    },
  ],
  warnings: [{ ...noRate, value: sql`count(*) FILTER (WHERE "noRate" = 1)` }],
};

export const rentalIncome: ReportSource = {
  query: ({ propertyIds, filters, today }: ReportScope) => {
    const fromMonth = filters.fromMonth || today.slice(0, 4) + "-01";
    const toMonth = filters.toMonth || today.slice(0, 7);
    return sql`
      WITH months AS (
        SELECT to_char(gs, 'YYYY-MM') AS month
        FROM generate_series(
          (${fromMonth} || '-01')::date,
          (${toMonth} || '-01')::date,
          interval '1 month'
        ) AS gs
      ),
      billed AS (
        SELECT
          to_char(COALESCE(i.period, i.issue_date), 'YYYY-MM') AS month,
          ${minorToCents(sql`i.total_minor`, sql`i.currency`, sql`COALESCE(i.exchange_rate, x.rate)`)} AS billed,
          CASE WHEN i.currency = 'KHR' THEN i.total_minor ELSE 0 END AS billed_khr,
          ${minorToCents(sql`COALESCE(pa.paid_minor, 0)`, sql`i.currency`, sql`COALESCE(i.exchange_rate, x.rate)`)} AS collected,
          CASE WHEN i.currency = 'KHR' THEN COALESCE(pa.paid_minor, 0) ELSE 0 END AS collected_khr,
          CASE WHEN i.currency = 'KHR' AND COALESCE(i.exchange_rate, x.rate) IS NULL THEN 1 ELSE 0 END AS no_rate
        FROM invoices i
        JOIN contracts c ON c.id = i.contract_id
        JOIN rooms r ON r.id = c.room_id
        JOIN floors f ON f.id = r.floor_id
        JOIN properties p ON p.id = f.property_id
        LEFT JOIN LATERAL (
          SELECT round(sum(
            al.amount * CASE WHEN i.currency = 'USD' THEN 100 ELSE 1 END
          ))::bigint AS paid_minor
          FROM payment_allocations al
          JOIN payments py ON py.id = al.payment_id
          WHERE al.invoice_id = i.id AND py.status = 'paid'
        ) pa ON true
        ${exchangeJoin(sql`p.organization_id`, sql`i.issue_date`)}
        WHERE f.property_id = ANY(${propertyIds}::text[])
          AND p.archived_at IS NULL
          AND i.status <> 'voided'
          AND to_char(COALESCE(i.period, i.issue_date), 'YYYY-MM')
            BETWEEN ${fromMonth} AND ${toMonth}
      ),
      agg AS (
        SELECT
          month,
          count(*)::bigint AS invoices,
          sum(billed)::bigint AS billed,
          sum(billed_khr)::bigint AS billed_khr,
          sum(collected)::bigint AS collected,
          sum(collected_khr)::bigint AS collected_khr,
          sum(no_rate)::bigint AS no_rate
        FROM billed
        GROUP BY month
      )
      SELECT
        m.month AS "id",
        m.month AS "month",
        COALESCE(a.invoices, 0)::bigint AS "invoices",
        COALESCE(a.billed, 0)::bigint AS "billed",
        NULLIF(COALESCE(a.billed_khr, 0), 0)::bigint AS "billedKhr",
        COALESCE(a.collected, 0)::bigint AS "collected",
        NULLIF(COALESCE(a.collected_khr, 0), 0)::bigint AS "collectedKhr",
        GREATEST(COALESCE(a.billed, 0) - COALESCE(a.collected, 0), 0)::bigint AS "outstanding",
        NULLIF(GREATEST(COALESCE(a.billed_khr, 0) - COALESCE(a.collected_khr, 0), 0), 0)::bigint AS "outstandingKhr",
        CASE WHEN COALESCE(a.billed, 0) > 0
          THEN round(100.0 * COALESCE(a.collected, 0) / a.billed)
          ELSE 0 END AS "rate",
        COALESCE(a.no_rate, 0)::bigint AS "noRate"
      FROM months m
      LEFT JOIN agg a ON a.month = m.month`;
  },
  sort: { column: "month", dir: "asc" },
  columns: [
    { key: "month", label: text("Month", "ខែ"), type: "text", strong: true },
    { key: "invoices", label: text("Invoices", "វិក្កយបត្រ"), type: "number" },
    {
      key: "billed",
      label: text("Billed", "បានចេញវិក្កយបត្រ"),
      type: "money",
      khr: true,
    },
    {
      key: "collected",
      label: text("Collected", "បានប្រមូល"),
      type: "money",
      khr: true,
      strong: true,
    },
    {
      key: "outstanding",
      label: text("Outstanding", "នៅជំពាក់"),
      type: "money",
      khr: true,
    },
    {
      key: "rate",
      label: text("Collection rate", "អត្រាប្រមូល"),
      type: "percent",
    },
  ],
  totals: {
    invoices: sum("invoices"),
    billed: {
      value: sql`coalesce(sum("billed"), 0)`,
      khr: sql`NULLIF(coalesce(sum("billedKhr"), 0), 0)`,
    },
    collected: {
      value: sql`coalesce(sum("collected"), 0)`,
      khr: sql`NULLIF(coalesce(sum("collectedKhr"), 0), 0)`,
    },
    outstanding: {
      value: sql`coalesce(sum("outstanding"), 0)`,
      khr: sql`NULLIF(coalesce(sum("outstandingKhr"), 0), 0)`,
    },
    rate: {
      value: sql`CASE WHEN coalesce(sum("billed"), 0) > 0
        THEN round(100.0 * coalesce(sum("collected"), 0) / sum("billed"))
        ELSE 0 END`,
    },
  },
  cards: [
    {
      label: text("Total billed", "សរុបចេញវិក្កយបត្រ"),
      type: "money",
      value: sql`coalesce(sum("billed"), 0)`,
      khr: sql`NULLIF(coalesce(sum("billedKhr"), 0), 0)`,
    },
    {
      label: text("Total collected", "សរុបបានប្រមូល"),
      type: "money",
      tone: "success",
      value: sql`coalesce(sum("collected"), 0)`,
      khr: sql`NULLIF(coalesce(sum("collectedKhr"), 0), 0)`,
    },
    {
      label: text("Outstanding", "នៅជំពាក់"),
      type: "money",
      tone: "warning",
      value: sql`coalesce(sum("outstanding"), 0)`,
      khr: sql`NULLIF(coalesce(sum("outstandingKhr"), 0), 0)`,
    },
    {
      label: text("Collection rate", "អត្រាប្រមូល"),
      type: "percent",
      tone: "occupied",
      value: sql`CASE WHEN coalesce(sum("billed"), 0) > 0
        THEN round(100.0 * coalesce(sum("collected"), 0) / sum("billed"))
        ELSE 0 END`,
    },
  ],
  chart: {
    kind: "bars",
    title: text("Monthly collections", "ការប្រមូលប្រចាំខែ"),
    type: "money",
    rows: sql`SELECT "month" AS label, "collected" AS value FROM report ORDER BY "month"`,
  },
  warnings: [{ ...noRate, value: sum("noRate").value }],
};

export const securityDeposits: ReportSource = {
  query: ({ propertyIds, ledgerIds, filters, today }: ReportScope) => {
    const { from, to } = filters;
    return sql`
      WITH tx AS (
        SELECT
          dt.deposit_id,
          sum(CASE
            WHEN dt.type = 'applied' THEN
              CASE WHEN dt.reversal_of_id IS NULL THEN dt.amount_minor ELSE -dt.amount_minor END
            ELSE 0 END)::bigint AS applied_minor,
          sum(CASE
            WHEN dt.type = 'refunded' THEN
              CASE WHEN dt.reversal_of_id IS NULL THEN dt.amount_minor ELSE -dt.amount_minor END
            ELSE 0 END)::bigint AS refunded_minor,
          sum(CASE
            WHEN dt.type = 'forfeited' THEN
              CASE WHEN dt.reversal_of_id IS NULL THEN dt.amount_minor ELSE -dt.amount_minor END
            ELSE 0 END)::bigint AS forfeited_minor
        FROM deposit_transactions dt
        GROUP BY dt.deposit_id
      ),
      rows AS (
        SELECT
          d.id AS "id",
          (d.received_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date AS "receivedDate",
          p.name AS "property",
          p.name_km AS "propertyKm",
          r.unit AS "room",
          '/rooms/' || r.id AS "roomHref",
          t.name AS "tenant",
          t.name_km AS "tenantKm",
          CASE WHEN f.property_id = ANY(${ledgerIds}::text[])
            THEN '/tenants/' || t.id || '/ledger' END AS "tenantHref",
          d.currency::text AS "currency",
          x.rate AS "rate",
          round(d.amount * CASE WHEN d.currency = 'USD' THEN 100 ELSE 1 END)::bigint AS "receivedMinor",
          COALESCE(tx.applied_minor, 0)::bigint AS "appliedMinor",
          COALESCE(tx.refunded_minor, 0)::bigint AS "refundedMinor",
          COALESCE(tx.forfeited_minor, 0)::bigint AS "forfeitedMinor"
        FROM deposits d
        JOIN contracts c ON c.id = d.contract_id
        JOIN rooms r ON r.id = c.room_id
        JOIN floors f ON f.id = r.floor_id
        JOIN properties p ON p.id = f.property_id
        LEFT JOIN room_assignments a ON a.contract_id = c.id
        LEFT JOIN tenants t ON t.id = a.tenant_id
        LEFT JOIN tx ON tx.deposit_id = d.id
        ${exchangeJoin(sql`p.organization_id`, sql`${today}`)}
        WHERE f.property_id = ANY(${propertyIds}::text[])
          AND p.archived_at IS NULL
          ${from ? sql`AND (d.received_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date >= ${from}::date` : Prisma.empty}
          ${to ? sql`AND (d.received_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date <= ${to}::date` : Prisma.empty}
      )
      SELECT
        r."id",
        r."receivedDate",
        r."property",
        r."propertyKm",
        r."room",
        r."roomHref",
        r."tenant",
        r."tenantKm",
        r."tenantHref",
        ${minorToCents(sql`r."receivedMinor"`, sql`r."currency"`, sql`r."rate"`)} AS "received",
        CASE WHEN r."currency" = 'KHR' THEN r."receivedMinor" END AS "receivedKhr",
        ${minorToCents(sql`r."appliedMinor"`, sql`r."currency"`, sql`r."rate"`)} AS "applied",
        CASE WHEN r."currency" = 'KHR' AND r."appliedMinor" > 0 THEN r."appliedMinor" END AS "appliedKhr",
        ${minorToCents(sql`r."refundedMinor"`, sql`r."currency"`, sql`r."rate"`)} AS "refunded",
        CASE WHEN r."currency" = 'KHR' AND r."refundedMinor" > 0 THEN r."refundedMinor" END AS "refundedKhr",
        ${minorToCents(sql`GREATEST(r."receivedMinor" - r."appliedMinor" - r."refundedMinor" - r."forfeitedMinor", 0)`, sql`r."currency"`, sql`r."rate"`)} AS "held",
        CASE WHEN r."currency" = 'KHR' AND GREATEST(r."receivedMinor" - r."appliedMinor" - r."refundedMinor" - r."forfeitedMinor", 0) > 0
          THEN GREATEST(r."receivedMinor" - r."appliedMinor" - r."refundedMinor" - r."forfeitedMinor", 0) END AS "heldKhr",
        CASE WHEN r."currency" = 'KHR' AND r."rate" IS NULL THEN 1 ELSE 0 END AS "noRate"
      FROM rows r`;
  },
  sort: { column: "receivedDate", dir: "desc" },
  columns: [
    {
      key: "receivedDate",
      label: text("Received date", "ថ្ងៃទទួល"),
      type: "date",
    },
    { ...propertyColumn, allProperties: true },
    {
      key: "room",
      label: text("Room", "បន្ទប់"),
      type: "text",
      hrefKey: "roomHref",
    },
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      strong: true,
      none: text("—", "—"),
    },
    {
      key: "received",
      label: text("Received", "បានទទួល"),
      type: "money",
      khr: true,
    },
    {
      key: "applied",
      label: text("Applied", "បានកាត់ទូទាត់"),
      type: "money",
      khr: true,
    },
    {
      key: "refunded",
      label: text("Refunded", "បានសងវិញ"),
      type: "money",
      khr: true,
    },
    {
      key: "held",
      label: text("Held", "នៅរក្សាទុក"),
      type: "money",
      khr: true,
      strong: true,
    },
  ],
  totals: {
    received: {
      value: sql`coalesce(sum("received"), 0)`,
      khr: sql`NULLIF(coalesce(sum("receivedKhr"), 0), 0)`,
    },
    applied: {
      value: sql`coalesce(sum("applied"), 0)`,
      khr: sql`NULLIF(coalesce(sum("appliedKhr"), 0), 0)`,
    },
    refunded: {
      value: sql`coalesce(sum("refunded"), 0)`,
      khr: sql`NULLIF(coalesce(sum("refundedKhr"), 0), 0)`,
    },
    held: {
      value: sql`coalesce(sum("held"), 0)`,
      khr: sql`NULLIF(coalesce(sum("heldKhr"), 0), 0)`,
    },
  },
  totalCount: text("{count} deposits", "{count} ប្រាក់កក់"),
  cards: [
    {
      label: text("Deposits held", "ប្រាក់កក់នៅរក្សាទុក"),
      type: "money",
      tone: "occupied",
      value: sql`coalesce(sum("held"), 0)`,
      khr: sql`NULLIF(coalesce(sum("heldKhr"), 0), 0)`,
    },
    {
      label: text("Total received", "សរុបបានទទួល"),
      type: "money",
      value: sql`coalesce(sum("received"), 0)`,
      khr: sql`NULLIF(coalesce(sum("receivedKhr"), 0), 0)`,
    },
    {
      label: text("Total applied", "សរុបបានកាត់ទូទាត់"),
      type: "money",
      tone: "info",
      value: sql`coalesce(sum("applied"), 0)`,
      khr: sql`NULLIF(coalesce(sum("appliedKhr"), 0), 0)`,
    },
    {
      label: text("Total refunded", "សរុបបានសងវិញ"),
      type: "money",
      tone: "success",
      value: sql`coalesce(sum("refunded"), 0)`,
      khr: sql`NULLIF(coalesce(sum("refundedKhr"), 0), 0)`,
    },
  ],
  warnings: [{ ...noRate, value: sql`count(*) FILTER (WHERE "noRate" = 1)` }],
};
