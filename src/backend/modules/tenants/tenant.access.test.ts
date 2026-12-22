import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Principal } from "../../auth/roles";
import type { TenantUpdate } from "./tenant.types";

// G03 acceptance at the HTTP adapter: Manager A cannot read, change or export
// a tenant from property B. Rooms live in memory with their property.
type Room = {
  id: string;
  unit: string;
  rent: number;
  tenant: string;
  propertyId: string;
};
const state = vi.hoisted(() => ({
  actor: null as Principal | null,
  rooms: [] as Room[],
}));

vi.mock("../../guards/require-auth", async () => {
  const { AppError } = await import("../../errors/app-error");
  return {
    requireAuth: async () => {
      if (!state.actor) throw new AppError("UNAUTHENTICATED");
      return state.actor;
    },
  };
});

vi.mock("../rooms/room.repository", () => {
  const visible = (id: string, propertyIds: readonly string[]) =>
    state.rooms.find((r) => r.id === id && propertyIds.includes(r.propertyId));
  const row = ({ id, unit, rent, tenant }: Room) => ({
    id,
    unit,
    rent,
    tenant,
  });
  return {
    rentals: {
      list: async (propertyIds: readonly string[]) =>
        state.rooms.filter((r) => propertyIds.includes(r.propertyId)).map(row),
      find: async (id: string, propertyIds: readonly string[]) => {
        const room = visible(id, propertyIds);
        return room ? row(room) : null;
      },
      changeTenant: async (
        { where, data }: TenantUpdate,
        propertyIds: readonly string[],
      ) => {
        const room = visible(where.id, propertyIds);
        if (room?.tenant !== where.tenant) return 0;
        room.tenant = data.tenant;
        return 1;
      },
    },
  };
});

vi.mock("../../templates/invoice/render", () => ({
  renderInvoice: async () => new Uint8Array([37, 80, 68, 70]),
}));

const { getTenant, listTenants, patchTenant, removeTenant, createTenant } =
  await import("./tenant.controller");
const { generateInvoice } = await import("../invoices");

const managerA: Principal = {
  userId: "manager-a",
  organizationId: "org",
  ownsOrganization: false,
  memberships: new Map([["property-a", "manager"]]),
};
const json = (body: unknown, method = "POST") =>
  new Request("http://localhost/", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const tenantOf = (id: string) => state.rooms.find((r) => r.id === id)?.tenant;

beforeEach(() => {
  state.actor = managerA;
  state.rooms = [
    {
      id: "a1",
      unit: "A-1",
      rent: 100,
      tenant: "Dara",
      propertyId: "property-a",
    },
    {
      id: "b1",
      unit: "B-1",
      rent: 200,
      tenant: "Vanna",
      propertyId: "property-b",
    },
    { id: "b2", unit: "B-2", rent: 200, tenant: "", propertyId: "property-b" },
  ];
});

describe("G03 · Manager A and property B", () => {
  it("lists and reads only property A tenants", async () => {
    const list = await (await listTenants()).json();
    expect(list.map((r: { id: string }) => r.id)).toEqual(["a1"]);
    expect(
      (await getTenant(new Request("http://localhost/"), context("a1"))).status,
    ).toBe(200);
    expect(
      (await getTenant(new Request("http://localhost/"), context("b1"))).status,
    ).toBe(404);
  });

  it("cannot change, remove or assign a property B tenant", async () => {
    const patch = json({ previous: "Vanna", tenant: "Changed" }, "PATCH");
    expect((await patchTenant(patch, context("b1"))).status).toBe(404);
    const remove = json({ previous: "Vanna" }, "DELETE");
    expect((await removeTenant(remove, context("b1"))).status).toBe(404);
    const assign = json({ id: "b2", tenant: "Intruder" });
    expect((await createTenant(assign)).status).toBe(404);
    expect(tenantOf("b1")).toBe("Vanna");
    expect(tenantOf("b2")).toBe("");
  });

  it("can still change a property A tenant", async () => {
    const patch = json({ previous: "Dara", tenant: "Dara S" }, "PATCH");
    expect((await patchTenant(patch, context("a1"))).status).toBe(204);
    expect(tenantOf("a1")).toBe("Dara S");
  });

  it("cannot export a property B tenant on an invoice PDF", async () => {
    expect((await generateInvoice(json({ id: "b1" }))).status).toBe(404);
    const own = await generateInvoice(json({ id: "a1" }));
    expect(own.status).toBe(200);
    expect(own.headers.get("content-type")).toBe("application/pdf");
  });
});

describe("G03 · denied and signed-out callers", () => {
  it("denies staff invoice export with 403", async () => {
    state.actor = {
      userId: "staff-a",
      organizationId: "org",
      ownsOrganization: false,
      memberships: new Map([["property-a", "staff"]]),
    };
    expect((await generateInvoice(json({ id: "a1" }))).status).toBe(403);
  });

  it("denies a user without memberships with 403", async () => {
    state.actor = {
      userId: "nobody",
      organizationId: null,
      ownsOrganization: false,
      memberships: new Map(),
    };
    expect((await listTenants()).status).toBe(403);
    expect(
      (await getTenant(new Request("http://localhost/"), context("a1"))).status,
    ).toBe(403);
  });

  it("returns 401 before reading the body when signed out", async () => {
    state.actor = null;
    const notJson = new Request("http://localhost/", {
      method: "POST",
      body: "x",
    });
    expect((await generateInvoice(notJson)).status).toBe(401);
    expect((await patchTenant(notJson, context("a1"))).status).toBe(401);
  });
});
