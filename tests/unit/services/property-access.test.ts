import { expect, test } from "vitest";
import type { Principal } from "@/backend/auth/roles";
import { requirePropertyAccess } from "@/backend/guards/require-property-access";

const owner: Principal = { role: "owner", propertyId: "property-a" };

test("the property guard allows access within the assigned property", () => {
  expect(() => requirePropertyAccess(owner, "property-a")).not.toThrow();
});

test("the property guard denies another property even for an owner", () => {
  expect(() => requirePropertyAccess(owner, "property-b")).toThrow(
    expect.objectContaining({ code: "FORBIDDEN" }),
  );
});
