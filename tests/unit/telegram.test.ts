import { describe, expect, it } from "vitest";
import { parseTelegram, telegramLink } from "../../src/shared/utils/telegram";

describe("owner telegram", () => {
  it("reads a username in the usual ways", () => {
    for (const value of ["sok_sophal", "@sok_sophal", "https://t.me/sok_sophal"])
      expect(parseTelegram(value)).toBe("sok_sophal");
    expect(telegramLink("sok_sophal")).toBe("https://t.me/sok_sophal");
  });

  it("types the room into the chat of a username", () => {
    expect(telegramLink("sok_sophal", "Room 1 & 2")).toBe(
      "https://t.me/sok_sophal?text=Room%201%20%26%202",
    );
  });

  it("reads a numeric ID", () => {
    expect(telegramLink("123456789")).toBe("tg://user?id=123456789");
  });

  it("refuses both at once, phone numbers and other links", () => {
    for (const value of [
      "@sok_sophal 123456789",
      "012345678",
      "https://example.com/sok",
      "javascript:alert(1)",
    ])
      expect(parseTelegram(value)).toBeNull();
  });
});
