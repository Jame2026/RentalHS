import { describe, expect, it } from "vitest";
import {
  assignableRoles,
  canChangeStatus,
  canEditUser,
  canOpenUsers,
  checkUserChange,
  highestRole,
  type AdminActor,
  type ManagedUser,
} from "@/backend/modules/users/user.policy";
import { normalizeIp, trustProxySetting } from "@/backend/lib/client-ip";
import { userListQuerySchema } from "@/shared/schemas/user-admin.schema";
import { formatDateTime } from "@/shared/utils/date";

const actor = (role: AdminActor["role"], userId = "me"): AdminActor => ({
  userId,
  organizationId: "org",
  role,
});
const user = (
  role: ManagedUser["role"],
  id = "them",
  extra: Partial<ManagedUser> = {},
): ManagedUser => ({
  id,
  role,
  active: true,
  organizationOwner: false,
  otherOrganization: false,
  ...extra,
});
const code = (run: () => void) => {
  try {
    run();
    return "OK";
  } catch (error) {
    return (error as { code?: string }).code;
  }
};

describe("user administration rules", () => {
  it("lets only Super Admins and owners open the page", () => {
    expect(canOpenUsers(actor("super_admin"))).toBe(true);
    expect(canOpenUsers(actor("owner"))).toBe(true);
    expect(canOpenUsers(actor("manager"))).toBe(false);
    expect(canOpenUsers(actor("staff"))).toBe(false);
    expect(canOpenUsers(actor(null))).toBe(false);
  });

  it("gives out roles up to the administrator's own", () => {
    expect(assignableRoles(actor("super_admin"))).toEqual([
      "super_admin",
      "owner",
      "manager",
      "staff",
    ]);
    expect(assignableRoles(actor("owner"))).toEqual([
      "owner",
      "manager",
      "staff",
    ]);
    expect(assignableRoles(actor("manager"))).toEqual([]);
    expect(
      assignableRoles({
        userId: "me",
        organizationId: null,
        role: "super_admin",
      }),
    ).toEqual(["super_admin"]);
  });

  it("blocks self-deactivation and changing one's own role", () => {
    const me = actor("owner");
    const self = user("owner", "me");
    expect(canChangeStatus(me, self)).toBe(false);
    expect(code(() => checkUserChange(me, self, { active: false }, 1))).toBe(
      "FORBIDDEN",
    );
    expect(code(() => checkUserChange(me, self, { role: "staff" }, 1))).toBe(
      "FORBIDDEN",
    );
    // Editing one's own profile without a role change is fine.
    expect(code(() => checkUserChange(me, self, { role: "owner" }, 1))).toBe(
      "OK",
    );
  });

  it("lets only a Super Admin edit a Super Admin", () => {
    const target = user("super_admin");
    expect(canEditUser(actor("owner"), target)).toBe(false);
    expect(code(() => checkUserChange(actor("owner"), target, {}, 2))).toBe(
      "FORBIDDEN",
    );
    expect(
      code(() =>
        checkUserChange(
          actor("owner"),
          user("staff"),
          { role: "super_admin" },
          2,
        ),
      ),
    ).toBe("FORBIDDEN");
    expect(canEditUser(actor("super_admin"), target)).toBe(true);
  });

  it("lets an account without a role stay that way when edited", () => {
    const admin = actor("super_admin");
    const change = (target: ManagedUser, role: ManagedUser["role"]) =>
      code(() => checkUserChange(admin, target, { role }, 2));
    expect(change(user(null), null)).toBe("OK");
    expect(change(user(null), "staff")).toBe("OK");
    expect(change(user("staff"), null)).toBe("FORBIDDEN");
    const outside = user(null, "them", { otherOrganization: true });
    expect(change(outside, null)).toBe("OK");
    expect(change(outside, "staff")).toBe("FORBIDDEN");
  });

  it("keeps the role of another organization's owner", () => {
    const admin = actor("super_admin");
    const target = user("owner", "them", { otherOrganization: true });
    const change = (role: ManagedUser["role"]) =>
      code(() => checkUserChange(admin, target, { role }, 2));
    expect(canEditUser(admin, target)).toBe(true);
    expect(canChangeStatus(admin, target)).toBe(true);
    expect(change("owner")).toBe("OK");
    expect(change("staff")).toBe("FORBIDDEN");
    expect(change("super_admin")).toBe("FORBIDDEN");
  });

  it("protects the last active Super Admin", () => {
    const admin = actor("super_admin");
    const target = user("super_admin");
    expect(
      code(() => checkUserChange(admin, target, { active: false }, 1)),
    ).toBe("CONFLICT");
    expect(
      code(() => checkUserChange(admin, target, { role: "owner" }, 1)),
    ).toBe("CONFLICT");
    expect(
      code(() => checkUserChange(admin, target, { active: false }, 2)),
    ).toBe("OK");
  });

  it("keeps the organization's account holder out of a co-owner's reach", () => {
    const holder = user("owner", "holder", { organizationOwner: true });
    expect(canEditUser(actor("owner"), holder)).toBe(false);
    expect(canEditUser(actor("owner", "holder"), holder)).toBe(true);
    expect(canEditUser(actor("super_admin"), holder)).toBe(true);
  });

  it("ranks roles", () => {
    expect(highestRole(["staff", "owner", "manager"])).toBe("owner");
    expect(highestRole(["owner", "super_admin"])).toBe("super_admin");
    expect(highestRole(["tenant"])).toBeNull();
  });
});

describe("login IP", () => {
  it("stores IPv4 and IPv6, unwraps mapped IPv4 and refuses the rest", () => {
    expect(normalizeIp("203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp("2001:DB8::1")).toBe("2001:db8::1");
    expect(normalizeIp("fe80::1%eth0")).toBe("fe80::1");
    expect(normalizeIp("not an ip")).toBeNull();
    expect(normalizeIp("")).toBeNull();
    expect(normalizeIp(undefined)).toBeNull();
  });

  it("trusts only a local proxy unless configured", () => {
    expect(trustProxySetting(undefined)).toBe("loopback");
    expect(trustProxySetting("2")).toBe(2);
    expect(trustProxySetting("10.0.0.0/8")).toBe("10.0.0.0/8");
    expect(trustProxySetting("false")).toBe(false);
  });
});

describe("list query", () => {
  it("defaults to the first page A–Z with 10 rows", () => {
    expect(userListQuerySchema.parse({})).toEqual({
      sort: "name",
      dir: "asc",
      page: 1,
      size: 10,
    });
  });

  it("keeps valid filters and drops invalid ones", () => {
    expect(
      userListQuerySchema.parse({
        q: "  dara ",
        role: "manager",
        status: "inactive",
        login: "7d",
        sort: "lastLogin",
        dir: "desc",
        page: "3",
        size: "25",
      }),
    ).toEqual({
      q: "dara",
      role: "manager",
      status: "inactive",
      login: "7d",
      sort: "lastLogin",
      dir: "desc",
      page: 3,
      size: 25,
    });
    expect(
      userListQuerySchema.parse({
        role: "root",
        status: "deleted",
        login: "1y",
        sort: "password_hash",
        dir: "up",
        page: "-1",
        size: "1000",
      }),
    ).toEqual({ sort: "name", dir: "asc", page: 1, size: 10 });
  });
});

describe("date and time", () => {
  it("shows DD/MM/YYYY HH:mm in Phnom Penh time", () => {
    expect(formatDateTime("2026-12-22T09:35:00Z")).toBe("22/12/2026 16:35");
    expect(formatDateTime("2026-12-31T17:05:00Z")).toBe("01/01/2027 00:05");
  });
});
