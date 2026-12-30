import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  initialInvoiceSettings,
  newInvoiceTemplate,
  type InvoiceSettings,
} from "@/shared/schemas/invoice-settings";
import { requireAuth } from "../../guards/require-auth";
import {
  getInvoiceSettings,
  getInvoiceSettingsProperties,
  patchInvoiceSettings,
  postInvoiceSettingsPreview,
} from "./controller";

// Exercise the real billing policy and repository without opening a connection.
const { db, activity, preview } = vi.hoisted(() => {
  const tx = {
    setting: { findUnique: vi.fn(), createMany: vi.fn(), updateMany: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  return {
    db: {
      ...tx,
      property: { findMany: vi.fn() },
      $transaction: vi.fn(
        (run: (client: typeof tx) => Promise<InvoiceSettings>) => run(tx),
      ),
    },
    activity: vi.fn(),
    preview: vi.fn(() => Response.json({ html: "sample" })),
  };
});
vi.mock("../../database/prisma", () => ({ prisma: db }));
vi.mock("../../config/application", () => ({ application: { demo: false } }));
vi.mock("../../guards/require-auth", () => ({ requireAuth: vi.fn() }));
vi.mock("../audit-logs/activity.service", () => ({ logActivity: activity }));
vi.mock("../invoices/invoice-preview", () => ({ previewInvoice: preview }));

const property = { id: "a", name: "House A" };
const key = "invoice-settings:a";
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const template = {
  ...newInvoiceTemplate("monthly", "rent", "Private template"),
  payment: "custom" as const,
  accountNumber: "fixture-account",
  notes: "private notes",
  qr: png,
};
const catalog = { version: 0, templates: [template] };
const rows = new Map<string, InvoiceSettings>();
const { findUnique, createMany, updateMany } = db.setting;

beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  vi.mocked(requireAuth).mockResolvedValue({
    userId: "actor",
    organizationId: null,
    ownsOrganization: false,
    memberships: new Map([
      ["a", "owner"],
      ["b", "manager"],
    ] as const),
  });
  db.property.findMany.mockResolvedValue([property]);
  findUnique.mockImplementation(({ where }) =>
    rows.has(where.key)
      ? { value: structuredClone(rows.get(where.key)) }
      : null,
  );
  createMany.mockImplementation(({ data: [row] }) => {
    if (rows.has(row.key)) return { count: 0 };
    rows.set(row.key, structuredClone(row.value));
    return { count: 1 };
  });
  updateMany.mockImplementation(({ where, data }) => {
    if (rows.get(where.key)?.version !== where.value.equals)
      return { count: 0 };
    rows.set(where.key, structuredClone(data.value));
    return { count: 1 };
  });
});

function request(method: "GET" | "PATCH" | "POST", body?: unknown, id = "a") {
  const req = new Request(`https://example.test/invoice-settings/${id}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const handler = {
    GET: getInvoiceSettings,
    PATCH: patchInvoiceSettings,
    POST: postInvoiceSettingsPreview,
  }[method];
  return handler(req, { params: Promise.resolve({ id }) });
}

async function check(response: Response, status: number, body: unknown) {
  expect(response.status).toBe(status);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.json()).toEqual(body);
}
function expectNoAudit() {
  expect(activity).not.toHaveBeenCalled();
  expect(db.auditLog.create).not.toHaveBeenCalled();
}

describe("invoice settings scope", () => {
  it("lists only active configurable properties and allows reading and previewing", async () => {
    await check(await getInvoiceSettingsProperties(), 200, {
      properties: [property],
      sample: false,
    });
    expect(db.property.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ["a"] }, archivedAt: null },
      }),
    );
    await check(await request("GET"), 200, initialInvoiceSettings);
    await check(await request("POST", { template, format: "html" }), 200, {
      html: "sample",
    });
    expect(preview).toHaveBeenCalledWith("a", template, "html");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("forbids an actor with no configuration grants", async () => {
    vi.mocked(requireAuth).mockResolvedValueOnce({
      userId: "manager",
      organizationId: null,
      ownsOrganization: false,
      memberships: new Map([["b", "manager"]] as const),
    });
    await check(await getInvoiceSettingsProperties(), 403, {
      error: "FORBIDDEN",
    });
    expect(db.property.findMany).not.toHaveBeenCalled();
  });

  it.each(["GET", "PATCH", "POST"] as const)(
    "hides a manager-only property on %s",
    async (method) => {
      await check(
        await request(
          method,
          method === "POST"
            ? { template, format: "html" }
            : method === "PATCH"
              ? catalog
              : undefined,
          "b",
        ),
        404,
        { error: "NOT_FOUND" },
      );
      expect(findUnique).not.toHaveBeenCalled();
      expect(db.$transaction).not.toHaveBeenCalled();
      expect(preview).not.toHaveBeenCalled();
    },
  );

  it("rejects an archived property even with a grant", async () => {
    db.property.findMany.mockResolvedValueOnce([]);
    await check(await request("PATCH", catalog), 404, { error: "NOT_FOUND" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("invoice settings persistence", () => {
  it("does not write, bump or audit unchanged defaults or saved settings", async () => {
    await check(
      await request("PATCH", initialInvoiceSettings),
      200,
      initialInvoiceSettings,
    );
    const saved = { ...catalog, version: 2 };
    rows.set(key, saved);
    await check(await request("PATCH", saved), 200, saved);
    expect(createMany).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
    expectNoAudit();
  });

  it("reloads created and updated catalogs and logs only revision metadata", async () => {
    const first = { ...catalog, version: 1 };
    await check(await request("PATCH", catalog), 200, first);
    expect(createMany).toHaveBeenCalledWith({
      data: [{ key, value: first }],
      skipDuplicates: true,
    });
    await check(await request("GET"), 200, first);
    const second = {
      version: 2,
      templates: [{ ...template, notes: "revised private notes" }],
    };
    await check(await request("PATCH", { ...second, version: 1 }), 200, second);
    expect(updateMany).toHaveBeenCalledWith({
      where: { key, value: { path: ["version"], equals: 1 } },
      data: { value: second },
    });
    await check(await request("GET"), 200, second);
    const action = "invoice.settings.update";
    expect(activity).toHaveBeenCalledTimes(2);
    expect(db.auditLog.create).toHaveBeenCalledTimes(2);
    for (const version of [1, 2]) {
      expect(activity).toHaveBeenNthCalledWith(version, expect.anything(), {
        actorId: "actor",
        propertyId: "a",
        recordId: key,
        action,
        before: { templates: version - 1 },
        after: { templates: version },
        messageValues: { count: 1 },
      });
      expect(db.auditLog.create).toHaveBeenNthCalledWith(version, {
        data: {
          userId: "actor",
          action,
          entity: "setting",
          entityId: key,
          metadata: { version, count: 1 },
        },
      });
    }
  });

  it("rejects stale versions even for identical templates", async () => {
    rows.set(key, { ...catalog, version: 1 });
    await check(await request("PATCH", catalog), 409, { error: "CONFLICT" });
    expect(createMany).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
    expectNoAudit();
  });

  it.each([0, 1])(
    "returns conflict when a concurrent write wins at version %i",
    async (version) => {
      if (version) rows.set(key, { ...initialInvoiceSettings, version });
      const write = version ? updateMany : createMany;
      write.mockResolvedValueOnce({ count: 0 });
      await check(await request("PATCH", { ...catalog, version }), 409, {
        error: "CONFLICT",
      });
      expect(write).toHaveBeenCalledOnce();
      expectNoAudit();
    },
  );
});

describe("invoice image validation", () => {
  it.each([
    ["unknown signature", { logo: "data:image/png;base64,AAAA" }],
    ["mismatched MIME", { qr: png.replace("image/png", "image/jpeg") }],
    ["noncanonical base64", { qr: png.slice(0, -1) }],
  ] as const)("rejects %s before saving or rendering", async (_, changes) => {
    const invalid = { ...template, ...changes };
    await check(
      await request("PATCH", { version: 0, templates: [invalid] }),
      400,
      { error: "INVALID_INPUT" },
    );
    await check(
      await request("POST", { template: invalid, format: "html" }),
      400,
      { error: "INVALID_INPUT" },
    );
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(preview).not.toHaveBeenCalled();
    expectNoAudit();
  });
});
