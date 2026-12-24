import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createSample } from "../../../prisma/seeds/sample.seed.ts";
import { withTestDatabase } from "../../setup/database.mjs";
import { createRentalStore } from "../../../src/backend/database/rentals.ts";
import {
  archiveProperty,
  deleteProperty,
  createProperty,
  restoreProperty,
  updateProperty,
} from "../../../src/backend/modules/properties/property.actions.ts";
import {
  listProperties,
  propertyDetail,
} from "../../../src/backend/modules/properties/property.queries.ts";
import {
  createRoom,
  deleteRoom,
  setMaintenance,
  updateRoom,
} from "../../../src/backend/modules/rooms/room.actions.ts";
import { openRoomPhoto } from "../../../src/backend/modules/rooms/room.photos.ts";
import {
  roomDetail,
  roomFormOptions,
} from "../../../src/backend/modules/rooms/room.queries.ts";
import {
  registerTenant,
  vacantRooms,
} from "../../../src/backend/modules/tenants/registration.repository.ts";
import {
  addPropertyFile,
  openPropertyFile,
  removePropertyFile,
} from "../../../src/backend/modules/properties/property.files.ts";
import { calculateContract } from "../../../src/backend/modules/billing/billing.calculator.ts";
import { generateInvoices } from "../../../src/backend/modules/billing/billing.generator.ts";
import {
  loadContracts,
  loadRates,
} from "../../../src/backend/modules/billing/billing.repository.ts";
import { billedMeters } from "../../../src/backend/modules/contracts/contract.repository.ts";
import { propertyBilling, propertyInput } from "../../fixtures/property.ts";
import { propertyRoomsSchema } from "../../../src/shared/schemas/property.schema.ts";
import { tenantRegistrationSchema } from "../../../src/shared/schemas/tenant-registration.schema.ts";
import { localDate } from "../../../src/shared/utils/date.ts";

const today = localDate();
const shift = (days) =>
  new Date(Date.parse(today) + days * 864e5).toISOString().slice(0, 10);
const day = (value) => new Date(value + "T00:00:00Z");
const rejects = (promise, code) =>
  assert.rejects(promise, (error) => error.code === code, code);
const userId = "default-owner";
const creator = { userId, organizationId: "org-default-owner" };
const query = (values = {}) => propertyRoomsSchema.parse(values);

const all = (id) => ({
  readable: [id],
  roomManaged: [id],
  editable: [id],
  managed: [id],
  billing: [id],
  contracts: [id],
});
const detail = (db, id, values, scope = all(id)) =>
  propertyDetail(db, scope, id, query(values));

const fields = propertyInput;
let typeId;
const roomInput = (propertyId, unit, extra = {}) => ({
  propertyId,
  unit,
  floor: "1",
  roomTypeId: typeId,
  capacity: "2",
  rent: "100.50",
  currency: "USD",
  electricityMeter: "",
  waterMeter: "",
  notes: "",
  tenant: "",
  ...extra,
});
const lease = (db, roomId, startDate, extra = {}) =>
  db.contract.create({
    data: {
      roomId,
      status: "active",
      startDate: day(startDate),
      rent: "100.50",
      tenants: {
        create: { isPrimary: true, tenant: { create: { name: "Sok Dara" } } },
      },
      ...extra,
    },
  });
async function block(db, extra) {
  const id = await createProperty(db, creator, fields(extra));
  const actor = { userId, propertyIds: [id] };
  return {
    id,
    actor,
    room: (unit, values) => createRoom(db, actor, roomInput(id, unit, values)),
  };
}
const actions = async (db, entityId) =>
  (
    await db.auditLog.findMany({
      where: { entityId },
      orderBy: { createdAt: "asc" },
    })
  ).map((row) => row.action);

async function sampleTotals(db) {
  const id = await db.$transaction(createSample);
  assert.equal(await db.$transaction(createSample), null);
  const property = await detail(db, id);
  assert.deepEqual(property.summary, {
    rooms: 9,
    occupied: 6,
    available: 2,
    reserved: 0,
    maintenance: 1,
    occupancy: 67,
  });
  assert.deepEqual(property.rentRoll, [
    { currency: "USD", totalMinor: "189000" },
  ]);
  assert.equal(property.blockers.length, 6);
  assert.deepEqual(
    property.rooms.map((room) => room.unit),
    ["101", "102", "103", "201", "202", "203", "301", "302", "303"],
  );
  const filtered = await detail(db, id, { status: "maintenance" });
  assert.deepEqual(
    filtered.rooms.map((room) => room.unit),
    ["303"],
  );
  // The cards never follow the filter.
  assert.equal(filtered.summary.rooms, 9);
  assert.equal((await detail(db, id, { q: "sok dara" })).total, 1);
}

async function emptyAndMixed(db) {
  const { id, room } = await block(db);
  const empty = await detail(db, id);
  assert.equal(empty.code, "PROP-002");
  assert.equal(empty.summary.occupancy, 0);
  assert.deepEqual(empty.rentRoll, []);
  assert.deepEqual([empty.floors, empty.highestFloorUsed], [3, 0]);
  await room("1", { rent: "0.10" });
  await room("2", { rent: "0.20" });
  await room("3", { rent: "600000", currency: "KHR" });
  const mixed = await detail(db, id);
  assert.deepEqual(mixed.rentRoll, [
    { currency: "USD", totalMinor: "30" },
    { currency: "KHR", totalMinor: "600000" },
  ]);
  // Without contracts:read there are no totals.
  const staff = await detail(db, id, {}, { ...all(id), contracts: [] });
  assert.equal(staff.rentRoll, null);
  // Rooms outside the caller's reach do not exist.
  assert.equal(await detail(db, id, {}, all("default")), null);
}

async function statuses(db) {
  const { id, actor, room } = await block(db);
  const [free, broken, late, soon, agreed] = [
    await room("10", { floor: "2" }),
    await room("2", { floor: "2" }),
    await room("late"),
    await room("soon"),
    await room("agreed"),
  ];
  await setMaintenance(db, actor, broken, true);
  // Past its end date, but the tenant has not checked out.
  await lease(db, late, shift(-60), { endDate: day(shift(-5)) });
  await lease(db, soon, shift(5));
  await lease(db, agreed, today, { rent: "90" });
  const property = await detail(db, id);
  const by = Object.fromEntries(property.rooms.map((row) => [row.id, row]));
  assert.equal(by[free].status, "available");
  assert.equal(by[broken].status, "maintenance");
  assert.equal(by[late].status, "occupied");
  assert.equal(by[late].tenant, "Sok Dara");
  assert.equal(by[late].contractRent, null);
  assert.deepEqual(by[agreed].contractRent, { minor: "9000", currency: "USD" });
  assert.deepEqual(
    [by[soon].status, by[soon].tenant, by[soon].movesIn],
    ["reserved", "", shift(5)],
  );
  assert.deepEqual(
    property.rooms.slice(-2).map((row) => row.unit),
    ["2", "10"],
  );
  const { rooms, occupied, available, maintenance } = property.summary;
  assert.deepEqual([rooms, occupied, available, maintenance], [5, 2, 1, 1]);

  // The rooms page and the property list say the same.
  const store = createRentalStore(db);
  for (const row of await store.list([id]))
    assert.equal(row.status, by[row.id].status, row.unit);
  const [listed] = await listProperties(db, [id]);
  assert.deepEqual([listed.occupied, listed.available], [2, 1]);

  // Only the free room can be rented, or put under maintenance.
  assert.deepEqual(
    (await vacantRooms(db, [id])).map((row) => row.id),
    [free],
  );
  await rejects(setMaintenance(db, actor, late, true), "CONFLICT");
  await rejects(setMaintenance(db, actor, soon, true), "CONFLICT");
  const assign = (roomId) =>
    store.changeTenant(
      { where: { id: roomId, tenant: "" }, data: { tenant: "New" } },
      [id],
    );
  assert.equal(await assign(broken), 0);
  assert.equal(await assign(soon), 0);
  await setMaintenance(db, actor, broken, false);
  assert.equal(await assign(broken), 1);
  assert.deepEqual(await actions(db, broken), [
    "room.create",
    "room.maintenance.start",
    "room.maintenance.end",
  ]);
  const scope = { readable: [id], managed: [id], contracts: [] };
  const seen = await roomDetail(db, scope, agreed);
  assert.deepEqual(
    [seen.status, seen.contractId, seen.contractRent, seen.canSetMaintenance],
    ["occupied", null, null, false],
  );
  assert.equal(await roomDetail(db, { ...scope, readable: [] }, agreed), null);
}

async function rooms(db) {
  const { id, actor, room } = await block(db);
  const other = await block(db);
  const first = await room("a1", {
    floor: "3",
    electricityMeter: "PE-1",
    waterMeter: "PW-1",
  });
  const saved = await db.room.findUniqueOrThrow({
    where: { id: first },
    include: { floor: true, meters: true },
  });
  assert.equal(saved.propertyId, id);
  assert.equal(saved.floor.number, 3);
  assert.equal(saved.rent.toFixed(2), "100.50");
  assert.equal(saved.meters.length, 2);
  // Taken on every floor of the property, in any letter case.
  await rejects(room("A1", { floor: "1" }), "CONFLICT");
  const ground = await other.room("A1", {
    floor: "0",
    electricityMeter: "PE-1",
    lastElectricReading: "123.45",
    lastMeterReadingDate: "2026-01-01",
    status: "maintenance",
    rent: "0",
    defaultDeposit: "0",
    areaSqm: "24.5",
    hasBalcony: true,
    waterRateOverride: "0",
    galleryImages: "https://example.org/1.jpg",
  });
  const profile = await roomDetail(
    db,
    { readable: [other.id], managed: [other.id], contracts: [] },
    ground,
  );
  assert.equal(profile.floor, 0);
  assert.equal(profile.status, "maintenance");
  assert.equal(profile.profile.defaultDeposit, "0");
  assert.equal(profile.profile.waterRateOverride, "0");
  assert.equal(profile.profile.hasBalcony, true);
  assert.equal(profile.meters[0].value, "123.45");
  assert.deepEqual(profile.profile.galleryImages, [
    "https://example.org/1.jpg",
  ]);
  await rejects(room("a2", { electricityMeter: "PE-1" }), "CONFLICT");
  await rejects(room("a3", { floor: "4" }), "INVALID_INPUT");
  await rejects(createRoom(db, actor, roomInput(other.id, "a4")), "NOT_FOUND");
  const race = await Promise.allSettled([room("race"), room("RACE")]);
  assert.deepEqual(race.map((result) => result.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
  const options = await roomFormOptions(db, [id]);
  assert.deepEqual(options.properties[0].floors, [1, 2, 3, 0]);

  // More than 25 rooms come in pages.
  for (let number = 1; number <= 26; number++) await room("p" + number);
  const second = await detail(db, id, { page: 2 });
  assert.deepEqual([second.total, second.rooms.length], [28, 3]);
  assert.equal((await detail(db, id, { page: 99 })).page, 2);
}

async function edits(db) {
  const { id, actor, room } = await block(db, { code: "EDIT-1" });
  await rejects(
    createProperty(db, creator, fields({ code: "EDIT-1" })),
    "CONFLICT",
  );
  await room("1", { floor: "2" });
  const version = async () => (await detail(db, id)).version;
  const edit = async (values, from) =>
    updateProperty(db, actor, id, {
      ...fields({ code: "EDIT-1", billing: null, ...values }),
      version: from ?? (await version()),
    });
  const old = await version();
  await rejects(edit({ floors: "1" }), "CONFLICT");
  await edit({ floors: "2", name: "Renamed" });
  assert.equal((await detail(db, id)).floors, 2);
  await rejects(edit({ name: "Stale" }, old), "CONFLICT");
  await rejects(edit({ code: "PROP-001" }), "CONFLICT");
  await edit({ floors: "5", name: "Renamed" });
  const property = await detail(db, id);
  assert.deepEqual([property.name, property.floors], ["Renamed", 5]);
  const last = await db.auditLog.findFirstOrThrow({
    where: { entityId: id },
    orderBy: { createdAt: "desc" },
  });
  assert.deepEqual(last.metadata.changed, ["floors"]);
  // The creator owns it.
  const membership = await db.membership.findFirstOrThrow({
    where: { propertyId: id },
    include: { role: true },
  });
  assert.deepEqual(
    [membership.userId, membership.role.code],
    [userId, "owner"],
  );
}

const registration = (roomId) =>
  tenantRegistrationSchema.parse({
    requestKey: crypto.randomUUID(),
    name: "Chan Dara",
    phone: "012 345 678",
    email: "",
    gender: "",
    birthDate: "",
    emergency: { name: "", relationship: "", phone: "" },
    tenantId: "",
    propertyId: "",
    roomId,
    startDate: today,
    endDate: "",
    rent: "100.50",
    currency: "USD",
    electricity: { serial: "", value: "" },
    water: { serial: "", value: "" },
    fees: [],
    deposit: "",
    advance: "",
    method: "cash",
    reference: "",
  });

async function softDeletion(db) {
  const { id, actor } = await block(db);
  await rejects(deleteProperty(db, actor, id), "CONFLICT");
  await archiveProperty(db, actor, id);
  await deleteProperty(db, actor, id);
  const record = await db.property.findUniqueOrThrow({
    where: { id },
    include: { floors: true },
  });
  assert.ok(record.deletedAt);
  assert.ok(record.floors.length);
  assert.deepEqual(await listProperties(db, [id], true), []);
  await rejects(restoreProperty(db, actor, id), "NOT_FOUND");
}

async function archiving(db) {
  const { id, actor, room } = await block(db);
  const owner = { ...actor, moneyPropertyIds: [id] };
  const store = createRentalStore(db);
  const first = await room("1");
  const second = await room("2");
  const active = await lease(db, first, shift(-10));
  await rejects(archiveProperty(db, actor, id), "CONFLICT");
  assert.deepEqual((await detail(db, id)).blockers, [
    { roomId: first, unit: "1" },
  ]);
  const end = () =>
    db.contract.updateMany({
      where: { room: { propertyId: id } },
      data: { status: "terminated" },
    });
  await end();
  // One that starts later blocks too.
  await lease(db, second, shift(30));
  await rejects(archiveProperty(db, actor, id), "CONFLICT");
  await end();
  await archiveProperty(db, actor, id);
  await archiveProperty(db, actor, id);

  // Hidden from the list and room selection, with nothing deleted.
  assert.deepEqual(await listProperties(db, [id]), []);
  assert.equal((await listProperties(db, [id], true)).length, 1);
  assert.deepEqual(await store.list([id]), []);
  assert.deepEqual(await vacantRooms(db, [id]), []);
  assert.deepEqual((await roomFormOptions(db, [id])).properties, []);
  assert.ok(await db.contract.findUnique({ where: { id: active.id } }));
  const property = await detail(db, id);
  assert.deepEqual(property.can, {
    addRoom: false,
    edit: false,
    billing: false,
    archive: true,
  });
  assert.equal(property.summary.rooms, 2);

  // And nothing new can start in it.
  await rejects(room("3"), "CONFLICT");
  await rejects(registerTenant(db, owner, registration(first)), "CONFLICT");
  await rejects(setMaintenance(db, actor, first, true), "CONFLICT");
  await rejects(
    updateProperty(db, actor, id, {
      ...fields({ code: property.code, billing: null }),
      version: property.version,
    }),
    "CONFLICT",
  );
  assert.equal(
    await store.changeTenant(
      { where: { id: first, tenant: "" }, data: { tenant: "New" } },
      [id],
    ),
    0,
  );
  await restoreProperty(db, actor, id);
  assert.equal((await listProperties(db, [id])).length, 1);
  assert.deepEqual(await actions(db, id), [
    "property.create",
    "property.archive",
    "property.restore",
  ]);
  await rejects(
    archiveProperty(db, { userId, propertyIds: ["default"] }, id),
    "NOT_FOUND",
  );

  // Archiving and a new contract at the same moment: only one can win.
  const race = await Promise.allSettled([
    archiveProperty(db, actor, id),
    registerTenant(db, owner, registration(first)),
  ]);
  assert.deepEqual(race.map((result) => result.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
}

// Rates, fees, vehicles, flat water and the due day reach the invoice, and a
// later change leaves it alone.
async function billing(db) {
  const today = "2026-12-01";
  const period = "2026-11";
  const terms = propertyBilling({
    waterBasis: "person",
    waterRate: "3",
    trashFee: "1",
    wifiFee: "5",
    motorbikeFee: "2",
    dueDay: "31",
    graceDays: "0",
  });
  const id = await createProperty(
    db,
    creator,
    fields({ billing: terms }),
    today,
  );
  const actor = { userId, propertyIds: [id] };
  const roomId = await createRoom(
    db,
    actor,
    roomInput(id, "1", {
      electricityMeter: "BE-1",
      waterMeter: "BW-1",
      lastMeterReadingDate: "2026-01-01",
    }),
  );
  const contract = await lease(db, roomId, "2026-01-01", { motorbikes: 2 });
  await db.contractOccupant.createMany({
    // The contract tenant already has an occupant row from the database trigger.
    data: ["2026-11-10", "2026-12-01"].map((from, index) => ({
      contractId: contract.id,
      name: "Person " + index,
      relationship: "family",
      stayFrom: day(from),
    })),
  });
  const meter = await db.meter.findFirstOrThrow({
    where: { roomId, utility: "electricity" },
  });
  await db.meterReading.createMany({
    data: [
      ["2026-10-31", "100"],
      ["2026-11-30", "250"],
    ].map(([date, value]) => ({
      meterId: meter.id,
      readingDate: day(date),
      value,
    })),
  });
  const context = {
    period,
    exchangeRate: null,
    policy: { proration: "full", applyAdvance: false, dueDays: 7 },
  };
  const bill = async () => {
    const [row] = await loadContracts(db, [id], period);
    return calculateContract(row, context);
  };
  const calc = await bill();
  assert.deepEqual(calc.issues, []);
  // Rent 100.50, trash 1, WiFi 5, two motorbikes 4, 150 kWh 37.50, and water
  // for the two people who lived there in November 6.
  assert.equal(calc.totalMinor, 15400n);
  assert.deepEqual([calc.water.usage, calc.water.unit], ["2", "person"]);
  assert.deepEqual(
    (await billedMeters(db, contract.id, today)).map((row) => row.utility),
    ["electricity"],
  );

  await db.room.update({
    where: { id: roomId },
    data: {
      electricityRateOverride: "0.2",
      waterRateOverride: "1",
      trashFeeOverride: "0",
      wifiFeeOverride: "3",
    },
  });
  // 100.50 rent + 30 electricity + 2 water + 3 Wi-Fi + 4 parking.
  assert.equal((await bill()).totalMinor, 13950n);
  await db.contract.update({
    where: { id: contract.id },
    data: { electricityRate: "0" },
  });
  assert.equal((await bill()).totalMinor, 10950n);
  await db.contract.update({
    where: { id: contract.id },
    data: { electricityRate: null },
  });
  await db.room.update({
    where: { id: roomId },
    data: {
      electricityRateOverride: null,
      waterRateOverride: null,
      trashFeeOverride: null,
      wifiFeeOverride: null,
    },
  });

  // 0 cancels a default, and the contract's own water rate needs readings.
  await db.contractFee.create({
    data: {
      contractId: contract.id,
      kind: "trash",
      description: "Trash",
      amountMinor: 0n,
    },
  });
  assert.equal((await bill()).totalMinor, 15300n);
  await db.contract.update({
    where: { id: contract.id },
    data: { waterRate: "1" },
  });
  assert.equal((await bill()).status, "missingReadings");
  await db.contract.update({
    where: { id: contract.id },
    data: { waterRate: null },
  });
  await generateInvoices(
    db,
    { actorId: userId, propertyIds: [id], today, context },
    [{ id: contract.id, expectedTotalMinor: 15300n }],
  );
  const invoice = () =>
    db.invoice.findFirstOrThrow({
      where: { contractId: contract.id },
      include: { items: { orderBy: { id: "asc" } } },
    });
  const before = await invoice();
  assert.equal(before.dueDate.toISOString().slice(0, 10), "2026-12-31");

  const version = async () => (await detail(db, id)).version;
  const edit = async (values, mayBill) =>
    updateProperty(
      db,
      actor,
      id,
      { ...fields({ code: "BILL-1", ...values }), version: await version() },
      mayBill,
      "2026-12-15",
    );
  const next = {
    ...terms,
    electricityRate: "0.30",
    waterBasis: "room",
    trashFee: "2",
  };
  await rejects(edit({ billing: next }, false), "FORBIDDEN");
  await edit({ billing: next }, true);
  assert.deepEqual(await invoice(), before);
  const rate = async (utility, date) =>
    (await loadRates(db, [id], day(date))).get(id + ":" + utility);
  assert.equal((await rate("electricity", "2026-11-30")).unitPrice, "0.25");
  assert.equal((await rate("electricity", "2026-12-31")).unitPrice, "0.3");
  assert.equal((await rate("water", "2026-12-31")).basis, "room");
  const audit = await db.auditLog.findFirstOrThrow({
    where: { entityId: id, action: "property.update" },
  });
  assert.deepEqual(audit.metadata.changed.sort(), [
    "code",
    "electricityRate",
    "trashFee",
    "waterBasis",
  ]);

  // Without billing the rates and fees stay. Nothing changed, so no new rate.
  await edit({ billing: null, name: "Managed" }, false);
  await edit({ billing: next, name: "Managed" }, true);
  assert.equal(await db.utilityRate.count({ where: { propertyId: id } }), 4);
  const saved = await detail(db, id);
  assert.deepEqual(saved.profile.billing, {
    ...next,
    electricityRate: "0.3",
    graceDays: "0",
  });
  // Staff get neither the billing details nor the owner's contacts.
  const staff = await detail(db, id, {}, { ...all(id), contracts: [] });
  assert.equal(staff.profile.billing, null);
  assert.deepEqual(
    [staff.profile.ownerName, staff.profile.ownerPhone],
    ["", ""],
  );
}

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function files(db) {
  const directory = await mkdtemp(path.join(tmpdir(), "rhms-files-"));
  const previous = process.env.STORAGE_DIR;
  process.env.STORAGE_DIR = directory;
  try {
    const { id, actor } = await block(db);
    const owner = { ...actor, billingPropertyIds: [id] };
    const manager = { ...actor, billingPropertyIds: [] };
    const add = (who, kind, bytes = png, extra = {}) =>
      addPropertyFile(
        db,
        who,
        id,
        { kind, title: "", expiresOn: "", ...extra },
        { name: "../a photo.exe", bytes },
      );
    const first = await add(manager, "cover");
    const second = await add(manager, "cover");
    const paper = await add(manager, "legal", Buffer.from("%PDF-1.7\n%%EOF"), {
      title: "Licence",
      expiresOn: "2020-01-01",
    });
    await rejects(
      add(manager, "cover", Buffer.from("%PDF-1.7")),
      "INVALID_INPUT",
    );
    await rejects(
      add(manager, "gallery", Buffer.from("<svg/>")),
      "INVALID_INPUT",
    );
    // Tenants pay to this code, so only who sets the account may change it.
    await rejects(add(manager, "payment_qr"), "FORBIDDEN");
    const qr = await add(owner, "payment_qr");
    await rejects(removePropertyFile(db, manager, id, qr), "FORBIDDEN");
    // The replaced cover is gone from disk too.
    assert.equal((await readdir(path.join(directory, "properties"))).length, 3);
    const shown = (await detail(db, id)).files;
    assert.deepEqual(
      shown.map((file) => [file.kind, file.image, file.expired]),
      [
        ["cover", true, false],
        ["legal", false, true],
        ["payment_qr", true, false],
      ],
    );
    assert.ok(!shown[0].fileName.includes("/"));
    const staff = { readable: [id], editable: [] };
    const open = (scope, fileId, where = id) =>
      openPropertyFile(db, scope, where, fileId);
    assert.deepEqual((await open(staff, second)).bytes, png);
    await rejects(open(staff, first), "NOT_FOUND");
    await rejects(open(staff, paper), "NOT_FOUND");
    await rejects(
      open({ ...staff, readable: ["default"] }, second),
      "NOT_FOUND",
    );
    assert.equal(
      (await detail(db, id, {}, { ...all(id), editable: [] })).files.length,
      2,
    );
    await removePropertyFile(db, manager, id, paper);
    assert.equal(await db.propertyFile.count({ where: { propertyId: id } }), 2);
    await archiveProperty(db, actor, id);
    await rejects(add(owner, "gallery"), "CONFLICT");
  } finally {
    if (previous === undefined) delete process.env.STORAGE_DIR;
    else process.env.STORAGE_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
}

async function roomChanges(db) {
  const { id, actor, room } = await block(db);
  const stranger = { userId, propertyIds: ["default"] };
  const first = await room("e1", { electricityMeter: "EM-1", notes: "old" });
  const second = await room("e2", { areaSqm: "20" });
  const saved = (roomId) =>
    db.room.findUniqueOrThrow({ where: { id: roomId } });
  const edit = async (roomId, extra = {}) => {
    const { propertyId, tenant, ...values } = roomInput(id, "e1");
    assert.ok(propertyId && tenant === "");
    return {
      ...values,
      electricityMeter: "EM-1",
      version: (await saved(roomId)).updatedAt.toISOString(),
      ...extra,
    };
  };
  const stale = await edit(first);
  await updateRoom(
    db,
    actor,
    first,
    await edit(first, {
      unit: "E1",
      floor: "2",
      rent: "150",
      waterMeter: "WM-1",
      electricityMeter: "EM-9",
      status: "maintenance",
    }),
  );
  const after = await db.room.findUniqueOrThrow({
    where: { id: first },
    include: { floor: true, meters: { orderBy: { serial: "asc" } } },
  });
  assert.deepEqual(
    [after.unit, after.floor.number, after.rent.toFixed(2), after.maintenance],
    ["E1", 2, "150.00", true],
  );
  assert.equal(after.notes, null);
  assert.deepEqual(
    after.meters.map((meter) => meter.serial),
    ["EM-9", "WM-1"],
  );
  const log = await db.auditLog.findFirstOrThrow({
    where: { entityId: first, action: "room.update" },
  });
  assert.deepEqual(log.metadata.changed.sort(), [
    "electricityMeter",
    "floorId",
    "maintenance",
    "notes",
    "rent",
    "unit",
    "waterMeter",
  ]);

  const good = { electricityMeter: "EM-9", waterMeter: "WM-1" };
  const change = async (extra, by = actor) =>
    updateRoom(db, by, first, await edit(first, { ...good, ...extra }));
  await rejects(updateRoom(db, actor, first, stale), "CONFLICT");
  await rejects(change({}, stranger), "NOT_FOUND");
  await rejects(change({ unit: "E2" }), "CONFLICT");
  await rejects(change({ floor: "9" }), "INVALID_INPUT");
  await rejects(change({ electricityMeter: "" }), "INVALID_INPUT");
  // Optional fields left out stay as they were.
  await updateRoom(
    db,
    actor,
    second,
    await edit(second, { unit: "e2", electricityMeter: "" }),
  );
  assert.equal((await saved(second)).areaSqm.toString(), "20");

  // A contract keeps its currency and blocks deletion.
  await change({ status: "available" });
  const contract = await lease(db, first, "2026-01-01");
  await rejects(change({ currency: "KHR", rent: "600000" }), "CONFLICT");
  await rejects(change({ status: "maintenance" }), "CONFLICT");
  await change({ rent: "175" });
  assert.equal(
    (
      await db.contract.findUniqueOrThrow({ where: { id: contract.id } })
    ).rent.toFixed(2),
    "100.50",
  );
  await rejects(deleteRoom(db, actor, first), "CONFLICT");
  await db.contract.update({
    where: { id: contract.id },
    data: { status: "terminated", endDate: day("2026-06-01") },
  });
  await rejects(deleteRoom(db, stranger, first), "NOT_FOUND");
  // The history stays, so the room is only hidden.
  await deleteRoom(db, actor, first);
  assert.ok((await saved(first)).archivedAt);
  assert.equal(await db.contract.count({ where: { roomId: first } }), 1);
  await rejects(deleteRoom(db, actor, first), "NOT_FOUND");
  await rejects(change({}), "NOT_FOUND");
  const listed = await createRentalStore(db).list([id], [], [id]);
  assert.deepEqual(
    listed.map((row) => [row.id, row.canEdit]),
    [[second, true]],
  );

  // One that was never used goes with its meters, and its number is free.
  const unused = await room("e3", {
    waterMeter: "WM-3",
    lastWaterReading: "5",
  });
  await deleteRoom(db, actor, unused);
  assert.equal(await db.room.count({ where: { id: unused } }), 0);
  assert.equal(await db.meter.count({ where: { roomId: unused } }), 0);
  await room("e3", { waterMeter: "WM-3" });

  // Equipment has to leave first.
  await db.assetItem.create({
    data: {
      propertyId: id,
      roomId: second,
      name: "Fan",
      category: "FURNITURE",
      locationType: "ROOM",
      currency: "USD",
      createdById: userId,
    },
  });
  await rejects(deleteRoom(db, actor, second), "CONFLICT");
}

async function roomPhotos(db) {
  const directory = await mkdtemp(path.join(tmpdir(), "rhms-rooms-"));
  const previous = process.env.STORAGE_DIR;
  process.env.STORAGE_DIR = directory;
  const stored = () => readdir(path.join(directory, "rooms")).catch(() => []);
  const jpg = (byte) => new Uint8Array([0xff, 0xd8, 0xff, byte]);
  const link = "https://example.org/1.jpg";
  try {
    const { id, actor } = await block(db);
    const input = (extra) => roomInput(id, "f1", extra);
    const photos = { cover: jpg(1), gallery: [jpg(2), jpg(3)] };
    const first = await createRoom(
      db,
      actor,
      input({ galleryImages: link }),
      photos,
    );
    const saved = () => db.room.findUniqueOrThrow({ where: { id: first } });
    const { coverImageUrl: cover, galleryImages: gallery } = await saved();
    assert.equal(gallery[0], link);
    assert.equal(gallery.length, 3);
    assert.equal((await stored()).length, 3);

    // Only people who may read the room see its photos.
    const name = (url) => url.split("/").at(-1);
    const seen = await openRoomPhoto(db, [id], first, name(cover));
    assert.deepEqual([...seen.bytes], [...jpg(1)]);
    assert.equal(seen.type, "image/jpeg");
    await rejects(
      openRoomPhoto(db, ["default"], first, name(cover)),
      "NOT_FOUND",
    );
    await rejects(openRoomPhoto(db, [id], first, "../x"), "NOT_FOUND");

    // Nothing is left behind when the save fails.
    await rejects(createRoom(db, actor, input(), photos), "CONFLICT");
    // Not a picture, too large, too many, and another room's photo.
    for (const [extra, files] of [
      [{}, { cover: new Uint8Array([1, 2, 3]), gallery: [] }],
      [
        {},
        {
          cover: Buffer.concat([jpg(1), Buffer.alloc(2 * 1024 * 1024)]),
          gallery: [],
        },
      ],
      [{}, { cover: null, gallery: Array(21).fill(jpg(1)) }],
      [{ coverImageUrl: cover }, undefined],
    ])
      await rejects(
        createRoom(db, actor, { ...input(extra), unit: "f2" }, files),
        "INVALID_INPUT",
      );
    assert.equal((await stored()).length, 3);

    // A new cover replaces the old, and a dropped photo loses its file.
    const edit = async (extra) => {
      const values = input();
      delete values.propertyId;
      delete values.tenant;
      return {
        ...values,
        version: (await saved()).updatedAt.toISOString(),
        ...extra,
      };
    };
    await updateRoom(
      db,
      actor,
      first,
      await edit({ coverImageUrl: "", galleryImages: gallery[2] }),
      { cover: jpg(4), gallery: [] },
    );
    const after = await saved();
    assert.notEqual(after.coverImageUrl, cover);
    assert.deepEqual(after.galleryImages, [gallery[2]]);
    assert.deepEqual(
      (await stored()).sort(),
      [after.coverImageUrl, gallery[2]].map(name).sort(),
    );
    // Photos left out of an edit stay.
    await updateRoom(db, actor, first, await edit());
    assert.equal((await saved()).coverImageUrl, after.coverImageUrl);
    assert.equal((await stored()).length, 2);

    await deleteRoom(db, actor, first);
    assert.equal((await stored()).length, 0);
  } finally {
    if (previous === undefined) delete process.env.STORAGE_DIR;
    else process.env.STORAGE_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
}

test("property totals, room statuses, edits and archiving", async (t) => {
  await withTestDatabase(
    async (db) => {
      typeId = (await db.roomType.findFirstOrThrow()).id;
      for (const run of [
        emptyAndMixed,
        sampleTotals,
        statuses,
        rooms,
        roomChanges,
        roomPhotos,
        edits,
        archiving,
        softDeletion,
        billing,
        files,
      ])
        await t.test(run.name, () => run(db));
    },
    async () => {},
  );
});
