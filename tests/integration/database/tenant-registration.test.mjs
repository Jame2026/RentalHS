import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import { generateInvoices } from "../../../src/backend/modules/billing/billing.generator.ts";
import { loadContracts } from "../../../src/backend/modules/billing/billing.repository.ts";
import {
  ledgerRows,
  ledgerTotals,
  reconcile,
} from "../../../src/backend/modules/tenant-ledger/tenant-ledger.repository.ts";
import {
  openPhoto,
  unassignedTenants,
} from "../../../src/backend/modules/tenants/person.repository.ts";
import {
  registerTenant,
  vacantRooms,
} from "../../../src/backend/modules/tenants/registration.repository.ts";
import { tenantRegistrationSchema } from "../../../src/shared/schemas/tenant-registration.schema.ts";

const day = (value) => new Date(value + "T00:00:00Z");
const owner = {
  userId: "default-owner",
  propertyIds: ["default"],
  moneyPropertyIds: ["default"],
};
const staff = { ...owner, moneyPropertyIds: [] };
const today = "2026-11-05";

let keys = 0;
const form = (roomId, extra = {}) =>
  tenantRegistrationSchema.parse({
    requestKey: `00000000-0000-4000-8000-${String(++keys).padStart(12, "0")}`,
    name: "សុខ ដារ៉ា",
    phone: "012 345 678",
    email: "",
    gender: "",
    birthDate: "",
    emergency: { name: "", relationship: "", phone: "" },
    tenantId: "",
    propertyId: "",
    roomId,
    startDate: "2026-11-01",
    endDate: "",
    rent: "120",
    currency: "USD",
    electricity: { serial: "", value: "" },
    water: { serial: "", value: "" },
    fees: [],
    deposit: "",
    advance: "",
    method: "cash",
    reference: "",
    ...extra,
  });
const room = (db, unit, floorId = "default-floor") =>
  db.room.create({ data: { unit, rent: 120, floorId } });
const rejects = (promise, code) =>
  assert.rejects(promise, (error) => error.code === code, code);

async function counts(db) {
  return {
    tenants: await db.tenant.count(),
    contracts: await db.contract.count(),
    meters: await db.meter.count(),
    deposits: await db.deposit.count(),
    payments: await db.payment.count(),
    entries: await db.tenantLedgerEntry.count(),
  };
}

// Contract, readings and charges -> monthly invoice -> ledger -> balance.
async function followsTheLedgerFlow(db) {
  const { id } = await room(db, "R-1");
  const input = form(id, {
    electricity: { serial: "E-1", value: "1200" },
    water: { serial: "W-1", value: "១០០" },
    fees: [{ description: "Internet", amount: "5" }],
    deposit: "100",
    advance: "50.50",
    method: "khqr",
    reference: "KHQR-1",
  });
  const saved = await registerTenant(db, owner, input, today);
  assert.match(saved.receipt, /^REC-2026-/);
  const tenant = await db.tenant.findUniqueOrThrow({
    where: { id: saved.tenantId },
  });
  assert.equal(tenant.name, "សុខ ដារ៉ា");
  assert.equal(tenant.phone, "012 345 678");

  const scope = { tenantId: saved.tenantId, propertyIds: ["default"] };
  const opening = await ledgerTotals(db, scope, "USD", {});
  assert.equal(opening.debit - opening.credit, -5050n);
  assert.equal(opening.depositHeld, 10000n);
  assert.deepEqual(
    (await ledgerRows(db, scope, "USD", {})).map((row) => row.type),
    ["deposit_required", "deposit_received", "advance_payment"],
  );

  // The move-in reading alone is not usage, so billing waits for the next one.
  const [waiting] = await loadContracts(db, ["default"], "2026-11", [
    saved.contractId,
  ]);
  assert.equal(waiting.electricity.meters[0].current, null);

  for (const [serial, value] of [
    ["E-1", "1350"],
    ["W-1", "112"],
  ]) {
    const meter = await db.meter.findUniqueOrThrow({ where: { serial } });
    await db.meterReading.create({
      data: { meterId: meter.id, readingDate: day("2026-11-30"), value },
    });
  }
  // $120 rent + $5 internet + 150 kWh and 12 m³ at 4,000 = $168.50.
  const [bill] = await generateInvoices(
    db,
    {
      actorId: owner.userId,
      propertyIds: ["default"],
      today: "2026-12-01",
      context: {
        period: "2026-11",
        exchangeRate: { rate: "4000", date: "2026-01-01" },
        policy: { proration: "full", applyAdvance: false, dueDays: 7 },
      },
    },
    [{ id: saved.contractId, expectedTotalMinor: 16850n }],
  );
  assert.equal(bill.outcome, "generated");
  const billed = await ledgerTotals(db, scope, "USD", {});
  assert.equal(billed.debit - billed.credit, 16850n - 5050n);
  assert.deepEqual(await reconcile(db, scope), []);

  // Sending the same form again returns the first registration.
  const before = await counts(db);
  assert.deepEqual(await registerTenant(db, owner, input, today), saved);
  assert.deepEqual(await counts(db), before);
  await rejects(
    registerTenant(db, owner, { ...input, name: "Other" }, today),
    "CONFLICT",
  );
}

async function savesAllOrNothing(db) {
  const { id } = await room(db, "R-2");
  const before = await counts(db);
  // The meter number belongs to another room, found after the contract insert.
  await rejects(
    registerTenant(
      db,
      owner,
      form(id, { deposit: "100", water: { serial: "W-1", value: "1" } }),
      today,
    ),
    "CONFLICT",
  );
  // A used payment reference fails last, after the deposit is posted.
  await rejects(
    registerTenant(
      db,
      owner,
      form(id, { deposit: "100", advance: "10", reference: "KHQR-1" }),
      today,
    ),
    "CONFLICT",
  );
  // A reading needs a meter.
  await rejects(
    registerTenant(
      db,
      owner,
      form(id, { water: { serial: "", value: "1" } }),
      today,
    ),
    "INVALID_INPUT",
  );
  assert.deepEqual(await counts(db), before);
}

async function claimsAVacancyOnce(db) {
  const { id } = await room(db, "R-3");
  const results = await Promise.allSettled([
    registerTenant(db, owner, form(id, { name: "First" }), today),
    registerTenant(db, owner, form(id, { name: "Second" }), today),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
  assert.equal(await db.contract.count({ where: { roomId: id } }), 1);

  // The same form sent twice at once saves once and both calls succeed.
  const twin = form((await room(db, "R-4")).id, { advance: "20" });
  const [a, b] = await Promise.all([
    registerTenant(db, owner, twin, today),
    registerTenant(db, owner, twin, today),
  ]);
  assert.deepEqual(a, b);
  assert.equal(
    await db.payment.count({ where: { requestKey: twin.requestKey } }),
    1,
  );
}

async function continuesTheRoomMeter(db) {
  const { id } = await room(db, "R-5");
  const first = await registerTenant(
    db,
    owner,
    form(id, { electricity: { serial: "E-5", value: "10" } }),
    today,
  );
  await db.contract.update({
    where: { id: first.contractId },
    data: { status: "terminated", endDate: day("2026-12-10") },
  });
  const rooms = await vacantRooms(db, ["default"]);
  assert.deepEqual(rooms.find((row) => row.id === id).electricity, {
    serial: "E-5",
    value: "10",
    date: "2026-11-01",
  });
  const next = (startDate, value) =>
    registerTenant(
      db,
      owner,
      form(id, { startDate, electricity: { serial: "", value } }),
      today,
    );
  await rejects(next("2026-12-09", "20"), "CONFLICT"); // overlaps the last stay
  await rejects(next("2026-12-10", "9"), "INVALID_INPUT"); // meter went down
  await next("2026-12-10", "20.5");
  assert.equal(await db.meter.count({ where: { roomId: id } }), 1);
}

async function enforcesAccess(db) {
  const { id } = await room(db, "R-6");
  for (const extra of [
    { rent: "90" },
    { deposit: "100" },
    { advance: "10" },
    { fees: [{ description: "Internet", amount: "5" }] },
  ])
    await rejects(
      registerTenant(db, staff, form(id, extra), today),
      "FORBIDDEN",
    );
  await rejects(
    registerTenant(
      db,
      { ...owner, propertyIds: ["other"], moneyPropertyIds: ["other"] },
      form(id),
      today,
    ),
    "NOT_FOUND",
  );
  const saved = await registerTenant(db, staff, form(id), today);
  assert.equal(saved.receipt, null);
}

const png = (size = 16) => {
  const bytes = new Uint8Array(size);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
};
const photos = () =>
  readdir(path.join(process.env.STORAGE_DIR, "photos")).catch(() => []);

// A person is saved first and gets a room later.
async function assignsARoomLater(db) {
  const before = await counts(db);
  const person = {
    rent: "",
    gender: "female",
    birthDate: "1996-04-12",
    emergency: { name: "Sok Mina", relationship: "Aunt", phone: "098765432" },
  };
  const input = form("", person);
  const saved = await registerTenant(db, staff, input, today, png());
  assert.equal(saved.contractId, null);
  assert.deepEqual(await registerTenant(db, staff, input, today, png()), saved);
  assert.deepEqual(await counts(db), {
    ...before,
    tenants: before.tenants + 1,
  });
  assert.equal((await photos()).length, 1);
  const { tenantId } = saved;
  const row = await db.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  assert.equal(row.gender, "female");
  assert.equal(row.emergencyPhone, "098765432");
  assert.equal(row.propertyId, "default");
  assert.deepEqual(
    (await unassignedTenants(db, ["default"])).map((item) => item.tenantId),
    [tenantId],
  );

  // Nobody reaches the person or the photo from another property.
  const other = { ...owner, propertyIds: ["other"], moneyPropertyIds: [] };
  assert.deepEqual(await unassignedTenants(db, ["other"]), []);
  await rejects(openPhoto(db, ["other"], tenantId), "NOT_FOUND");
  assert.equal((await openPhoto(db, ["default"], tenantId)).type, "image/png");
  await rejects(
    registerTenant(db, other, form("", { ...person, tenantId }), today),
    "NOT_FOUND",
  );
  await rejects(
    registerTenant(
      db,
      staff,
      form("", { rent: "", propertyId: "other" }),
      today,
    ),
    "NOT_FOUND",
  );
  // Two properties and none chosen.
  await rejects(
    registerTenant(
      db,
      { ...owner, propertyIds: ["default", "other"] },
      form("", { rent: "" }),
      today,
    ),
    "INVALID_INPUT",
  );
  // A PDF, or a photo that is too large, is refused and nothing is kept.
  for (const bytes of [
    new TextEncoder().encode("%PDF-1.7"),
    png(2 * 1024 * 1024 + 1),
  ])
    await rejects(
      registerTenant(db, staff, form("", { rent: "" }), today, bytes),
      "INVALID_INPUT",
    );

  // Two rooms at once: the person gets one, and the loser's photo is removed.
  const rooms = [await room(db, "R-7"), await room(db, "R-8")];
  const results = await Promise.allSettled(
    rooms.map(({ id }) =>
      registerTenant(
        db,
        owner,
        form(id, { ...person, rent: "120", tenantId }),
        today,
        png(32),
      ),
    ),
  );
  assert.deepEqual(results.map((result) => result.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
  assert.equal(await db.contractTenant.count({ where: { tenantId } }), 1);
  assert.equal(await db.tenant.count(), before.tenants + 1);
  assert.deepEqual(await unassignedTenants(db, ["default"]), []);
  assert.equal((await photos()).length, 1);
  assert.equal((await openPhoto(db, ["default"], tenantId)).bytes.length, 32);
}

async function verify(db) {
  for (const [utility, unitPrice] of [
    ["electricity", "1000"],
    ["water", "2000"],
  ])
    await db.utilityRate.create({
      data: {
        propertyId: "default",
        utility,
        unitPrice,
        currency: "KHR",
        effectiveFrom: day("2026-01-01"),
      },
    });
  await followsTheLedgerFlow(db);
  await savesAllOrNothing(db);
  await claimsAVacancyOnce(db);
  await continuesTheRoomMeter(db);
  await enforcesAccess(db);
  await assignsARoomLater(db);
}

test("tenant registration feeds billing and the ledger, once and in scope", async () => {
  const storage = await mkdtemp(path.join(tmpdir(), "rhms-photos-"));
  process.env.STORAGE_DIR = storage;
  try {
    await withTestDatabase(verify, async () => {});
  } finally {
    await rm(storage, { recursive: true, force: true });
  }
});
