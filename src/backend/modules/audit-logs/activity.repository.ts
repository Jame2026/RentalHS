import type { ActivityLog, Prisma } from "@prisma/client";
import { z } from "zod";
import {
  activityKinds,
  type ActivityKind,
  type ActivityPage,
  type ActivityRow,
} from "@/shared/activity-logs";
import { localDate } from "@/shared/utils/date";
import { dateSchema, paginationSchema } from "@/shared/utils/validation";
import { AppError } from "../../errors/app-error";

export type ActivityScope = {
  admin: boolean;
  organizationId: string | null;
  propertyIds: string[];
  platform: boolean;
};

type Db = Pick<
  Prisma.TransactionClient,
  "activityLog" | "property" | "room" | "contract" | "invoice" | "inventoryItem"
>;
type Where = Prisma.ActivityLogWhereInput;
const pageSize = 25;
const newest: Prisma.ActivityLogOrderByWithRelationInput[] = [
  { createdAt: "desc" },
  { id: "desc" },
];
const authKinds = new Map<string, ActivityKind>([
  ["auth.sign_in", "signed_in"],
  ["auth.sign_out", "signed_out"],
  ["auth.sign_in.failed", "sign_in_failed"],
]);
const restrictedSections = [
  "auth",
  "settings",
  "user",
  "role",
  "account",
  "password",
  "organization",
  "login_page",
  "exchange_rate",
  "utility_rate",
  "fee",
  "document_numbers",
  "numbering",
];

function visibility(scope: ActivityScope): Where {
  if (scope.admin) {
    const OR: Where[] = [];
    if (scope.organizationId) OR.push({ organizationId: scope.organizationId });
    if (scope.platform) {
      OR.push({
        organizationId: null,
        propertyId: null,
        section: "auth",
        action: { in: [...authKinds.keys()] },
      });
    }
    return { OR };
  }
  return {
    organizationId: scope.organizationId,
    propertyId: { in: scope.propertyIds },
    section: {
      in: [
        "property", "room", "asset", "inventory", "tenant", "assignment",
        "contract", "occupant", "meter", "meter_reading", "billing", "invoice",
        "payment", "deposit", "expense", "notification", "report", "ledger",
      ],
    },
    NOT: [
      { section: { in: restrictedSections } },
      { section: { endsWith: "_settings" } },
      ...restrictedSections.map((section) => ({
        action: { startsWith: `${section}.` },
      })),
      { action: { contains: ".settings." } },
      { action: { endsWith: ".settings" } },
      { action: { contains: "_settings." } },
      { action: { startsWith: "contract.terms." } },
      { action: { contains: ".forms." } },
      { action: { startsWith: "inventory.choices." } },
      { action: { startsWith: "billing.automation." } },
      { action: { startsWith: "billing.policy." } },
    ],
  };
}

function kindOf(action: string): ActivityKind {
  const auth = authKinds.get(action);
  if (auth) return auth;
  const parts = action.split(".");
  if (parts.includes("export")) return "exported";
  switch (parts.at(-1)) {
    case "create":
    case "created":
    case "register":
    case "add":
    case "record":
    case "generate":
    case "move_in":
      return "created";
    case "void":
    case "voided":
    case "reverse":
    case "reversed":
    case "reversal":
      return "voided";
    case "archive":
    case "archived":
    case "delete":
    case "deactivate":
      return "archived";
    case "restore":
    case "restored":
    case "activate":
      return "restored";
    case "exported":
      return "exported";
    default:
      return "updated";
  }
}

// Tenant pages are addressed by room ID, so tenant records get no link.
const detailRoutes = new Map([
  ["room", "rooms"],
  ["property", "properties"],
  ["contract", "contracts"],
  ["invoice", "invoices"],
  ["inventory", "inventory"],
]);

/** Links for records that still exist in the viewer's scope, one query per type. */
async function recordLinks(db: Db, scope: ActivityScope, logs: ActivityLog[]) {
  const property: Prisma.PropertyWhereInput = {
    deletedAt: null,
    organizationId: scope.organizationId ?? "",
    ...(scope.admin ? {} : { id: { in: scope.propertyIds } }),
  };
  const existing = {
    room: (ids: string[]) =>
      db.room.findMany({
        where: { id: { in: ids }, floor: { property } },
        select: { id: true },
      }),
    property: (ids: string[]) =>
      db.property.findMany({
        where: { AND: [property, { id: { in: ids } }] },
        select: { id: true },
      }),
    contract: (ids: string[]) =>
      db.contract.findMany({
        where: { id: { in: ids }, room: { floor: { property } } },
        select: { id: true },
      }),
    invoice: (ids: string[]) =>
      db.invoice.findMany({
        where: {
          id: { in: ids },
          contract: { room: { floor: { property } } },
        },
        select: { id: true },
      }),
    inventory: (ids: string[]) =>
      db.inventoryItem.findMany({
        where: { id: { in: ids }, property },
        select: { id: true },
      }),
  };
  const links = new Map<string, string>();
  await Promise.all(
    Object.entries(existing).map(async ([type, find]) => {
      const ids = logs.flatMap((log) =>
        log.recordType === type && log.recordId ? [log.recordId] : [],
      );
      if (!ids.length) return;
      for (const { id } of await find(ids))
        links.set(
          `${type}:${id}`,
          `/${detailRoutes.get(type)}/${encodeURIComponent(id)}`,
        );
    }),
  );
  return links;
}

function fields(value: Prisma.JsonValue) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

function toRow(
  log: ActivityLog,
  scope: ActivityScope,
  links: Map<string, string>,
): ActivityRow {
  return {
    ...log,
    createdAt: log.createdAt.toISOString(),
    kind: kindOf(log.action),
    messageValues: fields(log.messageValues) ?? {},
    changes: fields(log.changes),
    ipAddress: scope.admin ? log.ipAddress : null,
    href: links.get(`${log.recordType}:${log.recordId}`) ?? null,
  };
}

const querySchema = paginationSchema.pick({ page: true }).extend({
  q: z.string().max(200).optional(),
  user: z.string().max(128).optional(),
  section: z.string().max(128).optional(),
  action: z.enum(activityKinds).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  important: z.enum(["1", "true", "on", "0", "false"]).optional(),
});

// Phnom Penh uses UTC+07 year-round. Use an exclusive end for inclusive date filters.
const dayMs = 86_400_000;
function midnight(day: string, offset = 0) {
  return new Date(Date.parse(`${day}T00:00:00+07:00`) + offset * dayMs);
}

function search(q: string): Where {
  const contains = q.replace(/[\\%_]/g, "\\$&");
  const text = { contains, mode: "insensitive" } as const;
  const references = [
    "tenantNumber",
    "roomNumber",
    "contractNumber",
    "invoiceNumber",
    "paymentNumber",
    "receiptNumber",
    "propertyCode",
  ];
  return {
    OR: [
      { userName: text },
      { action: text },
      { section: text },
      { recordType: text },
      { recordId: text },
      { reason: text },
      ...references.map((key) => ({
        messageValues: {
          path: [key],
          string_contains: contains,
          mode: "insensitive" as const,
        },
      })),
    ],
  };
}

export async function readActivity(
  db: Db,
  scope: ActivityScope,
  params: URLSearchParams,
  all = false,
): Promise<ActivityPage> {
  if (all && !scope.admin) throw new AppError("FORBIDDEN");
  const input = Object.fromEntries(
    Array.from(params, ([key, value]) => [key, value.trim() || undefined]),
  );
  const parsed = querySchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const { q, user, section, action, from, to, important, page } = parsed.data;
  if (from && to && from > to) throw new AppError("INVALID_INPUT");

  const visible = visibility(scope);
  const filters: Where[] = [visible];
  if (q) filters.push(search(q));
  if (user) filters.push({ userId: user });
  if (section) filters.push({ section });
  if (important && !["0", "false"].includes(important))
    filters.push({ isImportant: true });
  if (from) filters.push({ createdAt: { gte: midnight(from) } });
  if (to) filters.push({ createdAt: { lt: midnight(to, 1) } });

  // Resolve kinds from scoped event codes before pagination, using the same mapping as detail.
  const events = await db.activityLog.groupBy({
    by: ["section", "action"],
    where: visible,
  });
  if (action) {
    const codes = events
      .filter((event) => kindOf(event.action) === action)
      .map((event) => event.action);
    filters.push({ action: { in: codes } });
  }
  const where = { AND: filters };
  const day = localDate();
  const todayRange = { gte: midnight(day), lt: midnight(day, 1) };
  const lastSeven = { gte: midnight(day, -6), lt: todayRange.lt };
  const count = (condition: Where) =>
    db.activityLog.count({ where: { AND: [visible, condition] } });
  const [logs, total, today, week, importantCount, failed, actors] =
    await Promise.all([
      db.activityLog.findMany({
        where,
        orderBy: newest,
        ...(all ? {} : { skip: (page - 1) * pageSize, take: pageSize }),
      }),
      db.activityLog.count({ where }),
      count({ createdAt: todayRange }),
      count({ createdAt: lastSeven }),
      count({ isImportant: true, createdAt: lastSeven }),
      count({ action: "auth.sign_in.failed", createdAt: todayRange }),
      db.activityLog.findMany({
        where: {
          AND: [visible, { userId: { not: null }, userName: { not: null } }],
        },
        select: { userId: true, userName: true },
        distinct: ["userId"],
        orderBy: newest,
      }),
    ]);
  // The CSV has no links, so skip the lookups for exports.
  const links = await recordLinks(db, scope, all ? [] : logs);
  return {
    rows: logs.map((log) => toRow(log, scope, links)),
    total,
    page,
    canExport: scope.admin,
    stats: { today, week, important: importantCount, failed },
    users: actors
      .flatMap(({ userId, userName }) =>
        userId && userName ? [{ id: userId, name: userName }] : [],
      )
      .sort((a, b) => a.name.localeCompare(b.name)),
    sections: [...new Set(events.map((event) => event.section))].sort(),
  };
}

export async function readActivityDetail(
  db: Db,
  scope: ActivityScope,
  id: string,
): Promise<ActivityRow> {
  const log = await db.activityLog.findFirst({
    where: { AND: [visibility(scope), { id }] },
  });
  if (!log) throw new AppError("NOT_FOUND");
  return toRow(log, scope, await recordLinks(db, scope, [log]));
}
