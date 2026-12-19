import { describe, expect, it } from "vitest";
import { checkPassword, parseOwnerArgs } from "../../../prisma/owner-input";

describe("owner setup input", () => {
  it("normalizes email and keeps the phone's leading zero", () => {
    const result = parseOwnerArgs([
      "--email",
      " Owner@Example.TEST ",
      "--phone",
      "088 244-6786",
    ]);
    expect(result).toEqual({
      data: { email: "owner@example.test", phone: "0882446786" },
    });
  });

  it("accepts +855 numbers", () => {
    const result = parseOwnerArgs([
      "--email",
      "a@example.test",
      "--phone",
      "+85512345678",
    ]);
    expect(result).toEqual({
      data: { email: "a@example.test", phone: "+85512345678" },
    });
  });

  it("rejects bad phones, missing values and unknown options", () => {
    for (const argv of [
      ["--email", "a@example.test", "--phone", "12345"],
      ["--email", "a@example.test"],
      ["--email", "not-an-email", "--phone", "012345678"],
      ["--password", "x"],
    ])
      expect("error" in parseOwnerArgs(argv)).toBe(true);
  });

  it("requires matching passwords of 6 to 128 characters", () => {
    expect(checkPassword("synthetic-password-1", "synthetic-password-2")).toBe(
      "Passwords do not match",
    );
    expect(checkPassword("short", "short")).toMatch(/6 to 128/);
    expect(checkPassword("x".repeat(129), "x".repeat(129))).toMatch(/6 to 128/);
    expect(checkPassword("synthetic-password-1", "synthetic-password-1")).toBe(
      null,
    );
    expect(checkPassword("abc123", "abc123")).toBe(null);
  });
});
