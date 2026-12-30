import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../errors/app-error";
import { requireAuth } from "../../guards/require-auth";
import { loadAdminActor } from "../users/user.repository";
import { getActivityLogsCsv } from "./activity.controller";

// Exercise the real filters, serializer and audit policy without a database.
const db = vi.hoisted(() => {
  const tx = {
    user: { findUniqueOrThrow: vi.fn() },
    activityLog: { create: vi.fn() },
  };
  return {
    activityLog: { groupBy: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    $transaction: vi.fn((write: (client: typeof tx) => Promise<void>) => write(tx)),
    tx,
  };
});
vi.mock("../../database/prisma", () => ({ prisma: db }));
vi.mock("../../guards/require-auth", () => ({ requireAuth: vi.fn() }));
vi.mock("../users/user.repository", () => ({ loadAdminActor: vi.fn() }));

const principal = {
  userId: "actor",
  organizationId: "org",
  ownsOrganization: true,
  memberships: new Map(),
};
const event = {
  createdAt: new Date("2026-12-31T17:03:04Z"),
  userName: 'សុខ, "A"\r\nB',
  action: "tenant.create",
  section: "tenant",
  isImportant: true,
  recordId: "tenant-1",
  messageValues: { secret: "not-for-csv" },
};
const download = (query = "", cookie = "") =>
  getActivityLogsCsv(new Request(`https://example.test/api/v1/activity-logs/csv?${query}`, { headers: { cookie } }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireAuth).mockResolvedValue(principal);
  vi.mocked(loadAdminActor).mockResolvedValue({ ...principal, role: "owner" });
  db.activityLog.groupBy.mockResolvedValue([event]);
  db.activityLog.findMany.mockResolvedValue([]);
  db.activityLog.count.mockResolvedValue(0);
  db.tx.user.findUniqueOrThrow.mockResolvedValue({
    name: "Owner", roles: [], memberships: [],
    organizations: [{ organizationId: "org", role: "owner" }],
  });
});

describe("activity CSV", () => {
  it.each(["manager", "staff"] as const)("denies %s before validation or reads", async (role) => {
    vi.mocked(requireAuth).mockResolvedValue({ ...principal, ownsOrganization: false, memberships: new Map([["p", role]]) });
    vi.mocked(loadAdminActor).mockResolvedValue({ ...principal, role });
    expect((await download("locale=bad&admin=true")).status).toBe(403);
    expect(db.activityLog.groupBy).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("exports every filtered row in scope, then audits only the count", async () => {
    db.activityLog.findMany.mockResolvedValueOnce(Array.from({ length: 26 }, (_, i) => ({ ...event, id: `log-${i}` })));
    const response = await download("page=2&q=needle&action=created&user=u&section=tenant&important=true&from=2027-01-01&to=2027-01-01&locale=en");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; .*\.csv"$/);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const [query] = db.activityLog.findMany.mock.calls[0];
    expect(query).not.toHaveProperty("skip");
    expect(query).not.toHaveProperty("take");
    expect(query.where.AND).toEqual(expect.arrayContaining([
      { OR: [{ organizationId: "org" }] },
      { OR: expect.arrayContaining([{ userName: { contains: "needle", mode: "insensitive" } }]) },
      { userId: "u" }, { section: "tenant" }, { isImportant: true },
      { action: { in: ["tenant.create"] } },
      { createdAt: { gte: new Date("2026-12-31T17:00:00Z") } },
      { createdAt: { lt: new Date("2027-01-01T17:00:00Z") } },
    ]));
    const csv = Buffer.from(await response.arrayBuffer()).toString("utf8");
    expect(csv).toMatch(/^\uFEFFTime/);
    expect(csv).toContain("01/01/2027 00:03");
    expect(csv).toContain('"សុខ, ""A""\r\nB"');
    expect(csv.match(/,Created,/g)).toHaveLength(26);
    expect(csv).not.toContain("not-for-csv");
    expect(db.activityLog.findMany).toHaveBeenCalledBefore(db.$transaction);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.tx.activityLog.create).toHaveBeenCalledExactlyOnceWith({ data: expect.objectContaining({
      action: "activity.export", isImportant: true, organizationId: "org", userId: "actor", messageValues: { count: 26 },
    }) });
    expect(JSON.stringify(db.tx.activityLog.create.mock.calls)).not.toContain("needle");
  });

  it("uses the Khmer cookie for a platform admin and protects every formula trigger", async () => {
    vi.mocked(requireAuth).mockResolvedValue({ ...principal, ownsOrganization: false });
    vi.mocked(loadAdminActor).mockResolvedValue({ ...principal, role: "super_admin" });
    const names = ["=1", "  +1", "\t-1", " \n@x", "\u00a0=1"];
    db.activityLog.findMany.mockResolvedValueOnce(names.map(userName => ({ ...event, userName })));
    const csv = await (await download("", "locale=km")).text();
    expect(csv).toContain("ពេលវេលា");
    expect(csv).toContain("បានបង្កើត");
    for (const name of names) expect(csv).toContain(`'${name}`);
  });

  it.each(["locale=fr", "from=2027-01-02&to=2027-01-01"])("does not audit invalid input: %s", async query => {
    expect((await download(query)).status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("withholds the attachment if the separate audit write fails", async () => {
    db.tx.activityLog.create.mockRejectedValueOnce(new AppError("FORBIDDEN"));
    const response = await download();
    expect(response.status).toBe(403);
    expect(response.headers.has("content-disposition")).toBe(false);
  });
});
