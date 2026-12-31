import { describe, expect, it } from "vitest";
import { geocodedAddress } from "../../src/frontend/features/properties/components/geocodedAddress";

const part = (long_name: string, type: string) => ({
  long_name,
  types: [type],
});

describe("geocodedAddress", () => {
  const results = [
    {
      address_components: [
        part("291", "route"),
        part("Sangkat Ou Baek K'am", "sublocality_level_1"),
        part("Khan Saensokh", "administrative_area_level_2"),
        part("Phnom Penh", "administrative_area_level_1"),
      ],
    },
    {
      address_components: [part("ខណ្ឌ សែនសុខ", "administrative_area_level_2")],
    },
  ];

  it("matches the lists, using the Khmer name when spellings differ", () => {
    expect(geocodedAddress(results, "en")).toEqual({
      street: "291",
      houseNo: "",
      road: "291",
      province: "Phnom Penh",
      district: "Sen Sok",
      commune: "Ou Baek K'am",
    });
    expect(geocodedAddress(results, "km").district).toBe("សែនសុខ");
  });

  it("finds no province outside the lists", () => {
    const abroad = [
      {
        address_components: [part("Bangkok", "administrative_area_level_1")],
      },
    ];
    expect(geocodedAddress(abroad, "en").province).toBe("");
  });
});
