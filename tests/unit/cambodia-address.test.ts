import { describe, expect, it } from "vitest";
import {
  formatCambodiaAddress,
  parseCambodiaAddress,
} from "../../src/shared/constants/cambodia-address";

const empty = {
  houseNo: "",
  street: "",
  village: "",
  district: "",
  province: "",
};

describe("parseCambodiaAddress", () => {
  const km =
    "ផ្ទះលេខ 613 ផ្លូវ 291 ភូមិអូរបែកក្អម ស្រុក/ខណ្ឌសែនសុខ រាជធានីភ្នំពេញ";

  it("reads a saved Khmer address back into its parts", () => {
    const parts = parseCambodiaAddress(km, "km");
    expect(parts).toEqual({
      houseNo: "613",
      street: "291",
      village: "អូរបែកក្អម",
      district: "សែនសុខ",
      province: "រាជធានីភ្នំពេញ",
    });
    expect(formatCambodiaAddress(parts, "km")).toBe(km);
  });

  it("names the places in the current language", () => {
    expect(parseCambodiaAddress(km, "en")).toMatchObject({
      village: "Ou Baek K'am",
      district: "Sen Sok",
      province: "Phnom Penh",
    });
  });

  it("round trips an English address with missing parts", () => {
    const text = "St. 291, Sen Sok, Phnom Penh";
    const parts = parseCambodiaAddress(text, "en");
    expect(formatCambodiaAddress(parts, "en")).toBe(text);
  });

  it("leaves free text alone", () => {
    expect(parseCambodiaAddress("Near the old market", "en")).toEqual(empty);
    expect(parseCambodiaAddress("ជិតផ្សារ", "km")).toEqual(empty);
  });
});
