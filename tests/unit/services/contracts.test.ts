import { describe, expect, test } from "vitest";
import { authorize } from "@/backend/auth/authorize";
import type { Principal, PropertyRole } from "@/backend/auth/roles";
import {
  detectType,
  safeFileName,
} from "@/backend/modules/contracts/contract.documents";
import {
  checkoutPreviewSchema,
  contractTermsSchema,
  editOccupantSchema,
} from "@/shared/schemas/contract.schema";
import {
  addDays,
  contractState,
  daysRemaining,
  maskId,
} from "@/shared/utils/contract";
import {
  payOldest,
  splitDeposit,
  splitFits,
} from "@/shared/utils/deposit-split";
import { formatRate } from "@/shared/utils/contract-rate";
import { readingProblem } from "@/frontend/features/assignments/form";
import {
  emptySettlement,
  readSettlement,
} from "@/frontend/features/contracts/components/settlement";

describe("contract dates", () => {
  test("days remaining count to the end date and go negative after it", () => {
    expect(daysRemaining("2026-12-31", "2026-12-21")).toBe(10);
    expect(daysRemaining("2026-12-31", "2026-12-31")).toBe(0);
    expect(daysRemaining("2026-12-31", "2027-01-05")).toBe(-5);
    expect(daysRemaining(null, "2026-12-21")).toBeNull();
    // Across a leap day.
    expect(daysRemaining("2028-03-01", "2028-02-28")).toBe(2);
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  test("an active contract past its end date reads as expired", () => {
    const active = {
      status: "active" as const,
      endDate: "2026-12-20",
      renewed: false,
      renewal: false,
    };
    expect(contractState(active, "2026-12-20")).toBe("active");
    expect(contractState(active, "2026-12-21")).toBe("expired");
    expect(contractState({ ...active, endDate: null }, "2030-01-01")).toBe(
      "active",
    );
    expect(
      contractState(
        { ...active, status: "expired", renewed: true },
        "2026-12-21",
      ),
    ).toBe("renewed");
    expect(
      contractState({ ...active, status: "terminated" }, "2026-12-21"),
    ).toBe("ended");
    expect(
      contractState(
        { ...active, status: "draft", renewal: true },
        "2026-12-21",
      ),
    ).toBe("cancelled");
  });
});

test("ID numbers keep only their last four characters", () => {
  expect(maskId("012345678")).toBe("•••••5678");
  expect(maskId("1234")).toBe("••••");
  expect(maskId("AB-12345678901234567890")).toBe("••••••••7890");
});

describe("deposit settlement", () => {
  const invoices = [{ dueMinor: "10000" }, { dueMinor: "30000" }];

  test("each option uses exactly what is held", () => {
    expect(splitDeposit("apply", 25000n, 40000n)).toEqual({
      applied: 25000n,
      refunded: 0n,
      forfeited: 0n,
    });
    expect(splitDeposit("apply", 50000n, 40000n)).toEqual({
      applied: 40000n,
      refunded: 10000n,
      forfeited: 0n,
    });
    expect(splitDeposit("refund", 50000n, 40000n).refunded).toBe(50000n);
    expect(splitDeposit("forfeit", 50000n, 40000n).forfeited).toBe(50000n);
  });

  test("a custom split must add up and not overpay", () => {
    const split = { applied: 10000n, refunded: 5000n, forfeited: 5000n };
    expect(splitFits(split, 20000n, 40000n)).toBe(true);
    expect(splitFits(split, 20001n, 40000n)).toBe(false);
    expect(splitFits(split, 20000n, 9999n)).toBe(false);
    expect(
      splitFits(
        { ...split, refunded: -5000n, forfeited: 15000n },
        20000n,
        40000n,
      ),
    ).toBe(false);
  });

  test("the oldest invoice is paid first", () => {
    expect(payOldest(25000n, invoices).map((row) => row.amount)).toEqual([
      10000n,
      15000n,
    ]);
    expect(payOldest(0n, invoices)).toEqual([]);
  });

  test("the form names the first thing to correct", () => {
    const read = (change: object, held = 20000n, owed = 5000n) =>
      readSettlement(
        { ...emptySettlement(), ...change },
        held,
        owed,
        "USD",
        "2026-01-01",
      ).problem;
    expect(read({})).toBeNull();
    expect(read({ mode: "forfeit" })).toBe("reason");
    expect(read({ mode: "forfeit", reason: "Damage" })).toBeNull();
    expect(read({ mode: "split" })).toBe("split");
    expect(read({ mode: "split", applied: "50.01", refunded: "149.99" })).toBe(
      "owed",
    );
    expect(read({ mode: "split", applied: "x" })).toBe("split");
    expect(
      read({ mode: "split", applied: "៥០", refunded: "150", forfeited: "" }),
    ).toBeNull();
    expect(read({ date: "2025-12-31" })).toBe("date");
  });
});

describe("agreement files", () => {
  const bytes = (...values: number[]) => Uint8Array.from(values);

  test("the type comes from the content, not the name", () => {
    expect(detectType(new TextEncoder().encode("%PDF-1.7"))?.extension).toBe(
      "pdf",
    );
    expect(detectType(bytes(0xff, 0xd8, 0xff, 0xe0))?.extension).toBe("jpg");
    expect(detectType(new TextEncoder().encode("<script>"))).toBeNull();
    expect(detectType(bytes(0x4d, 0x5a))).toBeNull();
    expect(detectType(bytes(0x89, 0x50))).toBeNull();
    expect(detectType(bytes())).toBeNull();
  });

  test("a file name loses its path and gets its real extension", () => {
    expect(safeFileName("..\\..\\scan.exe", "pdf")).toBe("scan.pdf");
    expect(safeFileName("/etc/កិច្ចសន្យា.jpg", "jpg")).toBe("កិច្ចសន្យា.jpg");
    expect(safeFileName('a"b\r\nc.png', "png")).toBe("abc.png");
    expect(safeFileName("", "pdf")).toBe("agreement.pdf");
  });
});

test("rates and final readings avoid floating point", () => {
  const rate = (unitPrice: string, currency: "USD" | "KHR") =>
    formatRate({ unitPrice, currency, isDefault: true }, "kWh");
  expect(rate("0.5", "USD")).toBe("$0.50/kWh");
  expect(rate("0.1825", "USD")).toBe("$0.1825/kWh");
  expect(rate("1000", "KHR")).toBe("1,000៛/kWh");
  const last = { value: "100.25", date: "2026-12-20" };
  const problem = (typed: string, date = "2026-12-24", required = true) =>
    readingProblem(typed, last, date, required);
  expect(problem("100.5")).toBeNull();
  expect(problem("១០១")).toBeNull();
  expect(problem("100.2")).toBe("low");
  expect(problem("abc")).toBe("required");
  expect(problem("")).toBe("required");
  expect(problem("", "2026-12-20", false)).toBeNull();
  expect(problem("100.25", "2026-12-20")).toBeNull();
  expect(problem("101", "2026-12-20")).toBe("sameDay");
  expect(problem("101", "2026-12-19")).toBe("older");
  expect(readingProblem("5", null, "2026-12-24")).toBeNull();
});

describe("contract input", () => {
  const terms = {
    endDate: "",
    rent: "120.50",
    waterFee: "0",
    internetFee: "5",
    maintenanceFee: "0",
    electricityRate: "",
    waterRate: "",
    dueDay: "",
    version: "1",
  };
  const valid = (change: object) =>
    contractTermsSchema.safeParse({ ...terms, ...change }).success;

  test("terms accept Khmer digits and refuse bad amounts", () => {
    expect(contractTermsSchema.parse({ ...terms, rent: "១២០" }).rent).toBe(
      "120",
    );
    expect(valid({ rent: "0" })).toBe(false);
    expect(valid({ rent: "-1" })).toBe(false);
    expect(valid({ rent: "1e3" })).toBe(false);
    expect(valid({ waterFee: "1.234" })).toBe(false);
    expect(valid({ currencies: { waterFee: "KHR" } })).toBe(true);
    expect(valid({ currencies: { waterFee: "THB" } })).toBe(false);
    expect(valid({ currencies: { rent: "KHR" } })).toBe(false);
    expect(valid({ dueDay: "28" })).toBe(true);
    expect(valid({ dueDay: "29" })).toBe(false);
    expect(valid({ status: "active" })).toBe(false);
  });

  test("a checkout names each charge, and an occupant needs a name", () => {
    const input = {
      moveOutDate: "2026-12-15",
      readings: [],
      charges: [{ description: "Door", amount: "20" }],
      settlement: null,
    };
    expect(checkoutPreviewSchema.safeParse(input).success).toBe(true);
    expect(
      checkoutPreviewSchema.safeParse({
        ...input,
        charges: [{ description: " ", amount: "20" }],
      }).success,
    ).toBe(false);
    const person = {
      name: " ",
      relationship: "Sister",
      contact: "",
      email: "",
      birthDate: "",
      idNumber: "",
      stayFrom: "2026-12-01",
    };
    expect(editOccupantSchema.safeParse(person).success).toBe(false);
    expect(
      editOccupantSchema.safeParse({ ...person, name: "Sok" }).success,
    ).toBe(true);
  });
});

test("staff cannot see contracts, and only owners see full ID numbers", () => {
  const as = (role: PropertyRole): Principal => ({
    userId: "user",
    organizationId: "org",
    ownsOrganization: false,
    memberships: new Map([["property-a", role]]),
  });
  const allowed = (role: PropertyRole) =>
    (["contracts:read", "contracts:manage", "identity:read"] as const).filter(
      (permission) => authorize(as(role), permission, "property-a"),
    );
  expect(allowed("staff")).toEqual([]);
  expect(allowed("manager")).toEqual(["contracts:read", "contracts:manage"]);
  expect(allowed("owner")).toHaveLength(3);
});
