import type { PrismaClient } from "@prisma/client";
import { transferRoom } from "../../src/backend/modules/assignments/assignment.transfer.ts";
import { moveIn } from "../../src/backend/modules/assignments/assignment.move-in.ts";
import { generateInvoices } from "../../src/backend/modules/billing/billing.generator.ts";
import {
  loadContracts,
  loadExchangeRate,
  loadPolicy,
} from "../../src/backend/modules/billing/billing.repository.ts";
import {
  calculateContract,
  fromMinor,
} from "../../src/backend/modules/billing/billing.calculator.ts";
import { payInvoice } from "../../src/backend/modules/invoices/invoice.repository.ts";
import { hgCode } from "./hg-residence.seed.ts";

// HG Residence, Toul Kork, as it stands on 24 December 2026: six tenants, two
// free rooms, one under repair and two people waiting for a room. Every deposit
// is one month's rent, and December is billed and paid.
export const seedToday = "2026-12-24";
const readOn = "2026-12-20";
const day = (value: string) => new Date(value + "T00:00:00Z");

type Row = {
  unit: string;
  type: string;
  rent: number;
  max: number;
  // Reading at move-in, then the one on 20 December.
  electricity: [number, number];
  water: [number, number];
  tenant?: [name: string, nameKm: string];
  people?: number;
  start?: string;
  months?: number;
  maintenance?: boolean;
};
const rows: Row[] = [
  {
    unit: "101",
    type: "Studio",
    rent: 120,
    max: 2,
    electricity: [1260, 1328],
    water: [300, 309],
  },
  {
    unit: "102",
    type: "Studio",
    rent: 120,
    max: 2,
    electricity: [2140, 2236],
    water: [412, 426],
    tenant: ["Chea Vannak", "ជា វណ្ណៈ"],
    people: 2,
    start: "2026-06-01",
    months: 12,
  },
  {
    unit: "103",
    type: "Single room",
    rent: 80,
    max: 1,
    electricity: [0, 80],
    water: [0, 14],
    tenant: ["Sok Dara", "សុខ ដារ៉ា"],
    people: 1,
    start: "2026-11-01",
    months: 3,
  },
  {
    unit: "104",
    type: "Single room",
    rent: 80,
    max: 1,
    electricity: [642, 642],
    water: [88, 88],
  },
  {
    unit: "201",
    type: "1 bedroom",
    rent: 150,
    max: 3,
    electricity: [3025, 3156],
    water: [518, 530],
    tenant: ["Ly Bopha", "លី បុប្ផា"],
    people: 2,
    start: "2026-03-15",
    months: 12,
  },
  {
    unit: "202",
    type: "1 bedroom",
    rent: 150,
    max: 3,
    electricity: [1874, 1900],
    water: [287, 298],
    tenant: ["Nuon Ratha", "នួន រដ្ឋា"],
    people: 2,
    start: "2026-09-01",
    months: 12,
  },
  {
    unit: "203",
    type: "Studio",
    rent: 130,
    max: 2,
    electricity: [1915, 1915],
    water: [240, 240],
  },
  {
    unit: "301",
    type: "2 bedrooms",
    rent: 220,
    max: 4,
    electricity: [4410, 4598],
    water: [640, 657],
    tenant: ["Pich Sovann", "ពេជ្រ សុវណ្ណ"],
    people: 3,
    start: "2026-01-10",
    months: 12,
  },
  {
    unit: "302",
    type: "1 bedroom",
    rent: 160,
    max: 3,
    electricity: [980, 980],
    water: [131, 131],
    maintenance: true,
  },
];
// Kim Sophea lived in 104 before moving to 101 in August.
const sophea = {
  name: "Kim Sophea",
  nameKm: "គឹម សុភា",
  start: "2026-02-01",
  // To 31 July 2027, which the transfer keeps.
  months: 18,
  moved: "2026-08-01",
};
export const waitingTenants = [
  ["Meas Rithy", "មាស រិទ្ធី"],
  ["Long Dany", "ឡុង ដានី"],
] as const;

export async function seedRoomAssignments(
  db: PrismaClient,
  owner: { id: string; organizationId: string },
) {
  const found = await db.property.findUnique({
    where: { code: hgCode },
    select: { id: true },
  });
  if (found) return { propertyId: found.id, created: false };
  const from = day("2026-01-01");
  const role = await db.role.findUniqueOrThrow({ where: { code: "owner" } });
  const { id: propertyId } = await db.property.create({
    data: {
      code: hgCode,
      name: "HG Residence",
      nameKm: "អគារ HG",
      type: "apartment",
      address: "St. 315",
      district: "Toul Kork",
      province: "Phnom Penh",
      country: "Cambodia",
      ownerName: "HG Rental Properties",
      ownerPhone: "+855 12 345 678",
      currency: "USD",
      dueDay: 5,
      depositMonths: 1,
      ownerId: owner.id,
      organizationId: owner.organizationId,
      memberships: { create: { userId: owner.id, roleId: role.id } },
      rates: {
        create: [
          { utility: "electricity" as const, unitPrice: "1000" },
          { utility: "water" as const, unitPrice: "2000" },
        ].map((rate) => ({
          ...rate,
          currency: "KHR" as const,
          effectiveFrom: from,
        })),
      },
    },
  });
  const rate = { base: "USD", quote: "KHR", effectiveDate: from } as const;
  await db.exchangeRate.upsert({
    where: {
      organizationId_base_quote_effectiveDate: {
        organizationId: owner.organizationId,
        ...rate,
      },
    },
    update: {},
    create: { organizationId: owner.organizationId, ...rate, rate: "4000" },
  });

  const roomIds = new Map<string, string>();
  for (const row of rows) {
    const number = Number(row.unit[0]);
    const floor = await db.floor.upsert({
      where: { propertyId_number: { propertyId, number } },
      update: {},
      create: { propertyId, number, name: "Floor " + number },
    });
    const type = await db.roomType.upsert({
      where: { name: row.type },
      update: {},
      create: { name: row.type },
    });
    // A room that was empty all year was last read before anyone moved in.
    const read = (utility: "electricity" | "water") => ({
      utility,
      serial: (utility === "water" ? "W-" : "E-") + row.unit,
      readings: {
        create: { readingDate: from, value: row[utility][0] },
      },
    });
    const room = await db.room.create({
      data: {
        unit: row.unit,
        rent: row.rent,
        capacity: row.max,
        maintenance: row.maintenance ?? false,
        floorId: floor.id,
        roomTypeId: type.id,
        meters: { create: [read("electricity"), read("water")] },
      },
    });
    roomIds.set(row.unit, room.id);
  }

  const actor = { userId: owner.id, propertyIds: [propertyId] };
  const enter = (
    row: Row,
    name: string,
    nameKm: string,
    startDate: string,
    months: number,
    people: number,
  ) =>
    moveIn(
      db,
      actor,
      {
        requestKey: crypto.randomUUID(),
        roomId: roomIds.get(row.unit)!,
        tenantId: "",
        name,
        nameKm,
        phone: "+855 12 555 " + row.unit,
        startDate,
        months,
        people,
        rent: String(row.rent),
        deposit: String(row.rent),
        advance: "",
        method: "cash",
        electricity: String(row.electricity[0]),
        water: String(row.water[0]),
      },
      startDate,
    );
  const room = (unit: string) => rows.find((row) => row.unit === unit)!;
  for (const row of rows)
    if (row.tenant)
      await enter(row, ...row.tenant, row.start!, row.months!, row.people ?? 1);
  const first = await enter(
    room("104"),
    sophea.name,
    sophea.nameKm,
    sophea.start,
    sophea.months,
    1,
  );
  const stay = await db.roomAssignment.findUniqueOrThrow({
    where: { contractId: first.contractId },
  });
  const meters = await db.meter.findMany({
    where: { roomId: roomIds.get("104") },
  });
  await transferRoom(
    db,
    actor,
    stay.id,
    {
      roomId: roomIds.get("101")!,
      date: sophea.moved,
      readings: meters.map(({ id, utility }) => ({
        meterId: id,
        value: String(room("104")[utility][0]),
      })),
      electricity: String(room("101").electricity[0]),
      water: String(room("101").water[0]),
      method: "cash",
      // Nothing used and no day of August in the old room; the deposit goes
      // from $80 to $120.
      expected: { invoiceMinor: "0", depositMinor: "4000" },
      requestKey: crypto.randomUUID(),
    },
    sophea.moved,
  );

  for (const row of rows)
    for (const utility of ["electricity", "water"] as const)
      await db.meterReading.create({
        data: {
          readingDate: day(readOn),
          value: row[utility][1],
          meter: {
            connect: {
              propertyId_serial: {
                propertyId,
                serial: (utility === "water" ? "W-" : "E-") + row.unit,
              },
            },
          },
        },
      });
  const period = readOn.slice(0, 7);
  const context = {
    period,
    policy: await loadPolicy(db),
    exchangeRate: await loadExchangeRate(db, period),
  };
  const contracts = await loadContracts(db, [propertyId], period);
  const results = await generateInvoices(
    db,
    { actorId: owner.id, propertyIds: [propertyId], today: readOn, context },
    contracts.map((contract) => ({
      id: contract.id,
      expectedTotalMinor: calculateContract(contract, context).totalMinor,
    })),
  );
  for (const { outcome, invoice } of results) {
    if (!invoice) throw new Error("Sample invoice not made: " + outcome);
    await payInvoice(db, owner.id, [propertyId], invoice.id, {
      parts: [
        {
          currency: "USD",
          amount: fromMinor(invoice.totalMinor, "USD"),
          method: "cash",
          reference: "",
        },
      ],
      date: readOn,
      notes: "",
      requestKey: crypto.randomUUID(),
    });
  }
  for (const [name, nameKm] of waitingTenants)
    await db.tenant.create({
      data: { name, nameKm, propertyId, phone: "+855 12 555 900" },
    });
  return { propertyId, created: true };
}
