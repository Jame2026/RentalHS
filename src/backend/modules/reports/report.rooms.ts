import { Prisma } from "@prisma/client";
import { actionChoices } from "@/shared/constants/reports";
import { roomKinds } from "@/shared/schemas/room.schema";
import type { ReportColumn, Text } from "@/shared/types/report.types";
import en from "../../../../messages/en/rooms.json";
import km from "../../../../messages/km/rooms.json";
import {
  countRows,
  sum,
  type ReportScope,
  type ReportSource,
} from "./report.query";

const { sql } = Prisma;
const text = (en: string, km: string): Text => ({ en, km });
const perMonth = text("/ month", "/ ខែ");

const names: Record<"en" | "km", Record<string, string>> = { en, km };
const kindChoices = roomKinds.map((value, index) => ({
  value,
  label: text(
    names.en["roomKind" + index] ?? value,
    names.km["roomKind" + index] ?? value,
  ),
}));

const propertyColumn: ReportColumn = {
  key: "property",
  kmKey: "propertyKm",
  label: text("Property", "អគារ"),
  type: "text",
};

// US cents. A rent in riel is converted at the newest rate, the business's own
// first. Without a rate the amount is unknown, so it stays empty.
const cents = (
  amount: Prisma.Sql,
  currency: Prisma.Sql,
) => sql`round(CASE WHEN ${currency} = 'USD' THEN ${amount} * 100
  ELSE ${amount} * 100 / x.rate END)::bigint`;

// Every room in use with its status today, by the rule of roomStatus(): a
// contract counts from its first day, and maintenance never hides a tenant.
const stock = ({ propertyIds, today }: ReportScope) => sql`
  SELECT r.id, r.unit, r.capacity, r.created_at, f.property_id, k.name AS type,
    ${cents(sql`r.rent`, sql`r.currency`)} AS rent,
    CASE WHEN c.start_date <= ${today}::date
      THEN ${cents(sql`c.rent`, sql`c.currency`)} END AS current_rent,
    CASE WHEN c.start_date <= ${today}::date THEN 'occupied'
      WHEN c.id IS NOT NULL THEN 'reserved'
      WHEN r.maintenance THEN 'maintenance'
      ELSE 'available' END AS status
  FROM rooms r
  JOIN floors f ON f.id = r.floor_id
  JOIN properties p ON p.id = f.property_id
  LEFT JOIN room_types k ON k.id = r.room_type_id
  LEFT JOIN contracts c ON c.room_id = r.id AND c.status = 'active'
  LEFT JOIN LATERAL (
    SELECT e.rate FROM exchange_rates e
    WHERE e.base = 'USD' AND e.quote = 'KHR'
      AND e.effective_date <= ${today}::date
      AND (e.organization_id = p.organization_id OR e.organization_id IS NULL)
    ORDER BY e.organization_id IS NULL, e.effective_date DESC LIMIT 1
  ) x ON true
  WHERE f.property_id = ANY(${propertyIds}::text[])
    AND r.archived_at IS NULL AND p.archived_at IS NULL`;

const noRate = {
  text: text(
    "{count} rents in riel are left out of the amounts, because no exchange rate is set.",
    "ថ្លៃជួលជារៀលចំនួន {count} មិនបានរាប់បញ្ចូលក្នុងទឹកប្រាក់ទេ ព្រោះមិនទាន់កំណត់អត្រាប្តូរប្រាក់។",
  ),
};

export const vacantRooms: ReportSource = {
  query: (scope) => sql`
    SELECT v.*, round(v."rent" / 30.0 * v."days")::bigint AS "lost"
    FROM (
      SELECT s.id AS "id", s.unit AS "room", '/rooms/' || s.id AS "roomHref",
        p.name AS "property", p.name_km AS "propertyKm", s.type AS "type",
        s.capacity AS "capacity", s.rent AS "rent", e.since AS "emptySince",
        GREATEST(${scope.today}::date - e.since, 0) AS "days"
      FROM (${stock(scope)}) s
      JOIN properties p ON p.id = s.property_id
      CROSS JOIN LATERAL (
        -- GREATEST skips a date that does not exist.
        SELECT GREATEST(
          (SELECT max(a.end_date) + 1 FROM room_assignments a
            WHERE a.room_id = s.id),
          (SELECT max(h.changed_at AT TIME ZONE 'UTC'
              AT TIME ZONE 'Asia/Phnom_Penh')::date
            FROM room_status_history h
            WHERE h.room_id = s.id AND h.old_status = 'maintenance'
              AND h.new_status = 'available'),
          (s.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Phnom_Penh')::date
        ) AS since
      ) e
      WHERE s.status = 'available'
    ) v`,
  sort: { column: "emptySince", dir: "asc" },
  columns: [
    {
      key: "room",
      label: text("Room", "បន្ទប់"),
      type: "text",
      hrefKey: "roomHref",
      strong: true,
    },
    propertyColumn,
    {
      key: "type",
      label: text("Type", "ប្រភេទ"),
      type: "text",
      choices: kindChoices,
    },
    {
      key: "capacity",
      label: text("Max people", "ចំនួនមនុស្សអតិបរមា"),
      type: "number",
    },
    {
      key: "rent",
      label: text("Monthly rent", "ថ្លៃជួលប្រចាំខែ"),
      type: "money",
      strong: true,
    },
    {
      key: "emptySince",
      label: text("Empty since", "ទំនេរតាំងពី"),
      type: "date",
      daysKey: "days",
    },
    {
      key: "lost",
      label: text("Rent lost (est.)", "បាត់បង់ (ប៉ាន់ស្មាន)"),
      type: "money",
    },
  ],
  totals: { rent: sum("rent"), lost: sum("lost") },
  totalCount: text("{count} rooms", "{count} បន្ទប់"),
  cards: [
    {
      label: text("Vacant rooms", "បន្ទប់ទំនេរ"),
      type: "number",
      ...countRows,
    },
    {
      label: text("Rent if all are filled", "ថ្លៃជួលបើជួលអស់"),
      type: "money",
      suffix: perMonth,
      ...sum("rent"),
    },
    {
      label: text("Average days empty", "មធ្យមថ្ងៃទំនេរ"),
      type: "number",
      value: sql`round(avg("days"))`,
    },
    {
      label: text("Empty over 90 days", "ទំនេរលើស 90 ថ្ងៃ"),
      type: "number",
      tone: "error",
      value: sql`count(*) FILTER (WHERE "days" > 90)`,
    },
  ],
  warnings: [{ ...noRate, value: sql`count(*) FILTER (WHERE "rent" IS NULL)` }],
};

// Occupied rooms over all rooms, never an average of percentages.
const occupancy = sql`round(100.0 * sum("occupied") / NULLIF(sum("rooms"), 0))`;
const counts = [
  { key: "occupied", label: text("Occupied", "មានអ្នកជួល"), color: "#2563eb" },
  { key: "available", label: text("Available", "ទំនេរ"), color: "#34d399" },
  {
    key: "maintenance",
    label: text("Maintenance", "កំពុងជួសជុល"),
    color: "#94a3b8",
  },
];

export const roomOccupancy: ReportSource = {
  query: (scope) => sql`
    SELECT p.id AS "id", p.name AS "property", p.name_km AS "propertyKm",
      count(s.id) AS "rooms",
      count(*) FILTER (WHERE s.status = 'occupied') AS "occupied",
      count(*) FILTER (WHERE s.status = 'available') AS "available",
      count(*) FILTER (WHERE s.status = 'maintenance') AS "maintenance",
      count(*) FILTER (WHERE s.status = 'reserved') AS "reserved",
      count(s.id) FILTER (WHERE s.rent IS NULL
        OR (s.status = 'occupied' AND s.current_rent IS NULL)) AS "unpriced",
      round(100.0 * count(*) FILTER (WHERE s.status = 'occupied')
        / NULLIF(count(s.id), 0)) AS "occupancy",
      COALESCE(sum(s.rent), 0)::bigint AS "fullRent",
      COALESCE(sum(s.current_rent), 0)::bigint AS "currentRent"
    FROM properties p LEFT JOIN (${stock(scope)}) s ON s.property_id = p.id
    WHERE p.id = ANY(${scope.propertyIds}::text[]) AND p.archived_at IS NULL
    GROUP BY p.id`,
  sort: { column: "property", dir: "asc" },
  columns: [
    { ...propertyColumn, strong: true },
    { key: "rooms", label: text("Rooms", "បន្ទប់"), type: "number" },
    ...counts.map(({ key, label }): ReportColumn => ({
      key,
      label,
      type: "number",
    })),
    {
      key: "occupancy",
      label: text("Occupancy", "អត្រាជួល"),
      type: "percent",
      strong: true,
    },
    {
      key: "fullRent",
      label: text("Full rent", "ថ្លៃជួលពេញ"),
      type: "money",
    },
    {
      key: "currentRent",
      label: text("Current rent", "ថ្លៃជួលបច្ចុប្បន្ន"),
      type: "money",
    },
  ],
  totals: {
    rooms: sum("rooms"),
    occupied: sum("occupied"),
    available: sum("available"),
    maintenance: sum("maintenance"),
    occupancy: { value: occupancy },
    fullRent: sum("fullRent"),
    currentRent: sum("currentRent"),
  },
  cards: [
    {
      label: text("Occupancy", "អត្រាជួល"),
      type: "percent",
      tone: "occupied",
      value: occupancy,
    },
    {
      label: text("Occupied / all rooms", "មានអ្នកជួល / បន្ទប់ទាំងអស់"),
      type: "text",
      value: sql`${sum("occupied").value} || ' / ' || ${sum("rooms").value}`,
    },
    {
      label: text("Available", "ទំនេរ"),
      type: "number",
      tone: "success",
      ...sum("available"),
    },
    {
      label: text("Rent missing from empty rooms", "ថ្លៃជួលខ្វះពីបន្ទប់ទំនេរ"),
      type: "money",
      tone: "warning",
      suffix: perMonth,
      value: sql`${sum("fullRent").value} - ${sum("currentRent").value}`,
    },
  ],
  chart: {
    kind: "stacked",
    title: text("Rooms by status", "បន្ទប់តាមស្ថានភាព"),
    series: counts,
    rows: sql`SELECT * FROM report WHERE "rooms" > 0 ORDER BY "property", "id"`,
  },
  warnings: [
    { ...noRate, value: sum("unpriced").value },
    {
      value: sum("reserved").value,
      text: text(
        "{count} reserved rooms count only in Rooms: a contract is signed, but the tenant has not moved in yet.",
        "បន្ទប់កក់ទុកចំនួន {count} រាប់តែក្នុងចំនួនបន្ទប់៖ បានចុះកិច្ចសន្យា ប៉ុន្តែអ្នកជួលមិនទាន់ចូលនៅ។",
      ),
    },
  ],
};

const months = (from: Prisma.Sql, until: Prisma.Sql) => sql`
  (extract(year FROM age(${until}, ${from})) * 12
    + extract(month FROM age(${until}, ${from})))::int`;
const minor = (amount: Prisma.Sql, currency: Prisma.Sql) => sql`
  round(${amount} * CASE WHEN ${currency} = 'USD' THEN 100 ELSE 1 END)::bigint`;

// How a contract was closed: by whom, and the end date first agreed, which the
// move-out date replaced.
const closing = (contract: Prisma.Sql) => sql`
  LEFT JOIN LATERAL (
    SELECT l.user_id, l.metadata FROM audit_logs l
    WHERE l.entity = 'contract' AND l.entity_id = ${contract}
      AND l.action IN ('contract.checkout', 'contract.end')
    ORDER BY l.created_at DESC LIMIT 1
  ) k ON true`;

// One row per action. A transfer closes one assignment and opens the next, and
// a renewal does too, but only the transfer is an action.
function history({ propertyIds, ledgerIds, filters }: ReportScope) {
  const { from, to, action } = filters;
  return sql`
  -- Without NOT MATERIALIZED, PostgreSQL guesses a few rows here and compares
  -- every assignment with every other one.
  WITH RECURSIVE scoped AS NOT MATERIALIZED (
    SELECT a.*, r.unit, r.archived_at, f.property_id,
      p.name AS property, p.name_km AS property_km
    FROM room_assignments a
    JOIN rooms r ON r.id = a.room_id
    JOIN floors f ON f.id = r.floor_id
    JOIN properties p ON p.id = f.property_id
    WHERE f.property_id = ANY(${propertyIds}::text[]) AND p.archived_at IS NULL
  ), stays AS (
    -- The first day of the whole stay, across renewals and transfers.
    SELECT id, start_date AS since FROM scoped
    WHERE previous_assignment_id IS NULL
    UNION ALL
    SELECT n.id, s.since FROM stays s
    JOIN scoped n ON n.previous_assignment_id = s.id
  ), terms AS (
    -- A transfer moves the contract's end date to the next one.
    SELECT id AS root, contract_id, id AS last, status FROM scoped
    WHERE previous_assignment_id IS NULL
    UNION ALL
    SELECT t.root, n.contract_id, n.id, n.status FROM terms t
    JOIN scoped n ON n.previous_assignment_id = t.last
    WHERE t.status = 'transferred'
  ), events AS (
    SELECT a.id || ':in' AS id, 'move_in' AS action, a.start_date AS day,
      a.created_at AS saved, a.id AS assignment, NULL AS from_unit,
      c.created_by AS user_id, d.detail,
      CASE WHEN d.detail = 'term'
        THEN ${months(sql`a.start_date`, sql`d.agreed + 1`)} END AS months,
      CASE WHEN d.detail = 'term'
        THEN d.agreed + 1 - a.start_date END AS days,
      NULL::bigint AS old_rent, NULL::text AS old_currency,
      NULL::bigint AS new_rent, NULL::text AS new_currency
    FROM scoped a
    JOIN contracts c ON c.id = a.contract_id
    LEFT JOIN terms t ON t.root = a.id AND t.status <> 'transferred'
    LEFT JOIN contracts z ON z.id = t.contract_id
    ${closing(sql`z.id`)}
    CROSS JOIN LATERAL (
      SELECT CASE WHEN z.status = 'terminated'
        THEN (k.metadata->>'agreedEndDate')::date ELSE z.end_date END AS agreed
    ) e
    CROSS JOIN LATERAL (
      SELECT e.agreed, CASE WHEN e.agreed >= a.start_date THEN 'term'
        WHEN e.agreed IS NULL AND (z.status <> 'terminated'
          OR jsonb_exists(k.metadata::jsonb, 'agreedEndDate')) THEN 'open'
        END AS detail
    ) d
    WHERE a.previous_assignment_id IS NULL
    UNION ALL
    SELECT a.id || ':transfer', 'transfer', a.start_date, a.created_at, a.id,
      p.unit, c.created_by, 'rent', NULL, NULL,
      ${minor(sql`o.rent`, sql`o.currency`)}, o.currency::text,
      ${minor(sql`c.rent`, sql`c.currency`)}, c.currency::text
    FROM scoped a
    JOIN scoped p ON p.id = a.previous_assignment_id
      AND p.status = 'transferred'
    JOIN contracts c ON c.id = a.contract_id
    JOIN contracts o ON o.id = p.contract_id
    UNION ALL
    SELECT a.id || ':out', 'move_out', a.end_date, a.updated_at, a.id,
      NULL, k.user_id, 'stay',
      ${months(sql`s.since`, sql`a.end_date + 1`)}, a.end_date + 1 - s.since,
      NULL, NULL, NULL, NULL
    FROM scoped a
    JOIN stays s ON s.id = a.id
    ${closing(sql`a.contract_id`)}
    WHERE a.status = 'ended' AND NOT EXISTS (
      SELECT 1 FROM room_assignments n WHERE n.previous_assignment_id = a.id)
  )
  SELECT e.id AS "id", e.day AS "date", e.saved AS "saved",
    e.action AS "action", t.name AS "tenant", t.name_km AS "tenantKm",
    -- The tenant page shows who lives in a room now. Others have a ledger.
    CASE WHEN n.room_id IS NOT NULL THEN '/tenants/' || n.room_id
      WHEN a.property_id = ANY(${ledgerIds}::text[])
        THEN '/tenants/' || t.id || '/ledger' END AS "tenantHref",
    a.property AS "property", a.property_km AS "propertyKm",
    a.unit AS "room", e.from_unit AS "fromRoom",
    '/rooms/' || a.room_id AS "roomHref",
    e.detail AS "detail", e.months AS "months", e.days AS "days",
    e.old_rent AS "oldRent", e.old_currency AS "oldCurrency",
    e.new_rent AS "newRent", e.new_currency AS "newCurrency",
    COALESCE(u.name, u.email) AS "user"
  FROM events e
  JOIN scoped a ON a.id = e.assignment
  JOIN tenants t ON t.id = a.tenant_id
  LEFT JOIN users u ON u.id = e.user_id
  LEFT JOIN scoped n ON n.tenant_id = t.id AND n.status = 'active'
    AND n.archived_at IS NULL AND n.id = (
      SELECT m.id FROM scoped m WHERE m.tenant_id = t.id AND m.status = 'active'
      ORDER BY m.start_date DESC, m.id LIMIT 1)
  WHERE a.archived_at IS NULL
    AND e.day BETWEEN ${from}::date AND ${to}::date
    ${action ? sql`AND e.action = ${action}` : Prisma.empty}`;
}

const actions = (action: string): Prisma.Sql =>
  sql`count(*) FILTER (WHERE "action" = ${action})`;

export const roomAssignmentHistory: ReportSource = {
  query: history,
  sort: { column: "date", dir: "desc" },
  newestFirst: "saved",
  // The cards count every action, whichever one is listed.
  cardsIgnore: ["action"],
  columns: [
    { key: "date", label: text("Date", "កាលបរិច្ឆេទ"), type: "date" },
    {
      key: "action",
      label: text("Action", "សកម្មភាព"),
      type: "text",
      choices: actionChoices,
      badge: true,
    },
    {
      key: "tenant",
      kmKey: "tenantKm",
      label: text("Tenant", "អ្នកជួល"),
      type: "text",
      hrefKey: "tenantHref",
      strong: true,
    },
    { ...propertyColumn, allProperties: true },
    {
      key: "room",
      label: text("Room", "បន្ទប់"),
      type: "text",
      hrefKey: "roomHref",
      fromKey: "fromRoom",
    },
    {
      key: "detail",
      label: text("Details", "ព័ត៌មាន"),
      type: "detail",
      fixed: true,
    },
    {
      key: "user",
      label: text("Recorded by", "កត់ត្រាដោយ"),
      type: "text",
      none: text("System", "ប្រព័ន្ធ"),
    },
  ],
  totals: {},
  cards: [
    {
      label: text("Total actions", "សកម្មភាពសរុប"),
      type: "number",
      ...countRows,
    },
    ...actionChoices.map(({ value, label, tone }) => ({
      label,
      tone,
      type: "number" as const,
      value: actions(value),
    })),
  ],
};
