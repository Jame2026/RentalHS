import { describe, expect, test } from "vitest";
import { authorize, permittedProperties } from "@/backend/auth/authorize";
import type { Principal, PropertyRole } from "@/backend/auth/roles";
import {
  isPropertyRole,
  permissionCodes,
  rolePermissions,
} from "@/shared/constants/permissions";

const actor = (entries: [string, PropertyRole][]): Principal => ({
  userId: "user",
  organizationId: "org",
  ownsOrganization: false,
  memberships: new Map(entries),
});

describe("property authorization", () => {
  const managerA = actor([["property-a", "manager"]]);

  test("a manager acts only within the assigned property", () => {
    expect(authorize(managerA, "tenants:read", "property-a")).toBe(true);
    expect(authorize(managerA, "tenants:update", "property-a")).toBe(true);
    for (const permission of permissionCodes)
      expect(authorize(managerA, permission, "property-b")).toBe(false);
  });

  test("staff handle intake but cannot generate invoices", () => {
    const staff = actor([["property-a", "staff"]]);
    expect(authorize(staff, "tenants:update", "property-a")).toBe(true);
    expect(authorize(staff, "rooms:create", "property-a")).toBe(false);
    expect(authorize(staff, "invoices:generate", "property-a")).toBe(false);
  });

  test("managers edit properties, but only owners create or archive them", () => {
    expect(authorize(managerA, "properties:update", "property-a")).toBe(true);
    expect(authorize(managerA, "properties:manage", "property-a")).toBe(false);
    const staff = actor([["property-a", "staff"]]);
    expect(authorize(staff, "properties:read", "property-a")).toBe(true);
    expect(authorize(staff, "properties:update", "property-a")).toBe(false);
  });

  test("an owner holds every permission, but only in owned properties", () => {
    const owner = actor([["property-a", "owner"]]);
    for (const permission of permissionCodes) {
      expect(authorize(owner, permission, "property-a")).toBe(true);
      expect(authorize(owner, permission, "property-b")).toBe(false);
    }
  });

  test("a user without memberships is denied everywhere", () => {
    const nobody = actor([]);
    expect(authorize(nobody, "rooms:read", "property-a")).toBe(false);
    expect(permittedProperties(nobody, "rooms:read")).toEqual([]);
  });

  test("permitted properties follow each membership's role", () => {
    const mixed = actor([
      ["property-c", "staff"],
      ["property-a", "manager"],
    ]);
    expect(permittedProperties(mixed, "tenants:read")).toEqual([
      "property-a",
      "property-c",
    ]);
    expect(permittedProperties(mixed, "invoices:generate")).toEqual([
      "property-a",
    ]);
  });

  test("every role grant names a known permission", () => {
    for (const grants of Object.values(rolePermissions))
      for (const permission of grants)
        expect(permissionCodes).toContain(permission);
    expect(isPropertyRole("manager")).toBe(true);
    expect(isPropertyRole("super_admin")).toBe(false);
  });
});
