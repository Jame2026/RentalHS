import type { PrismaClient } from "@prisma/client";
import type { TenantRegistrationInput } from "../../src/shared/schemas/tenant-registration.schema.ts";
import { saveReadings } from "../../src/backend/modules/meters/meter.repository.ts";
import { registerTenant } from "../../src/backend/modules/tenants/registration.repository.ts";

// HG Residence in Toul Kork: room 103 at $80.00 with $5.00 fixed fees,
// electricity 1,000 riel per kWh, water 2,000 riel per cubic metre and
// $1 = 4,000 riel. The database test runs the whole story from here.
export const hgCode = "HG-RESIDENCE";
const from = new Date("2026-11-01T00:00:00Z");

export async function createHgResidence(
  db: PrismaClient,
  owner: { id: string; organizationId: string },
) {
  const found = await db.property.findUnique({
    where: { code: hgCode },
    select: {
      id: true,
      organizationId: true,
      floors: { select: { rooms: true } },
    },
  });
  if (found) return { propertyId: found.id, roomId: "", created: false };
  return db.$transaction(async (tx) => {
    const role = await tx.role.findUniqueOrThrow({ where: { code: "owner" } });
    const property = await tx.property.create({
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
        floors: {
          create: {
            number: 1,
            name: "Floor 1",
            rooms: { create: { unit: "103", rent: "80.00" } },
          },
        },
      },
      include: { floors: { include: { rooms: true } } },
    });
    await tx.exchangeRate.upsert({
      where: {
        organizationId_base_quote_effectiveDate: {
          organizationId: owner.organizationId,
          base: "USD",
          quote: "KHR",
          effectiveDate: from,
        },
      },
      update: {},
      create: {
        organizationId: owner.organizationId,
        base: "USD",
        quote: "KHR",
        rate: "4000",
        effectiveDate: from,
      },
    });
    return {
      propertyId: property.id,
      roomId: property.floors[0].rooms[0].id,
      created: true,
    };
  });
}

type Arrival = {
  requestKey: string;
  roomId: string;
  name: string;
  nameKm: string;
  phone: string;
  startDate: string;
  electricity: string;
  water: string;
  unit?: string;
};

// The meters start at the readings taken on the day the tenant moves in.
export const arrive = async (
  db: PrismaClient,
  owner: { id: string },
  propertyId: string,
  { electricity, water, unit = "103", ...person }: Arrival,
) => {
  const { contractId } = await registerTenant(
    db,
    {
      userId: owner.id,
      propertyIds: [propertyId],
      moneyPropertyIds: [propertyId],
    },
    {
      ...person,
      language: "both",
      email: "",
      gender: "",
      birthDate: "",
      emergency: { name: "", relationship: "", phone: "" },
      tenantId: "",
      propertyId: "",
      endDate: "",
      rent: "80.00",
      currency: "USD",
      electricity: { serial: "E-" + unit, value: electricity },
      water: { serial: "W-" + unit, value: water },
      fees: [
        { kind: "other", description: "Internet and trash", amount: "5.00" },
      ],
      motorbikes: "",
      cars: "",
      deposit: "",
      advance: "",
      method: "cash",
      reference: "",
    } satisfies TenantRegistrationInput,
    person.startDate,
  );
  if (!contractId) throw new Error("The tenant already has a contract");
  return { contractId };
};

export const sokDara = (roomId: string): Arrival => ({
  requestKey: "00000000-0000-4000-8000-0000000000a1",
  roomId,
  name: "Sok Dara",
  nameKm: "សុខ ដារ៉ា",
  phone: "+855 12 111 222",
  startDate: "2026-11-01",
  electricity: "0",
  water: "0",
});
export const chanSreymom = (roomId: string): Arrival => ({
  requestKey: "00000000-0000-4000-8000-0000000000a2",
  roomId,
  name: "Chan Sreymom",
  nameKm: "ចាន់ ស្រីមុំ",
  phone: "+855 12 333 444",
  startDate: "2027-02-01",
  electricity: "130",
  water: "21",
});

// The other rooms, with December's numbers. Electricity in room 202 has not
// been read yet, so it shows as missing.
const others: [
  unit: string,
  name: string,
  nameKm: string,
  electricity: [string, string?],
  water: [string, string],
][] = [
  ["101", "Kim Sophea", "គឹម សុភា", ["1260", "1328"], ["300", "309"]],
  ["102", "Chea Vannak", "ជា វណ្ណៈ", ["2140", "2236"], ["412", "426"]],
  ["201", "Ly Bopha", "លី បុប្ផា", ["3025", "3156"], ["518", "530"]],
  ["202", "Nuon Ratha", "នួន រដ្ឋា", ["1874"], ["287", "298"]],
  ["301", "Pich Sovann", "ពេជ្រ សុវណ្ណ", ["4410", "4598"], ["640", "657"]],
];

export async function fillHgResidence(
  db: PrismaClient,
  owner: { id: string },
  propertyId: string,
  sokDaraContractId: string,
  today: string,
) {
  const readings = [
    { contractId: sokDaraContractId, electricity: "80", water: "14" },
  ] as { contractId: string; electricity?: string; water: string }[];
  for (const [unit, name, nameKm, electricity, water] of others) {
    const number = Number(unit[0]);
    const floor = await db.floor.upsert({
      where: { propertyId_number: { propertyId, number } },
      update: {},
      create: { propertyId, number, name: "Floor " + number },
    });
    const room = await db.room.create({
      data: { unit, rent: "80.00", floorId: floor.id },
    });
    const { contractId } = await arrive(db, owner, propertyId, {
      requestKey: `00000000-0000-4000-8000-000000000${unit}`,
      roomId: room.id,
      unit,
      name,
      nameKm,
      phone: `+855 12 555 ${unit}`,
      startDate: "2026-12-01",
      electricity: electricity[0],
      water: water[0],
    });
    readings.push({ contractId, electricity: electricity[1], water: water[1] });
  }
  await enter(db, owner, propertyId, "2026-12", readings, today);
}

async function enter(
  db: PrismaClient,
  owner: { id: string },
  propertyId: string,
  period: string,
  rows: { contractId: string; electricity?: string; water: string }[],
  today: string,
) {
  const { results } = await saveReadings(
    db,
    { userId: owner.id, propertyIds: [propertyId] },
    {
      period,
      readings: rows.flatMap(({ contractId, electricity, water }) =>
        (
          [
            ["electricity", electricity],
            ["water", water],
          ] as const
        ).flatMap(([utility, value]) =>
          value ? [{ contractId, utility, value, newMeter: false }] : [],
        ),
      ),
    },
    today,
  );
  const wrong = results.find((row) => row.outcome !== "saved");
  if (wrong) throw new Error("Sample reading refused: " + wrong.outcome);
}

// HG Residence for the default owner, up to December 2026.
export async function addHgSample(db: PrismaClient) {
  const { organizationId } = await db.organizationMember.findFirstOrThrow({
    where: { userId: "default-owner", role: "owner" },
  });
  const owner = { id: "default-owner", organizationId };
  const { propertyId, roomId, created } = await createHgResidence(db, owner);
  if (!created) return false;
  const { contractId } = await arrive(db, owner, propertyId, sokDara(roomId));
  const first = [{ contractId, electricity: "56", water: "8" }];
  await enter(db, owner, propertyId, "2026-11", first, "2026-11-30");
  await fillHgResidence(db, owner, propertyId, contractId, "2026-12-24");
  return true;
}
