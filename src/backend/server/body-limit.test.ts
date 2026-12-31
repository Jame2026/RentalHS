import { describe, expect, it } from "vitest";
import { bodyLimit, limitBody } from "./body-limit";

const read = (text: string, limit: number) =>
  new Response(limitBody(new Response(text).body!, limit)).text();

describe("request body limit", () => {
  it("is smallest for public inquiries, however the path is written", () => {
    for (const path of [
      "/api/v1/public/listings/r/inquiries",
      "/api/v1/public/listings/r/inquiries/",
      "/API/v1/Public/Listings/r/Inquiries",
    ])
      expect(bodyLimit(path)).toBe(16 * 1024);
  });

  it("stays small on other routes anyone can post to", () => {
    for (const path of [
      "/api/auth/callback/credentials",
      "/api/v1/auth/register",
    ])
      expect(bodyLimit(path)).toBe(64 * 1024);
    expect(bodyLimit("/api/v1/properties/p/documents")).toBeGreaterThan(
      10 * 1024 * 1024,
    );
  });

  it("passes a body within the limit and stops a larger one", async () => {
    expect(await read("x".repeat(10), 10)).toBe("x".repeat(10));
    await expect(read("x".repeat(11), 10)).rejects.toThrow();
  });

  it("counts bytes, not characters", async () => {
    // Each Khmer letter takes three bytes.
    const inquiry = bodyLimit("/api/v1/public/listings/r/inquiries");
    await expect(read("ក".repeat(6000), inquiry)).rejects.toThrow();
  });
});
