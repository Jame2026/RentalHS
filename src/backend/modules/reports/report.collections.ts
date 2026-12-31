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

const methodChoices: ReportChoice[] = [
  choice("cash", "Cash", "សាច់ប្រាក់", "success"),
  choice("aba", "ABA", "ABA", "info"),
  choice("acleda", "ACLEDA", "ACLEDA", "info"),
  choice("wing", "Wing", "Wing", "info"),
  choice("bakong", "Bakong", "បាគង", "info"),
  choice("bank_transfer", "Bank transfer", "ផ្ទេរតាមធនាគារ", "info"),
  choice("other", "Other", "ផ្សេងៗ", "neutral"),
];

const exchangeJoin = (orgId: Prisma.Sql, asOf: Prisma.Sql) => sql`
  LEFT JOIN LATERAL (
    SELECT e.rate FROM exchange_rates e
    WHERE e.base = 'USD' AND e.quote = 'KHR'
      AND e.effective_date <= ${asOf}::date
      AND (e.organization_id = ${orgId} OR e.organization_id IS NULL)
    ORDER BY e.organization_id IS NULL, e.effective_date DESC LIMIT 1
  ) x ON true`;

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

export const collectionsReport: ReportSource = {
  query: ({ propertyIds, ledgerIds, filters }: ReportScope) => {
    const { from, to, groupBy } = filters;
    const format =
      groupBy === "year"
        ? "YYYY"
        : groupBy === "month"
          ? "YYYY-MM"
          : "YYYY-MM-DD";
    const base = sql`
      SELECT
        py.id AS id,
        (COALESCE(py.paid_at, py.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date AS paid_date,
        COALESCE(py.number, py.reference, '—') AS reference,
        py.method::text AS method,
        COALESCE(cp.id, tp.id) AS property_id,
        COALESCE(cp.name, tp.name) AS property,
        COALESCE(cp.name_km, tp.name_km) AS property_km,
        t.id AS tenant_id,
        t.name AS tenant,
        t.name_km AS tenant_km,
        py.currency::text AS currency,
        round(py.amount * CASE WHEN py.currency = 'USD' THEN 100 ELSE 1 END)::bigint AS minor_amount,
        COALESCE(py.exchange_rate, x.rate) AS rate
      FROM payments py
      JOIN tenants t ON t.id = py.tenant_id
      LEFT JOIN contracts c ON c.id = py.contract_id
      LEFT JOIN rooms r ON r.id = c.room_id
      LEFT JOIN floors f ON f.id = r.floor_id
      LEFT JOIN properties cp ON cp.id = f.property_id
      LEFT JOIN properties tp ON tp.id = t.property_id
      ${exchangeJoin(sql`COALESCE(cp.organization_id, tp.organization_id)`, sql`(COALESCE(py.paid_at, py.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date`)}
      WHERE py.status = 'paid'
        AND COALESCE(cp.id, tp.id) = ANY(${propertyIds}::text[])
        AND COALESCE(cp.archived_at, tp.archived_at) IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM payment_allocations al
          WHERE al.payment_id = py.id AND al.use_type = 'security_deposit'
        )
        ${from ? sql`AND (COALESCE(py.paid_at, py.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date >= ${from}::date` : Prisma.empty}
        ${to ? sql`AND (COALESCE(py.paid_at, py.created_at) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date <= ${to}::date` : Prisma.empty}`;

    if (groupBy) {
      return sql`
        WITH paid AS (${base})
        SELECT
          to_char(p.paid_date, ${format}) AS "id",
          to_char(p.paid_date, ${format}) AS "period",
          NULL::text AS "reference",
          NULL::text AS "property",
          NULL::text AS "propertyKm",
          NULL::text AS "tenant",
          NULL::text AS "tenantKm",
          NULL::text AS "tenantHref",
          NULL::text AS "method",
          count(*)::bigint AS "count",
          COALESCE(sum(${minorToCents(sql`p.minor_amount`, sql`p.currency`, sql`p.rate`)}), 0)::bigint AS "amount",
          NULLIF(COALESCE(sum(CASE WHEN p.currency = 'KHR' THEN p.minor_amount ELSE 0 END), 0), 0)::bigint AS "amountKhr",
          COALESCE(sum(CASE WHEN p.method = 'cash' THEN ${minorToCents(sql`p.minor_amount`, sql`p.currency`, sql`p.rate`)} ELSE 0 END), 0)::bigint AS "cash",
          COALESCE(sum(CASE WHEN p.method <> 'cash' THEN ${minorToCents(sql`p.minor_amount`, sql`p.currency`, sql`p.rate`)} ELSE 0 END), 0)::bigint AS "other",
          count(*) FILTER (WHERE p.currency = 'KHR' AND p.rate IS NULL)::bigint AS "noRate"
        FROM paid p
        GROUP BY 1`;
    }

    return sql`
      WITH paid AS (${base})
      SELECT
        p.id AS "id",
        to_char(p.paid_date, 'YYYY-MM-DD') AS "period",
        p.reference AS "reference",
        p.property AS "property",
        p.property_km AS "propertyKm",
        p.tenant AS "tenant",
        p.tenant_km AS "tenantKm",
        CASE WHEN p.property_id = ANY(${ledgerIds}::text[])
          THEN '/tenants/' || p.tenant_id || '/ledger' END AS "tenantHref",
        p.method AS "method",
        1::bigint AS "count",
        ${minorToCents(sql`p.minor_amount`, sql`p.currency`, sql`p.rate`)} AS "amount",
        CASE WHEN p.currency = 'KHR' THEN p.minor_amount END AS "amountKhr",
        CASE WHEN p.method = 'cash'
          THEN ${minorToCents(sql`p.minor_amount`, sql`p.currency`, sql`p.rate`)} ELSE 0 END AS "cash",
        CASE WHEN p.method <> 'cash'
          THEN ${minorToCents(sql`p.minor_amount`, sql`p.currency`, sql`p.rate`)} ELSE 0 END AS "other",
        CASE WHEN p.currency = 'KHR' AND p.rate IS NULL THEN 1 ELSE 0 END::bigint AS "noRate"
      FROM paid p`;
  },
  sort: { column: "period", dir: "desc" },
  columns: [
    {
      key: "period",
      label: text("Date / period", "កាលបរិច្ឆេទ / រយៈពេល"),
      type: "text",
      strong: true,
    },
    {
      key: "reference",
      label: text("Payment / ref", "លេខបង់ប្រាក់ / យោង"),
      type: "text",
      none: text("—", "—"),
    },
    { ...propertyColumn, allProperties: true, none: text("—", "—") },
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      none: text("—", "—"),
    },
    {
      key: "method",
      label: text("Method", "វិធីបង់"),
      type: "text",
      choices: methodChoices,
      badge: true,
      none: text("—", "—"),
    },
    {
      key: "count",
      label: text("Payments", "ចំនួន"),
      type: "number",
    },
    {
      key: "amount",
      label: text("Amount", "ទឹកប្រាក់"),
      type: "money",
      khr: true,
      strong: true,
    },
  ],
  totals: {
    count: sum("count"),
    amount: {
      value: sql`coalesce(sum("amount"), 0)`,
      khr: sql`NULLIF(coalesce(sum("amountKhr"), 0), 0)`,
    },
  },
  cards: [
    {
      label: text("Total collected", "សរុបប្រមូលបាន"),
      type: "money",
      tone: "success",
      value: sql`coalesce(sum("amount"), 0)`,
      khr: sql`NULLIF(coalesce(sum("amountKhr"), 0), 0)`,
    },
    {
      label: text("Payments", "ចំនួនបង់ប្រាក់"),
      type: "number",
      ...sum("count"),
    },
    {
      label: text("Cash", "សាច់ប្រាក់"),
      type: "money",
      value: sql`coalesce(sum("cash"), 0)`,
    },
    {
      label: text("Transfer / other", "ផ្ទេរ / ផ្សេងៗ"),
      type: "money",
      tone: "info",
      value: sql`coalesce(sum("other"), 0)`,
    },
  ],
  chart: {
    kind: "bars",
    title: text("Collections", "ការប្រមូលប្រាក់"),
    type: "money",
    rows: sql`SELECT "period" AS label, COALESCE(sum("amount"), 0)::bigint AS value
      FROM report GROUP BY "period" ORDER BY "period" LIMIT 24`,
  },
  warnings: [{ ...noRate, value: sum("noRate").value }],
};

export const outstandingBalances: ReportSource = {
  query: ({ propertyIds, ledgerIds, filters }: ReportScope) => {
    const { tenantId } = filters;
    return sql`
      WITH unpaid AS (
        SELECT
          i.id AS invoice_id,
          t.id AS tenant_id,
          t.name AS tenant,
          t.name_km AS tenant_km,
          t.phone AS phone,
          p.id AS property_id,
          p.name AS property,
          p.name_km AS property_km,
          i.due_date AS due_date,
          i.currency::text AS currency,
          COALESCE(i.exchange_rate, x.rate) AS rate,
          i.total_minor AS total_minor,
          COALESCE(pa.paid_minor, 0)::bigint AS paid_minor,
          GREATEST(i.total_minor - COALESCE(pa.paid_minor, 0), 0)::bigint AS balance_minor
        FROM invoices i
        JOIN contracts c ON c.id = i.contract_id
        JOIN rooms r ON r.id = c.room_id
        JOIN floors f ON f.id = r.floor_id
        JOIN properties p ON p.id = f.property_id
        JOIN room_assignments a ON a.contract_id = c.id
        JOIN tenants t ON t.id = a.tenant_id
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
          AND i.total_minor > COALESCE(pa.paid_minor, 0)
          ${tenantId ? sql`AND t.id = ${tenantId}` : Prisma.empty}
      )
      SELECT
        u.tenant_id || ':' || u.property_id AS "id",
        u.tenant AS "tenant",
        u.tenant_km AS "tenantKm",
        CASE WHEN u.property_id = ANY(${ledgerIds}::text[])
          THEN '/tenants/' || u.tenant_id || '/ledger' END AS "tenantHref",
        u.property AS "property",
        u.property_km AS "propertyKm",
        u.phone AS "phone",
        count(*)::bigint AS "invoices",
        min(u.due_date) AS "oldestDue",
        COALESCE(sum(${minorToCents(sql`u.total_minor`, sql`u.currency`, sql`u.rate`)}), 0)::bigint AS "billed",
        NULLIF(COALESCE(sum(CASE WHEN u.currency = 'KHR' THEN u.total_minor ELSE 0 END), 0), 0)::bigint AS "billedKhr",
        COALESCE(sum(${minorToCents(sql`u.paid_minor`, sql`u.currency`, sql`u.rate`)}), 0)::bigint AS "paid",
        NULLIF(COALESCE(sum(CASE WHEN u.currency = 'KHR' THEN u.paid_minor ELSE 0 END), 0), 0)::bigint AS "paidKhr",
        COALESCE(sum(${minorToCents(sql`u.balance_minor`, sql`u.currency`, sql`u.rate`)}), 0)::bigint AS "balance",
        NULLIF(COALESCE(sum(CASE WHEN u.currency = 'KHR' THEN u.balance_minor ELSE 0 END), 0), 0)::bigint AS "balanceKhr",
        count(*) FILTER (WHERE u.currency = 'KHR' AND u.rate IS NULL)::bigint AS "noRate"
      FROM unpaid u
      GROUP BY u.tenant_id, u.tenant, u.tenant_km, u.phone, u.property_id, u.property, u.property_km`;
  },
  sort: { column: "balance", dir: "desc" },
  columns: [
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      strong: true,
    },
    { ...propertyColumn, allProperties: true },
    { key: "phone", label: text("Phone", "ទូរស័ព្ទ"), type: "text" },
    {
      key: "invoices",
      label: text("Unpaid invoices", "វិក្កយបត្រជំពាក់"),
      type: "number",
    },
    {
      key: "oldestDue",
      label: text("Oldest due", "ផុតកំណត់ចាស់ជាងគេ"),
      type: "date",
    },
    {
      key: "billed",
      label: text("Billed", "ចេញវិក្កយបត្រ"),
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
    invoices: sum("invoices"),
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
  totalCount: text("{count} tenants", "{count} អ្នកជួល"),
  cards: [
    {
      label: text("Tenants owing", "អ្នកជួលនៅជំពាក់"),
      type: "number",
      ...countRows,
    },
    {
      label: text("Unpaid invoices", "វិក្កយបត្រជំពាក់"),
      type: "number",
      ...sum("invoices"),
    },
    {
      label: text("Total outstanding", "សរុបនៅជំពាក់"),
      type: "money",
      tone: "warning",
      value: sql`coalesce(sum("balance"), 0)`,
      khr: sql`NULLIF(coalesce(sum("balanceKhr"), 0), 0)`,
    },
    {
      label: text("Largest balance", "ជំពាក់ច្រើនជាងគេ"),
      type: "money",
      tone: "error",
      value: sql`coalesce(max("balance"), 0)`,
    },
  ],
  warnings: [{ ...noRate, value: sum("noRate").value }],
};

const overdueCondition = (bucket?: string) => {
  switch (bucket) {
    case "1-30":
      return sql`AND "daysOverdue" BETWEEN 1 AND 30`;
    case "31-60":
      return sql`AND "daysOverdue" BETWEEN 31 AND 60`;
    case "61-90":
      return sql`AND "daysOverdue" BETWEEN 61 AND 90`;
    case "91":
      return sql`AND "daysOverdue" > 90`;
    default:
      return Prisma.empty;
  }
};

export const overduePayments: ReportSource = {
  query: ({ propertyIds, ledgerIds, filters, today }: ReportScope) => sql`
    WITH overdue AS (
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
        t.phone AS "phone",
        i.due_date AS "dueDate",
        (${today}::date - i.due_date) AS "daysOverdue",
        ${minorToCents(sql`GREATEST(i.total_minor - COALESCE(pa.paid_minor, 0), 0)`, sql`i.currency`, sql`COALESCE(i.exchange_rate, x.rate)`)} AS "balance",
        CASE WHEN i.currency = 'KHR'
          THEN GREATEST(i.total_minor - COALESCE(pa.paid_minor, 0), 0)::bigint END AS "balanceKhr",
        CASE WHEN i.currency = 'KHR' AND COALESCE(i.exchange_rate, x.rate) IS NULL THEN 1 ELSE 0 END AS "noRate"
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
        AND i.due_date < ${today}::date
        AND i.total_minor > COALESCE(pa.paid_minor, 0)
    )
    SELECT * FROM overdue
    WHERE true ${overdueCondition(filters.overdue)}`,
  sort: { column: "daysOverdue", dir: "desc" },
  cardsIgnore: ["overdue"],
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
    { key: "phone", label: text("Phone", "ទូរស័ព្ទ"), type: "text" },
    { key: "dueDate", label: text("Due date", "ថ្ងៃផុតកំណត់"), type: "date" },
    {
      key: "daysOverdue",
      label: text("Days overdue", "ហួសកំណត់ (ថ្ងៃ)"),
      type: "number",
      strong: true,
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
    balance: {
      value: sql`coalesce(sum("balance"), 0)`,
      khr: sql`NULLIF(coalesce(sum("balanceKhr"), 0), 0)`,
    },
  },
  totalCount: text("{count} invoices", "{count} វិក្កយបត្រ"),
  cards: [
    {
      label: text("Overdue invoices", "វិក្កយបត្រហួសកំណត់"),
      type: "number",
      tone: "error",
      ...countRows,
    },
    {
      label: text("Total overdue", "សរុបហួសកំណត់"),
      type: "money",
      tone: "error",
      value: sql`coalesce(sum("balance"), 0)`,
      khr: sql`NULLIF(coalesce(sum("balanceKhr"), 0), 0)`,
    },
    {
      label: text("1–30 days", "1–30 ថ្ងៃ"),
      type: "money",
      tone: "warning",
      value: sql`coalesce(sum("balance") FILTER (WHERE "daysOverdue" BETWEEN 1 AND 30), 0)`,
    },
    {
      label: text("Over 30 days", "លើស 30 ថ្ងៃ"),
      type: "money",
      tone: "error",
      value: sql`coalesce(sum("balance") FILTER (WHERE "daysOverdue" > 30), 0)`,
    },
  ],
  warnings: [{ ...noRate, value: sql`count(*) FILTER (WHERE "noRate" = 1)` }],
};
