import assert from "node:assert/strict";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { withTestDatabase } from "../../setup/database.mjs";
import {
  seedRoomAssignments,
  seedToday as today,
} from "../../../prisma/seeds/room-assignments.seed.ts";
import {
  assignmentHistory,
  assignmentRooms,
} from "../../../src/backend/modules/assignments/assignment.repository.ts";
import { moveIn } from "../../../src/backend/modules/assignments/assignment.move-in.ts";
import {
  previewTransfer,
  transferRoom,
} from "../../../src/backend/modules/assignments/assignment.transfer.ts";
import { calculateContract } from "../../../src/backend/modules/billing/billing.calculator.ts";
import {
  loadContracts,
  loadExchangeRate,
  loadPolicy,
} from "../../../src/backend/modules/billing/billing.repository.ts";
import {
  checkout,
  previewCheckout,
} from "../../../src/backend/modules/contracts/contract.checkout.ts";
import {
  addOccupant,
  moveOutOccupant,
} from "../../../src/backend/modules/contracts/contract.actions.ts";
import { reconcile } from "../../../src/backend/modules/tenant-ledger/tenant-ledger.repository.ts";
import { endingSoonDays } from "../../../src/shared/schemas/room-assignment.schema.ts";

// Every case starts from its own copy of the seeded database, on 24 December
// 2026 at HG Residence.
const owner = { id: "default-owner", organizationId: "org-default-owner" };
const day = (value) => new Date(value + "T00:00:00Z");
const key = () => crypto.randomUUID();
const fails = (promise, code) => assert.rejects(promise, { code });

async function open(db) {
  const property = await db.property.findUniqueOrThrow({
    where: { code: "HG-RESIDENCE" },
  });
  const propertyId = property.id;
  const actor = { userId: owner.id, propertyIds: [propertyId] };
  const rooms = () => assignmentRooms(db, propertyId, today, true);
  const room = async (unit) => (await rooms()).find((row) => row.unit === unit);
  const tenant = async (name) =>
    (await db.tenant.findFirstOrThrow({ where: { name } })).id;
  const enter = async (unit, extra = {}) => {
    const found = await room(unit);
    return moveIn(
      db,
      actor,
      {
        requestKey: key(),
        roomId: found.id,
        tenantId: await tenant("Meas Rithy"),
        name: "",
        nameKm: "",
        phone: "",
        startDate: today,
        months: 12,
        people: 1,
        rent: "80",
        deposit: "80",
        advance: "80",
        method: "cash",
        electricity: found.electricity.value,
        water: found.water.value,
        ...extra,
      },
      today,
    );
  };
  const readings = async (roomId, electricity, water) => {
    const meters = await db.meter.findMany({ where: { roomId } });
    return meters.map(({ id, utility }) => ({
      meterId: id,
      value: utility === "water" ? water : electricity,
    }));
  };
  const transferInput = async (from, to, electricity, water, extra = {}) => {
    const [old, next] = [await room(from), await room(to)];
    return [
      old.stay.id,
      {
        roomId: next.id,
        date: today,
        readings: await readings(old.id, electricity, water),
        electricity: next.electricity.value,
        water: next.water.value,
        method: "cash",
        ...extra,
      },
    ];
  };
  const transfer = async (...args) => {
    const [id, input] = await transferInput(...args);
    const preview = await previewTransfer(db, actor, id, input, today);
    const expected = {
      invoiceMinor: preview.invoiceMinor,
      depositMinor: preview.depositMinor,
    };
    const confirmed = { ...input, expected, requestKey: key() };
    const saved = await transferRoom(db, actor, id, confirmed, today);
    return { preview, saved, id, confirmed };
  };
  const leave = async (unit, electricity, water, extra = {}) => {
    const found = await room(unit);
    const id = found.stay.contractId;
    const input = {
      moveOutDate: today,
      readings: await readings(found.id, electricity, water),
      charges: [],
      settlement: {
        mode: "apply",
        applied: "0",
        refunded: "0",
        forfeited: "0",
        method: "cash",
        reference: "",
        date: today,
        reason: "",
      },
      ...extra,
    };
    const preview = await previewCheckout(db, actor, id, input, today);
    assert.deepEqual(preview.issues, []);
    const confirm = () =>
      checkout(
        db,
        actor,
        id,
        { ...input, expected: preview.totals, requestKey: key() },
        today,
      );
    return { preview, confirm, contractId: id };
  };
  const bill = async (contractId, period) => {
    const [contract] = await loadContracts(db, [propertyId], period, [
      contractId,
    ]);
    const context = {
      period,
      policy: await loadPolicy(db),
      exchangeRate: await loadExchangeRate(db, period),
    };
    return { contract, ...calculateContract(contract, context) };
  };
  return {
    db,
    propertyId,
    actor,
    rooms,
    room,
    tenant,
    enter,
    readings,
    transferInput,
    transfer,
    leave,
    bill,
  };
}

const usage = (preview) =>
  preview.lines
    .filter((line) => line.kind === "electricity" || line.kind === "water")
    .reduce((sum, line) => sum + BigInt(line.amountMinor), 0n);

const cases = {
  async "1. the cards show 6, 2, 1 and 2"({ rooms }) {
    const list = await rooms();
    const count = (status) =>
      list.filter((room) => room.status === status).length;
    assert.deepEqual(
      ["occupied", "available", "maintenance"].map(count),
      [6, 2, 1],
    );
    const soon = list.filter(
      ({ stay }) =>
        stay && stay.daysLeft >= 0 && stay.daysLeft <= endingSoonDays,
    );
    assert.deepEqual(
      soon.map((room) => [room.unit, room.stay.daysLeft]),
      [
        ["103", 38],
        ["301", 16],
      ],
    );
    assert.deepEqual(
      list.map((room) => [
        room.unit,
        room.stay?.tenant ?? "",
        room.stay?.people ?? 0,
        room.stay?.startDate ?? "",
        room.stay?.endDate ?? "",
        room.stay?.depositMinor ?? "",
        room.electricity.value,
        room.water.value,
      ]),
      [
        [
          "101",
          "Kim Sophea",
          1,
          "2026-08-01",
          "2027-07-31",
          "12000",
          "1328",
          "309",
        ],
        [
          "102",
          "Chea Vannak",
          2,
          "2026-06-01",
          "2027-05-31",
          "12000",
          "2236",
          "426",
        ],
        ["103", "Sok Dara", 1, "2026-11-01", "2027-01-31", "8000", "80", "14"],
        ["104", "", 0, "", "", "", "642", "88"],
        [
          "201",
          "Ly Bopha",
          2,
          "2026-03-15",
          "2027-03-14",
          "15000",
          "3156",
          "530",
        ],
        [
          "202",
          "Nuon Ratha",
          2,
          "2026-09-01",
          "2027-08-31",
          "15000",
          "1900",
          "298",
        ],
        ["203", "", 0, "", "", "", "1915", "240"],
        [
          "301",
          "Pich Sovann",
          3,
          "2026-01-10",
          "2027-01-09",
          "22000",
          "4598",
          "657",
        ],
        ["302", "", 0, "", "", "", "980", "131"],
      ],
    );
  },

  async "2. only room 302 on floor 3 is in maintenance"({ rooms }) {
    const list = (await rooms()).filter((row) => row.status === "maintenance");
    assert.deepEqual(
      list.map((row) => [row.floor, row.unit]),
      [[3, "302"]],
    );
  },

  async "3. moving Meas Rithy into 104 takes $160 today"({ db, enter, room }) {
    const requestKey = key();
    const [a, b] = await Promise.all([
      enter("104", { requestKey }),
      enter("104", { requestKey }),
    ]);
    // Sent twice at once, it is saved once.
    assert.equal(a.contractId, b.contractId);
    const contract = await db.contract.findUniqueOrThrow({
      where: { id: requestKey },
      include: { deposits: true, assignment: { include: { readings: true } } },
    });
    assert.deepEqual(contract.endDate, day("2027-12-23"));
    const payments = await db.payment.findMany({ where: { requestKey } });
    assert.equal(
      Number(contract.deposits[0].amount) + Number(payments[0].amount),
      160,
    );
    assert.deepEqual([contract.deposits.length, payments.length], [1, 1]);
    assert.equal(contract.assignment.status, "active");
    assert.deepEqual(
      contract.assignment.readings.map((row) => Number(row.value)).sort(),
      [642, 88],
    );
    const now = await room("104");
    assert.deepEqual([now.status, now.stay.people], ["occupied", 1]);
    assert.equal(
      await db.auditLog.count({
        where: {
          action: "assignment.move_in",
          entityId: contract.assignment.id,
        },
      }),
      1,
    );
  },

  async "4. a first reading of 600 is below 642"({ db, enter, room }) {
    await fails(enter("104", { electricity: "600" }), "INVALID_INPUT");
    await fails(enter("104", { water: "87" }), "INVALID_INPUT");
    assert.equal((await room("104")).status, "available");
    assert.equal(
      await db.contract.count({
        where: { room: { unit: "104" }, status: "active" },
      }),
      0,
    );
  },

  async "5. Sok Dara moves out and gets $64 back"({ db, leave, room }) {
    const { preview, confirm, contractId } = await leave("103", "130", "21", {
      notes: "Clean, one key missing",
      roomAfter: "maintenance",
    });
    assert.equal(usage(preview), 1600n);
    assert.equal(preview.totals.refundedMinor, "6400");
    assert.equal(preview.totals.debtMinor, "0");
    assert.equal((await room("103")).status, "occupied");
    await confirm();
    assert.equal((await room("103")).status, "maintenance");
    const stay = await db.roomAssignment.findUniqueOrThrow({
      where: { contractId },
      include: { readings: true },
    });
    assert.deepEqual(
      [stay.status, stay.endDate, stay.notes, stay.readings.length],
      ["ended", day(today), "Clean, one key missing", 4],
    );
  },

  async "6. a $30 unpaid invoice leaves $34"({ db, leave, room }) {
    const { stay } = await room("103");
    await db.invoice.create({
      data: {
        contractId: stay.contractId,
        number: "TEST-30",
        issueDate: day("2026-12-21"),
        dueDate: day("2026-12-28"),
        totalMinor: 3000n,
        status: "issued",
      },
    });
    const { preview, confirm } = await leave("103", "130", "21");
    assert.equal(preview.owedMinor, "4600");
    assert.equal(preview.totals.refundedMinor, "3400");
    await confirm();
    assert.equal(
      await db.invoice.count({
        where: { contractId: stay.contractId, status: "issued" },
      }),
      0,
    );
  },

  async "6b. damage above the deposit is owed by the tenant"({ leave }) {
    const { preview } = await leave("103", "130", "21", {
      charges: [{ description: "Door", amount: "100" }],
    });
    assert.equal(preview.totals.refundedMinor, "0");
    assert.equal(preview.totals.debtMinor, "3600");
  },

  async "7. Kim Sophea transfers from 101 to 203"(h) {
    const { db, transfer, room, bill, leave, actor, propertyId } = h;
    const { preview, saved, id, confirmed } = await transfer(
      "101",
      "203",
      "1338",
      "311",
    );
    assert.equal(usage(preview), 350n);
    assert.equal(preview.invoiceMinor, "350");
    assert.deepEqual(
      [preview.oldRentMinor, preview.newRentMinor],
      ["12000", "13000"],
    );
    assert.equal(preview.depositMinor, "1000");
    assert.equal(preview.rentFrom, "2027-01-01");
    // The same request again changes nothing.
    assert.deepEqual(await transferRoom(db, actor, id, confirmed, today), {
      contractId: saved.contractId,
      duplicate: true,
    });
    const [old, now] = [await room("101"), await room("203")];
    assert.equal(old.status, "available");
    assert.deepEqual(
      [now.stay.tenant, now.stay.endDate, now.stay.depositMinor, now.rentMinor],
      ["Kim Sophea", "2027-07-31", "13000", "13000"],
    );
    const before = await db.roomAssignment.findUniqueOrThrow({
      where: { id },
      include: { contract: true, next: true },
    });
    assert.deepEqual(
      [before.status, before.contract.status, before.next.id],
      ["transferred", "transferred", now.stay.id],
    );
    // December's rent was paid for 101, so it is not charged again. January is
    // the new rent, and usage counts from the first reading of 203.
    assert.equal((await bill(saved.contractId, "2026-12")).status, "billed");
    const meters = await db.meter.findMany({ where: { roomId: now.id } });
    for (const { id: meterId, utility } of meters)
      await db.meterReading.create({
        data: {
          meterId,
          readingDate: day("2027-01-31"),
          value: utility === "water" ? 242 : 1925,
        },
      });
    const january = await bill(saved.contractId, "2027-01");
    assert.deepEqual(january.issues, []);
    assert.equal(january.totalMinor, 13000n + 250n + 100n);
    await db.meterReading.deleteMany({
      where: { readingDate: day("2027-01-31") },
    });
    // The $3.50 is still unpaid. Moving out of 203 settles it.
    const out = await leave("203", "1915", "240");
    assert.equal(out.preview.owedMinor, "350");
    assert.equal(out.preview.totals.refundedMinor, "12650");
    await out.confirm();
    const tenantId = await h.tenant("Kim Sophea");
    assert.deepEqual(
      await reconcile(db, { tenantId, propertyIds: [propertyId] }),
      [],
    );
    const { rows } = await assignmentHistory(db, propertyId, {
      page: 1,
      q: "សុភា",
    });
    assert.deepEqual(
      rows.map((row) => [row.date, row.action, row.fromRoom, row.room]),
      [
        [today, "move_out", null, "203"],
        [today, "transfer", "101", "203"],
        ["2026-08-01", "transfer", "104", "101"],
        ["2026-02-01", "move_in", null, "104"],
      ],
    );
  },

  async "7b. a cheaper room gives part of the deposit back"({
    transfer,
    room,
  }) {
    const { preview } = await transfer("202", "203", "1900", "298");
    assert.equal(preview.depositMinor, "-2000");
    const now = await room("203");
    assert.deepEqual([now.stay.depositMinor, now.stay.people], ["13000", 2]);
  },

  async "7c. in a month not billed yet, each room is charged for its days"({
    db,
    enter,
    transfer,
    bill,
  }) {
    // The readings of 20 December come after this move-in.
    await db.meterReading.deleteMany({
      where: {
        meter: { room: { unit: { in: ["104", "203"] } } },
        readingDate: day("2026-12-20"),
      },
    });
    await enter("104", { startDate: "2026-12-14" });
    const { preview, saved } = await transfer("104", "203", "652", "90");
    // 14 to 23 December: 10 of 31 days at $80, then $3.50 of usage.
    assert.equal(preview.invoiceMinor, String(2581 + 350));
    assert.equal(preview.rentFrom, today);
    const meters = await db.meter.findMany({
      where: { room: { unit: "203" } },
    });
    for (const { id: meterId, utility } of meters)
      await db.meterReading.create({
        data: {
          meterId,
          readingDate: day("2026-12-31"),
          value: utility === "water" ? 241 : 1920,
        },
      });
    // 24 to 31 December: 8 of 31 days at $130, then $1.75.
    const december = await bill(saved.contractId, "2026-12");
    assert.deepEqual(december.issues, []);
    assert.equal(december.totalMinor, 3355n + 175n);
  },

  async "8. two people do not fit in room 104"({
    db,
    actor,
    transferInput,
    enter,
    room,
  }) {
    const [id, input] = await transferInput("201", "104", "3156", "530");
    await fails(previewTransfer(db, actor, id, input, today), "ROOM_TOO_SMALL");
    await fails(enter("104", { people: 2 }), "ROOM_TOO_SMALL");
    assert.equal((await room("104")).status, "available");
  },

  async "9. of two move-ins to one room, only one succeeds"({
    db,
    enter,
    tenant,
    room,
  }) {
    const results = await Promise.allSettled([
      enter("104"),
      enter("104", { tenantId: await tenant("Long Dany") }),
    ]);
    assert.deepEqual(results.map((row) => row.status).sort(), [
      "fulfilled",
      "rejected",
    ]);
    const { reason } = results.find((row) => row.status === "rejected");
    assert.equal(reason.code, "ROOM_OCCUPIED");
    const { id } = await room("104");
    const active = { roomId: id, status: "active" };
    assert.equal(await db.roomAssignment.count({ where: active }), 1);
    // The database refuses a second one too.
    const other = await db.roomAssignment.findFirstOrThrow({
      where: { status: "transferred" },
    });
    await assert.rejects(
      db.roomAssignment.update({
        where: { id: other.id },
        data: { ...active, endDate: null },
      }),
      { code: "P2002" },
    );
  },

  async "10. rooms that cannot be given out, and other people's rooms"(h) {
    const { db, enter, transferInput, actor } = h;
    await fails(enter("302"), "ROOM_MAINTENANCE");
    await fails(enter("103"), "ROOM_OCCUPIED");
    await fails(enter("104", { startDate: "2026-12-25" }), "INVALID_INPUT");
    for (const [unit, code] of [
      ["302", "ROOM_MAINTENANCE"],
      ["102", "ROOM_OCCUPIED"],
    ]) {
      const [id, input] = await transferInput("101", unit, "1338", "311");
      await fails(previewTransfer(db, actor, id, input, today), code);
    }
    const [id, input] = await transferInput("101", "203", "1327", "311");
    await fails(previewTransfer(db, actor, id, input, today), "INVALID_INPUT");
    const outsider = { ...actor, propertyIds: ["default"] };
    await fails(previewTransfer(db, outsider, id, input, today), "NOT_FOUND");
  },

  async "11. a transfer that fails at the end saves nothing"({
    db,
    actor,
    transferInput,
  }) {
    const [id, input] = await transferInput("101", "203", "1338", "311");
    const count = () =>
      Promise.all(
        [
          "contract",
          "roomAssignment",
          "invoice",
          "deposit",
          "meterReading",
          "contractOccupant",
          "tenantLedgerEntry",
          "auditLog",
        ].map((table) => db[table].count()),
      );
    const before = await count();
    await db.$executeRawUnsafe(`CREATE FUNCTION fail_log() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN IF NEW.action = 'assignment.transfer' THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END; $$`);
    await db.$executeRawUnsafe(
      "CREATE TRIGGER fail_log BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION fail_log()",
    );
    const expected = { invoiceMinor: "350", depositMinor: "1000" };
    await assert.rejects(
      transferRoom(
        db,
        actor,
        id,
        { ...input, expected, requestKey: key() },
        today,
      ),
      /test failure/,
    );
    assert.deepEqual(await count(), before);
  },

  async "12. people follow the occupants"({ db, actor, room }) {
    const { stay } = await room("201");
    const add = (name) =>
      addOccupant(db, actor, stay.contractId, {
        requestKey: key(),
        name,
        relationship: "Sister",
        contact: "",
        email: "",
        birthDate: "",
        idNumber: "",
        stayFrom: today,
      });
    // The second person was counted at move-in; the third is new.
    await add("Ly Maly");
    assert.equal((await room("201")).stay.people, 2);
    await add("Ly Dina");
    assert.equal((await room("201")).stay.people, 3);
    await fails(add("Ly Sok"), "CONFLICT");
    const person = await db.contractOccupant.findFirstOrThrow({
      where: { name: "Ly Dina" },
    });
    await moveOutOccupant(db, actor, stay.contractId, person.id, today, today);
    assert.equal((await room("201")).stay.people, 2);
  },
};

test("room assignments", { timeout: 280000 }, async (t) => {
  await withTestDatabase(
    async (db, url) => {
      await seedRoomAssignments(db, owner);
      // A database can only be copied while nobody is connected to it.
      await db.$disconnect();
      const admin = new PrismaClient({
        datasourceUrl: url.replace(/fresh$/, "template1"),
      });
      const names = Object.keys(cases);
      try {
        for (const [index, name] of names.entries()) {
          await admin.$executeRawUnsafe(
            `CREATE DATABASE case_${index} TEMPLATE fresh`,
          );
          const copy = new PrismaClient({
            datasourceUrl: url.replace(/fresh$/, "case_" + index),
          });
          try {
            await t.test(name, async () => cases[name](await open(copy)));
          } finally {
            await copy.$disconnect();
          }
        }
      } finally {
        await admin.$disconnect();
      }
    },
    // A database that already had tenants: each one got an assignment.
    async (db) => {
      const stays = await db.roomAssignment.findMany({
        where: { roomId: { in: ["old1", "old2", "old3"] } },
        orderBy: { roomId: "asc" },
      });
      assert.deepEqual(
        stays.map((row) => [row.roomId, row.status, row.people]),
        [
          ["old1", "active", 1],
          ["old3", "active", 1],
        ],
      );
    },
  );
});
