// Synthetic demo data for DEMO_MODE only. Production requests never read it.
import type { OverdueRow } from "@/shared/types/billing.types";
import type { ContractInput } from "./billing.types";

const electricity = { unitPrice: "1000", currency: "KHR" as const };
const water = { unitPrice: "2000", currency: "KHR" as const };
const meter = (
  serial: string,
  previous: string | null,
  current: string | null,
) => ({
  meterId: serial,
  serial,
  previous,
  current,
});

const rows: [string, string, string, string, number, number, number | null][] =
  [
    // tenant, room, floor, rent, kWh from, kWh used, m³ used (null = missing)
    ["សុខ ដារ៉ា", "A-101", "ជាន់ទី 1", "120.00", 1200, 150, 12],
    ["ចាន់ ស្រីនាង", "A-102", "ជាន់ទី 1", "120.00", 980, 168, 14],
    ["គឹម វណ្ណា", "A-103", "ជាន់ទី 1", "130.00", 2210, 131, 12],
    ["ហេង រិទ្ធី", "A-104", "ជាន់ទី 1", "130.00", 1540, 96, 9],
    ["នួន បុប្ផា", "B-201", "ជាន់ទី 2", "150.00", 3020, 204, 16],
    ["ម៉ៅ សុខា", "B-202", "ជាន់ទី 2", "150.00", 870, 88, 8],
    ["ពេជ្រ ស្រីមុំ", "B-203", "ជាន់ទី 2", "150.00", 1310, 142, null],
    ["លី សុភា", "B-204", "ជាន់ទី 2", "160.00", 2650, 175, 13],
    ["ឈា ពិសី", "C-301", "ជាន់ទី 3", "180.00", 4100, 221, 18],
    ["សំ លី", "C-302", "ជាន់ទី 3", "180.00", 1990, 119, 10],
    ["អ៊ុំ សុជាតា", "C-303", "ជាន់ទី 3", "200.00", 760, 250, 20],
    ["ប៊ុន ធារី", "C-304", "ជាន់ទី 3", "200.00", 1450, 163, 11],
    ["វ៉ាន់ ច័ន្ទរ៉ា", "C-305", "ជាន់ទី 3", "220.00", 3330, 190, 15],
  ];

export function sampleContracts(): ContractInput[] {
  return rows.map(([tenant, room, floor, rent, from, used, water3], index) => {
    const n = String(index + 1).padStart(4, "0");
    return {
      id: "sample-" + n,
      reference: "RC-2026-" + n,
      tenantId: "sample-tenant-" + n,
      tenant,
      propertyId: "sample",
      property: "សំណង់ផ្ទះជួល A",
      floor,
      roomId: "sample-room-" + n,
      room,
      currency: "USD",
      rent,
      startDate: "2026-01-01",
      endDate: null,
      fees: [{ description: "Internet", amountMinor: 500n, currency: "USD" }],
      charges:
        index === 4
          ? [
              {
                id: "sample-charge",
                kind: "charge",
                description: "Key replacement",
                amountMinor: 300n,
                currency: "USD",
              },
            ]
          : [],
      electricity: {
        meters: [meter("E-" + n, String(from), String(from + used))],
        rate: electricity,
      },
      water: {
        meters: [
          meter("W-" + n, "100", water3 === null ? null : String(100 + water3)),
        ],
        rate: water,
      },
      invoice: null,
    };
  });
}

export const sampleExchangeRate = { rate: "4000", date: "2026-01-01" };

export const samplePenaltyRule = {
  method: "daily" as const,
  amount: 50,
  currency: "USD" as const,
  graceDays: 5,
  maxMinor: 1000,
};

export function sampleOverdue(): OverdueRow[] {
  return [
    ["INV-202610-00012", "នួន បុប្ផា", "B-201", "2026-10-08", 42, "19560", "1000"],
    ["INV-202610-00015", "ឈា ពិសី", "C-301", "2026-10-08", 42, "22035", "1000"],
    ["INV-202611-00031", "ម៉ៅ សុខា", "B-202", "2026-11-08", 11, "17110", "300"],
  ].map(([number, tenant, room, dueDate, daysLate, balance, penalty]) => ({
    invoiceId: "sample-" + number,
    number: String(number),
    tenant: String(tenant),
    room: String(room),
    currency: "USD",
    dueDate: String(dueDate),
    daysLate: Number(daysLate),
    balanceMinor: String(balance),
    penaltyMinor: String(penalty),
    alreadyApplied: false,
  }));
}
