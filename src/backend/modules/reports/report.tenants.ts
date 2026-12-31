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

const cents = (
  amount: Prisma.Sql,
  currency: Prisma.Sql,
) => sql`round(CASE WHEN ${currency} = 'USD' THEN ${amount} * 100
  ELSE ${amount} * 100 / x.rate END)::bigint`;

const minorToCents = (
  amount: Prisma.Sql,
  currency: Prisma.Sql,
) => sql`round(CASE WHEN ${currency} = 'USD' THEN ${amount}
  ELSE ${amount} * 100.0 / x.rate END)::bigint`;

const noRate = {
  text: text(
    "{count} amounts in riel are left out of the USD totals, because no exchange rate is set.",
    "ទឹកប្រាក់ជារៀលចំនួន {count} មិនបានរាប់បញ្ចូលក្នុងសរុបដុល្លារទេ ព្រោះមិនទាន់កំណត់អត្រាប្តូរប្រាក់។",
  ),
};

const exchangeJoin = (orgId: Prisma.Sql, asOf: Prisma.Sql) => sql`
  LEFT JOIN LATERAL (
    SELECT e.rate FROM exchange_rates e
    WHERE e.base = 'USD' AND e.quote = 'KHR'
      AND e.effective_date <= ${asOf}::date
      AND (e.organization_id = ${orgId} OR e.organization_id IS NULL)
    ORDER BY e.organization_id IS NULL, e.effective_date DESC LIMIT 1
  ) x ON true`;

export const tenantStatusChoices: ReportChoice[] = [
  choice("current", "Current", "កំពុងជួល", "success"),
  choice("waiting", "Without a room", "មិនទាន់មានបន្ទប់", "info"),
  choice("former", "Moved out", "បានចាកចេញ", "neutral"),
];

const ledgerTypeChoices: ReportChoice[] = [
  choice("rent", "Rent", "ថ្លៃជួល", "info"),
  choice("electricity", "Electricity", "អគ្គិសនី", "info"),
  choice("water", "Water", "ទឹក", "info"),
  choice("fee", "Fee", "ថ្លៃសេវា", "info"),
  choice("additional_charge", "Additional charge", "ការគិតថ្លៃបន្ថែម", "info"),
  choice("penalty", "Penalty", "ពិន័យ", "warning"),
  choice("discount", "Discount", "បញ្ចុះតម្លៃ", "success"),
  choice("payment", "Payment", "ការបង់ប្រាក់", "success"),
  choice("advance_payment", "Advance payment", "បង់ប្រាក់មុន", "success"),
  choice("refund", "Refund", "សងប្រាក់វិញ", "warning"),
  choice("deposit_required", "Deposit required", "ប្រាក់កក់ត្រូវបង់", "neutral"),
  choice("deposit_received", "Deposit received", "ទទួលប្រាក់កក់", "success"),
  choice("deposit_refund", "Deposit refund", "សងប្រាក់កក់", "warning"),
  choice("deposit_release", "Deposit release", "ដោះលែងប្រាក់កក់", "neutral"),
  choice("deposit_forfeit", "Deposit forfeit", "កាត់ប្រាក់កក់", "warning"),
  choice("debit_adjustment", "Debit adjustment", "កែតម្រូវឥណពន្ធ", "warning"),
  choice("credit_adjustment", "Credit adjustment", "កែតម្រូវឥណទាន", "success"),
  choice("payment_reversal", "Payment reversal", "លុបការបង់ប្រាក់", "error"),
  choice("invoice_reversal", "Invoice reversal", "លុបវិក្កយបត្រ", "error"),
  choice("deposit_reversal", "Deposit reversal", "លុបប្រាក់កក់", "error"),
];

const statusFilter = (status?: string) =>
  status ? sql`AND m."status" = ${status}` : Prisma.empty;

export const tenantMasterlist: ReportSource = {
  query: ({ propertyIds, ledgerIds, filters, today }: ReportScope) => sql`
    WITH scoped_assignments AS (
      SELECT a.tenant_id, a.room_id, a.start_date, a.status,
        r.unit, r.archived_at AS room_archived_at,
        f.property_id, p.name AS property, p.name_km AS property_km
      FROM room_assignments a
      JOIN rooms r ON r.id = a.room_id
      JOIN floors f ON f.id = r.floor_id
      JOIN properties p ON p.id = f.property_id
      WHERE f.property_id = ANY(${propertyIds}::text[])
        AND p.archived_at IS NULL
    ),
    current_stay AS (
      SELECT DISTINCT ON (sa.tenant_id)
        sa.tenant_id, sa.room_id, sa.unit, sa.property_id,
        sa.property, sa.property_km, sa.start_date
      FROM scoped_assignments sa
      WHERE sa.status = 'active'
        AND sa.start_date <= ${today}::date
        AND sa.room_archived_at IS NULL
      ORDER BY sa.tenant_id, sa.start_date DESC, sa.room_id
    ),
    latest_past AS (
      SELECT DISTINCT ON (sa.tenant_id)
        sa.tenant_id, sa.room_id, sa.unit, sa.property_id,
        sa.property, sa.property_km, sa.start_date
      FROM scoped_assignments sa
      WHERE sa.status <> 'active'
      ORDER BY sa.tenant_id, sa.start_date DESC, sa.room_id
    ),
    first_join AS (
      SELECT sa.tenant_id, min(sa.start_date) AS first_date
      FROM scoped_assignments sa
      GROUP BY sa.tenant_id
    ),
    master AS (
      SELECT
        t.id AS "id",
        t.name AS "tenant",
        t.name_km AS "tenantKm",
        CASE
          WHEN cs.room_id IS NOT NULL THEN '/tenants/' || cs.room_id
          WHEN COALESCE(cs.property_id, lp.property_id, t.property_id) = ANY(${ledgerIds}::text[])
            THEN '/tenants/' || t.id || '/ledger'
        END AS "tenantHref",
        t.phone AS "phone",
        t.email AS "email",
        COALESCE(cs.property, lp.property, hp.name) AS "property",
        COALESCE(cs.property_km, lp.property_km, hp.name_km) AS "propertyKm",
        COALESCE(cs.unit, lp.unit) AS "room",
        CASE
          WHEN cs.room_id IS NOT NULL THEN '/rooms/' || cs.room_id
          WHEN lp.room_id IS NOT NULL THEN '/rooms/' || lp.room_id
        END AS "roomHref",
        CASE
          WHEN cs.tenant_id IS NOT NULL THEN 'current'
          WHEN lp.tenant_id IS NOT NULL THEN 'former'
          ELSE 'waiting'
        END AS "status",
        COALESCE(
          fj.first_date,
          (t.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date
        ) AS "joined"
      FROM tenants t
      LEFT JOIN current_stay cs ON cs.tenant_id = t.id
      LEFT JOIN latest_past lp ON lp.tenant_id = t.id
      LEFT JOIN first_join fj ON fj.tenant_id = t.id
      LEFT JOIN properties hp ON hp.id = t.property_id AND hp.archived_at IS NULL
      WHERE cs.tenant_id IS NOT NULL
        OR lp.tenant_id IS NOT NULL
        OR t.property_id = ANY(${propertyIds}::text[])
    )
    SELECT * FROM master m
    WHERE true ${statusFilter(filters.status)}`,
  sort: { column: "tenant", dir: "asc" },
  cardsIgnore: ["status"],
  columns: [
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      strong: true,
    },
    { key: "phone", label: text("Phone", "ទូរស័ព្ទ"), type: "text" },
    { ...propertyColumn, allProperties: true },
    {
      key: "room",
      label: text("Room", "បន្ទប់"),
      type: "text",
      hrefKey: "roomHref",
      none: text("—", "—"),
    },
    {
      key: "status",
      label: text("Status", "ស្ថានភាព"),
      type: "text",
      choices: tenantStatusChoices,
      badge: true,
    },
    { key: "joined", label: text("Joined", "ថ្ងៃចូល"), type: "date" },
    { key: "email", label: text("Email", "អ៊ីមែល"), type: "text" },
  ],
  totals: {},
  totalCount: text("{count} tenants", "{count} អ្នកជួល"),
  cards: [
    {
      label: text("Total tenants", "អ្នកជួលសរុប"),
      type: "number",
      ...countRows,
    },
    ...tenantStatusChoices.map(({ value, label, tone }) => ({
      label,
      tone,
      type: "number" as const,
      value: sql`count(*) FILTER (WHERE "status" = ${value})`,
    })),
  ],
};

export const currentTenants: ReportSource = {
  query: ({ propertyIds, today }: ReportScope) => sql`
    SELECT
      a.id AS "id",
      r.unit AS "room",
      '/rooms/' || r.id AS "roomHref",
      p.name AS "property",
      p.name_km AS "propertyKm",
      t.name AS "tenant",
      t.name_km AS "tenantKm",
      '/tenants/' || r.id AS "tenantHref",
      t.phone AS "phone",
      a.people AS "people",
      a.start_date AS "moveIn",
      c.end_date AS "endDate",
      CASE WHEN c.end_date IS NOT NULL
        THEN (c.end_date - ${today}::date) END AS "daysLeft"
    FROM room_assignments a
    JOIN contracts c ON c.id = a.contract_id
    JOIN rooms r ON r.id = a.room_id
    JOIN floors f ON f.id = r.floor_id
    JOIN properties p ON p.id = f.property_id
    JOIN tenants t ON t.id = a.tenant_id
    WHERE f.property_id = ANY(${propertyIds}::text[])
      AND p.archived_at IS NULL
      AND r.archived_at IS NULL
      AND a.status = 'active'
      AND c.status = 'active'
      AND c.start_date <= ${today}::date`,
  sort: { column: "room", dir: "asc" },
  columns: [
    {
      key: "room",
      label: text("Room", "បន្ទប់"),
      type: "text",
      hrefKey: "roomHref",
      strong: true,
    },
    { ...propertyColumn, allProperties: true },
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      strong: true,
    },
    { key: "phone", label: text("Phone", "ទូរស័ព្ទ"), type: "text" },
    { key: "people", label: text("People", "ចំនួនមនុស្ស"), type: "number" },
    { key: "moveIn", label: text("Move-in date", "ថ្ងៃចូលនៅ"), type: "date" },
    {
      key: "endDate",
      label: text("Contract end", "ថ្ងៃបញ្ចប់កិច្ចសន្យា"),
      type: "date",
      none: text("Open", "គ្មានកំណត់"),
    },
  ],
  totals: { people: sum("people") },
  totalCount: text("{count} tenants", "{count} អ្នកជួល"),
  cards: [
    {
      label: text("Current tenants", "អ្នកជួលបច្ចុប្បន្ន"),
      type: "number",
      ...countRows,
    },
    {
      label: text("Total people", "មនុស្សសរុប"),
      type: "number",
      ...sum("people"),
    },
    {
      label: text("Ending in 30 days", "ផុតកំណត់ក្នុង 30 ថ្ងៃ"),
      type: "number",
      tone: "warning",
      value: sql`count(*) FILTER (WHERE "daysLeft" BETWEEN 0 AND 30)`,
    },
    {
      label: text("Open-ended", "គ្មានកំណត់ថ្ងៃបញ្ចប់"),
      type: "number",
      tone: "neutral",
      value: sql`count(*) FILTER (WHERE "endDate" IS NULL)`,
    },
  ],
};

export const tenantLedgerReport: ReportSource = {
  query: ({ propertyIds, ledgerIds, filters }: ReportScope) => {
    const { tenantId, from, to } = filters;
    return sql`
      WITH entries AS (
        SELECT
          l.id AS "id",
          l.posting_sequence AS "seq",
          l.transaction_date AS "date",
          t.name AS "tenant",
          t.name_km AS "tenantKm",
          CASE WHEN l.property_id = ANY(${ledgerIds}::text[])
            THEN '/tenants/' || t.id || '/ledger' END AS "tenantHref",
          p.name AS "property",
          p.name_km AS "propertyKm",
          l.transaction_type::text AS "type",
          l.reference_number AS "reference",
          l.description AS "description",
          l.currency::text AS "currency",
          l.tenant_id,
          ${minorToCents(sql`l.debit_minor`, sql`l.currency`)} AS "debit",
          CASE WHEN l.currency = 'KHR' AND l.debit_minor > 0
            THEN l.debit_minor END AS "debitKhr",
          ${minorToCents(sql`l.credit_minor`, sql`l.currency`)} AS "credit",
          CASE WHEN l.currency = 'KHR' AND l.credit_minor > 0
            THEN l.credit_minor END AS "creditKhr",
          CASE WHEN l.currency = 'KHR' AND x.rate IS NULL THEN 1 ELSE 0 END AS "noRate"
        FROM tenant_ledger_entries l
        JOIN tenants t ON t.id = l.tenant_id
        JOIN properties p ON p.id = l.property_id
        ${exchangeJoin(sql`p.organization_id`, sql`l.transaction_date`)}
        WHERE l.property_id = ANY(${propertyIds}::text[])
          AND p.archived_at IS NULL
          ${tenantId ? sql`AND l.tenant_id = ${tenantId}` : Prisma.empty}
          ${from ? sql`AND l.transaction_date >= ${from}::date` : Prisma.empty}
          ${to ? sql`AND l.transaction_date <= ${to}::date` : Prisma.empty}
      )
      SELECT
        e."id",
        e."seq",
        e."date",
        e."tenant",
        e."tenantKm",
        e."tenantHref",
        e."property",
        e."propertyKm",
        e."type",
        e."reference",
        e."description",
        e."debit",
        e."debitKhr",
        e."credit",
        e."creditKhr",
        e."noRate",
        sum(COALESCE(e."debit", 0) - COALESCE(e."credit", 0)) OVER (
          PARTITION BY e.tenant_id
          ORDER BY e."date", e."seq", e."id"
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        )::bigint AS "balance",
        NULLIF(sum(COALESCE(e."debitKhr", 0) - COALESCE(e."creditKhr", 0)) OVER (
          PARTITION BY e.tenant_id
          ORDER BY e."date", e."seq", e."id"
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ), 0)::bigint AS "balanceKhr"
      FROM entries e`;
  },
  sort: { column: "date", dir: "desc" },
  newestFirst: "seq",
  columns: [
    { key: "date", label: text("Date", "កាលបរិច្ឆេទ"), type: "date" },
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      strong: true,
    },
    propertyColumn,
    {
      key: "type",
      label: text("Type", "ប្រភេទ"),
      type: "text",
      choices: ledgerTypeChoices,
      badge: true,
    },
    { key: "reference", label: text("Reference", "លេខយោង"), type: "text" },
    {
      key: "description",
      label: text("Description", "បរិយាយ"),
      type: "text",
    },
    {
      key: "debit",
      label: text("Debit", "ឥណពន្ធ"),
      type: "money",
      khr: true,
    },
    {
      key: "credit",
      label: text("Credit", "ឥណទាន"),
      type: "money",
      khr: true,
    },
    {
      key: "balance",
      label: text("Balance", "សមតុល្យ"),
      type: "money",
      khr: true,
      strong: true,
    },
  ],
  totals: {
    debit: {
      value: sql`coalesce(sum("debit"), 0)`,
      khr: sql`NULLIF(coalesce(sum("debitKhr"), 0), 0)`,
    },
    credit: {
      value: sql`coalesce(sum("credit"), 0)`,
      khr: sql`NULLIF(coalesce(sum("creditKhr"), 0), 0)`,
    },
  },
  totalCount: text("{count} entries", "{count} កំណត់ត្រា"),
  cards: [
    {
      label: text("Entries", "កំណត់ត្រា"),
      type: "number",
      ...countRows,
    },
    {
      label: text("Total debits", "ឥណពន្ធសរុប"),
      type: "money",
      value: sql`coalesce(sum("debit"), 0)`,
      khr: sql`NULLIF(coalesce(sum("debitKhr"), 0), 0)`,
    },
    {
      label: text("Total credits", "ឥណទានសរុប"),
      type: "money",
      tone: "success",
      value: sql`coalesce(sum("credit"), 0)`,
      khr: sql`NULLIF(coalesce(sum("creditKhr"), 0), 0)`,
    },
    {
      label: text("Net balance", "សមតុល្យសុទ្ធ"),
      type: "money",
      value: sql`coalesce(sum("debit"), 0) - coalesce(sum("credit"), 0)`,
      khr: sql`NULLIF(coalesce(sum("debitKhr"), 0) - coalesce(sum("creditKhr"), 0), 0)`,
    },
  ],
  warnings: [{ ...noRate, value: sql`count(*) FILTER (WHERE "noRate" = 1)` }],
};

export const contractExpiration: ReportSource = {
  query: ({ propertyIds, today, filters }: ReportScope) => {
    const { from, to } = filters;
    return sql`
      SELECT
        c.id AS "id",
        r.unit AS "room",
        '/rooms/' || r.id AS "roomHref",
        p.name AS "property",
        p.name_km AS "propertyKm",
        t.name AS "tenant",
        t.name_km AS "tenantKm",
        '/tenants/' || r.id AS "tenantHref",
        t.phone AS "phone",
        c.start_date AS "startDate",
        c.end_date AS "endDate",
        (c.end_date - ${today}::date) AS "daysLeft",
        ${cents(sql`c.rent`, sql`c.currency`)} AS "rent",
        CASE WHEN c.currency = 'KHR' THEN round(c.rent)::bigint END AS "rentKhr"
      FROM contracts c
      JOIN room_assignments a ON a.contract_id = c.id
      JOIN rooms r ON r.id = c.room_id
      JOIN floors f ON f.id = r.floor_id
      JOIN properties p ON p.id = f.property_id
      JOIN tenants t ON t.id = a.tenant_id
      ${exchangeJoin(sql`p.organization_id`, sql`${today}`)}
      WHERE f.property_id = ANY(${propertyIds}::text[])
        AND p.archived_at IS NULL
        AND r.archived_at IS NULL
        AND c.status = 'active'
        AND c.end_date IS NOT NULL
        ${from ? sql`AND c.end_date >= ${from}::date` : Prisma.empty}
        ${to ? sql`AND c.end_date <= ${to}::date` : Prisma.empty}`;
  },
  sort: { column: "endDate", dir: "asc" },
  columns: [
    {
      key: "room",
      label: text("Room", "បន្ទប់"),
      type: "text",
      hrefKey: "roomHref",
      strong: true,
    },
    { ...propertyColumn, allProperties: true },
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      strong: true,
    },
    { key: "phone", label: text("Phone", "ទូរស័ព្ទ"), type: "text" },
    {
      key: "startDate",
      label: text("Start date", "ថ្ងៃចាប់ផ្តើម"),
      type: "date",
    },
    {
      key: "endDate",
      label: text("End date", "ថ្ងៃបញ្ចប់"),
      type: "date",
      strong: true,
    },
    {
      key: "daysLeft",
      label: text("Days left", "ថ្ងៃនៅសល់"),
      type: "number",
    },
    {
      key: "rent",
      label: text("Monthly rent", "ថ្លៃជួលប្រចាំខែ"),
      type: "money",
      khr: true,
    },
  ],
  totals: {
    rent: {
      value: sql`coalesce(sum("rent"), 0)`,
      khr: sql`NULLIF(coalesce(sum("rentKhr"), 0), 0)`,
    },
  },
  totalCount: text("{count} contracts", "{count} កិច្ចសន្យា"),
  cards: [
    {
      label: text("Contracts", "កិច្ចសន្យា"),
      type: "number",
      ...countRows,
    },
    {
      label: text("Ending in 30 days", "ផុតកំណត់ក្នុង 30 ថ្ងៃ"),
      type: "number",
      tone: "warning",
      value: sql`count(*) FILTER (WHERE "daysLeft" BETWEEN 0 AND 30)`,
    },
    {
      label: text("Ending in 31–60 days", "ផុតកំណត់ក្នុង 31–60 ថ្ងៃ"),
      type: "number",
      tone: "info",
      value: sql`count(*) FILTER (WHERE "daysLeft" BETWEEN 31 AND 60)`,
    },
    {
      label: text("Already expired", "ហួសកំណត់ហើយ"),
      type: "number",
      tone: "error",
      value: sql`count(*) FILTER (WHERE "daysLeft" < 0)`,
    },
  ],
  warnings: [{ ...noRate, value: sql`count(*) FILTER (WHERE "rent" IS NULL)` }],
};
