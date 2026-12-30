import { describe, expect, it } from "vitest";
import { agreementFieldKeys } from "@/shared/types/agreement.types";
import {
  buildAgreementFieldValues,
  calculateAgreementStatus,
  findMissingAgreementFields,
  findUnknownAgreementFields,
  formatAgreementDate,
  renderAgreementParts,
} from "@/shared/utils/agreement-template";

describe("formatAgreementDate", () => {
  it("formats YYYY-MM-DD with Khmer digits and Khmer month name", () => {
    expect(formatAgreementDate("2026-01-05")).toBe("៥ មករា ២០២៦");
    expect(formatAgreementDate("2026-11-24")).toBe("២៤ វិច្ឆិកា ២០២៦");
  });

  it("returns empty string for invalid or missing dates", () => {
    expect(formatAgreementDate(null)).toBe("");
    expect(formatAgreementDate("")).toBe("");
    expect(formatAgreementDate("not-a-date")).toBe("");
  });

  it("formats dates and values in English when language is 'en'", () => {
    expect(formatAgreementDate("2026-01-05", "en")).toBe("5 January 2026");
    const values = buildAgreementFieldValues(
      {
        rent: 150,
        startDate: "2026-03-01",
        dueDay: 5,
        room: "CR-001",
        tenant: { sex: "female", year: 1998 },
      },
      "en",
    );
    expect(values.rent).toBe("150");
    expect(values.start_date).toBe("1 March 2026");
    expect(values.due_day).toBe("5");
    expect(values.room).toBe("CR-001");
    expect(values.tenant_sex).toBe("Female");
    expect(values.tenant_year).toBe("1998");
  });
});

describe("buildAgreementFieldValues", () => {
  it("supports all 24 required fields, uses Khmer digits for numbers/dates, and keeps room codes unchanged", () => {
    const values = buildAgreementFieldValues({
      rent: 150,
      deposit: "150",
      startDate: "2026-03-01",
      minStayMonths: 6,
      dueDay: 5,
      lateFeePerDay: 2,
      cutoffDay: 15,
      electricityRate: "$0.25",
      waterRate: "2000៛",
      room: "CR-001",
      propertyAddress: "ផ្លូវ ១២៣ ភ្នំពេញ",
      tenant: {
        name: "សុខ ដារា",
        sex: "male",
        birthDate: "1995-07-12",
        ethnicity: "ខ្មែរ",
        occupation: "បុគ្គលិក",
        nationalId: "000000001",
        homeAddress: "សៀមរាប",
        phone: "012000001",
      },
      landlord: {
        name: "ចាន់ វណ្ណា",
        sex: "female",
        year: 1980,
        id: "000000002",
        address: "ភ្នំពេញ",
        phone: "012000002",
      },
      signDate: "2026-03-01",
    });

    for (const key of agreementFieldKeys) {
      expect(values[key], `field ${key}`).not.toBe("");
    }
    expect(values.rent).toBe("១៥០");
    expect(values.deposit).toBe("១៥០");
    expect(values.start_date).toBe("១ មីនា ២០២៦");
    expect(values.min_stay).toBe("៦");
    expect(values.due_day).toBe("៥");
    expect(values.late_fee).toBe("២");
    expect(values.cutoff_day).toBe("១៥");
    expect(values.room).toBe("CR-001");
    expect(values.tenant_sex).toBe("ប្រុស");
    expect(values.tenant_year).toBe("១៩៩៥");
    expect(values.a_sex).toBe("ស្រី");
    expect(values.a_year).toBe("១៩៨០");
    expect(values.sign_date).toBe("១ មីនា ២០២៦");
  });

  it("prefers explicit birthYear over birthDate year", () => {
    const values = buildAgreementFieldValues({
      tenant: { year: 1998, birthDate: "1995-07-12" },
    });
    expect(values.tenant_year).toBe("១៩៩៨");
  });
});

describe("renderAgreementParts", () => {
  it("returns ordered text and field parts and marks empty fields", () => {
    const parts = renderAgreementParts(
      "បន្ទប់ {room} តម្លៃ {rent} ឈ្មោះ {tenant_name}។",
      { room: "CR-001", rent: "១៥០", tenant_name: "" },
    );
    expect(parts).toEqual([
      { type: "text", value: "បន្ទប់ " },
      { type: "field", key: "room", value: "CR-001", empty: false },
      { type: "text", value: " តម្លៃ " },
      { type: "field", key: "rent", value: "១៥០", empty: false },
      { type: "text", value: " ឈ្មោះ " },
      { type: "field", key: "tenant_name", value: "", empty: true },
      { type: "text", value: "។" },
    ]);
  });

  it("leaves unknown placeholders as plain text", () => {
    const parts = renderAgreementParts("សាកល្បង {unknown_field} នេះ", {});
    expect(parts).toEqual([
      { type: "text", value: "សាកល្បង {unknown_field} នេះ" },
    ]);
    expect(findUnknownAgreementFields("បន្ទប់ {room} {bad_key}")).toEqual([
      "bad_key",
    ]);
  });
});

describe("findMissingAgreementFields", () => {
  it("ignores disabled clauses when checking missing fields", () => {
    const missing = findMissingAgreementFields(
      {
        openingParagraph: "បន្ទប់ {room}",
        clauses: [
          { id: "1", title: "ប្រការ១", text: "ថ្លៃ {rent}", enabled: true },
          { id: "2", title: "ប្រការ២", text: "លេខ {a_id}", enabled: false },
        ],
        signatureLine: "",
      },
      { room: "CR-001", rent: "", a_id: "" },
    );
    expect(missing).toEqual(["rent"]);
  });
});

describe("calculateAgreementStatus", () => {
  it("returns details_missing when required fields are empty and not printed or signed", () => {
    expect(
      calculateAgreementStatus({
        printedAt: null,
        signedAt: null,
        signedFilePaths: [],
        missingFields: ["a_name", "tenant_id"],
      }),
    ).toBe("details_missing");
  });

  it("returns ready_to_print when no fields are missing and not printed or signed", () => {
    expect(
      calculateAgreementStatus({
        printedAt: null,
        signedAt: null,
        signedFilePaths: [],
        missingFields: [],
      }),
    ).toBe("ready_to_print");
  });

  it("returns waiting_for_thumbprints when printedAt is set but not yet signed", () => {
    expect(
      calculateAgreementStatus({
        printedAt: "2026-03-01T00:00:00.000Z",
        signedAt: null,
        signedFilePaths: [],
        missingFields: [],
      }),
    ).toBe("waiting_for_thumbprints");
  });

  it("stays waiting_for_thumbprints if signedAt is set without a signed file", () => {
    expect(
      calculateAgreementStatus({
        printedAt: "2026-03-01T00:00:00.000Z",
        signedAt: "2026-03-02T00:00:00.000Z",
        signedFilePaths: [],
        missingFields: [],
      }),
    ).toBe("waiting_for_thumbprints");
  });

  it("returns signed when both signedAt and at least one signed file exist", () => {
    expect(
      calculateAgreementStatus({
        printedAt: "2026-03-01T00:00:00.000Z",
        signedAt: "2026-03-02T00:00:00.000Z",
        signedFilePaths: ["agreements/sample.pdf"],
        missingFields: [],
      }),
    ).toBe("signed");
  });
});
