import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../setup/database.mjs";
import { createRoom } from "../../../src/backend/modules/rooms/room.actions.ts";
import { createRentalStore } from "../../../src/backend/database/rentals.ts";

import { verifyAuthentication } from "../../setup/authentication.mjs";
import { verifyAuthorization } from "../../setup/authorization.mjs";

const rental = (id, unit, tenant, rentMinor) => ({
  id,
  unit,
  tenant,
  rentMinor,
  currency: "USD",
  status: tenant ? "occupied" : "available",
  movesIn: null,
  property: "Rental House",
  floor: 1,
  type: null,
  coverImageUrl: null,
  capacity: null,
});
async function ownerMembership(db) {
  const rows = await db.membership.findMany({
    select: {
      userId: true,
      propertyId: true,
      role: { select: { code: true } },
    },
  });
  assert.deepEqual(rows, [
    { userId: "default-owner", propertyId: "default", role: { code: "owner" } },
  ]);
}
async function verifyFresh(db, url) {
  const tables =
    await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`;
  assert.equal(tables.length, 56);
  assert.equal(await db.authThrottle.count(), 0);
  const owner = await db.user.findUniqueOrThrow({
    where: { id: "default-owner" },
  });
  assert.equal(owner.disabledAt, null);
  assert.equal(owner.passwordHash, null);
  assert.equal(await db.property.count(), 1);
  assert.equal(await db.room.count(), 0);
  assert.equal(await db.tenant.count(), 0);
  assert.equal(await db.rolePermission.count(), 46);
  await ownerMembership(db);
  await verifyAuthentication(db, url);
  await verifyAuthorization(db, url);
}

test("PostgreSQL migrations, seed reruns, concurrent assignments and billing relationships", async () => {
  await withTestDatabase(verifyFresh, async (db) => {
    const tables =
      await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`;
    assert.equal(tables.length, 56);
    assert.equal(await db.userRole.count(), 0);
    await ownerMembership(db);
    assert.equal(await db.rolePermission.count(), 46);
    assert.equal(await db.setting.count(), 3);
    assert.equal(await db.tenant.count(), 2);
    const store = createRentalStore(db);
    const own = ["default"];
    assert.deepEqual(await store.list(own), [
      rental("old1", "A", "Dara", "25000"),
      rental("old2", "B", "", "18000"),
      rental("old3", "C", "Dara", "28000"),
    ]);
    // Tenant IDs for ledger links appear only where ledgers may be opened.
    const ledgers = async (ledgerIn) =>
      (await store.list(own, ledgerIn)).map((row) => !!row.ledgerTenantId);
    assert.deepEqual(await ledgers(own), [true, false, true]);
    assert.deepEqual(await ledgers(["other"]), [false, false, false]);
    const original = await db.contract.findFirstOrThrow({
      where: { roomId: "old1" },
    });
    assert.equal(original.startDate.toISOString().slice(0, 10), "2026-02-01");
    assert.deepEqual(await store.list(["other"]), []);
    assert.equal(await store.find("old1", ["other"]), null);
    // The property migration numbered the old property and placed its rooms.
    const property = await db.property.findUniqueOrThrow({
      where: { id: "default" },
    });
    assert.equal(property.code, "PROP-001");
    assert.equal(await db.room.count({ where: { propertyId: "default" } }), 3);
    const actor = { userId: "default-owner", propertyIds: own };
    const type = await db.roomType.findFirstOrThrow();
    const room = {
      id: await createRoom(db, actor, {
        propertyId: "default",
        unit: "D",
        floor: "1",
        roomTypeId: type.id,
        capacity: "2",
        rent: "350",
        currency: "USD",
        electricityMeter: "",
        waterMeter: "",
        notes: "",
        tenant: "Lin",
      }),
    };
    assert.equal((await store.find(room.id, own)).tenant, "Lin");
    const update = (id, previous, tenant, propertyIds = own) =>
      store.changeTenant(
        { where: { id, tenant: previous }, data: { tenant } },
        propertyIds,
      );
    assert.equal(await update("old1", "Dara", "Outsider", ["other"]), 0);
    assert.equal(await update("old1", "Dara", "Dara S"), 1);
    assert.equal(await update("old1", "Dara", "stale"), 0);
    assert.equal((await store.find("old3", own)).tenant, "Dara");
    assert.equal(await update("old1", "Dara S", ""), 1);
    assert.equal((await store.find("old1", own)).tenant, "");
    assert.equal(
      (await db.contract.findUniqueOrThrow({ where: { id: original.id } }))
        .status,
      "terminated",
    );
    const results = await Promise.all([
      update("old2", "", "A"),
      update("old2", "", "B"),
    ]);
    assert.deepEqual(results.sort(), [0, 1]);
    assert.equal(
      await db.contract.count({ where: { roomId: "old2", status: "active" } }),
      1,
    );
    const meter = await db.meter.create({
      data: { roomId: room.id, serial: "M1", utility: "water" },
    });
    const date = new Date("2026-03-01T00:00:00Z");
    const reading = { meterId: meter.id, readingDate: date, value: "100.25" };
    await db.meterReading.create({ data: reading });
    await assert.rejects(db.meterReading.create({ data: reading }), {
      code: "P2002",
    });
    const contract = await db.contract.findFirstOrThrow({
      where: { roomId: "old3" },
    });
    const signer = await db.contractTenant.findFirstOrThrow({
      where: { contractId: contract.id },
    });
    await db.contractTenant.create({
      data: {
        contract: { connect: { id: contract.id } },
        tenant: { create: { name: "Co-tenant" } },
      },
    });
    assert.equal(await update("old3", "Dara", ""), 0);
    const invoice = await db.invoice.create({
      data: {
        contractId: contract.id,
        number: "I1",
        issueDate: date,
        dueDate: date,
        totalMinor: 28000n,
        items: { create: { description: "Rent", unitPrice: "280.00" } },
      },
    });
    for (const [reference, amount] of [
      ["p1", "150.25"],
      ["p2", "129.75"],
    ]) {
      await db.payment.create({
        data: {
          tenantId: signer.tenantId,
          reference,
          amount,
          status: "paid",
          paidAt: date,
          allocations: { create: { invoiceId: invoice.id, amount } },
          receipt: { create: { number: "receipt-" + reference } },
        },
      });
    }
    const billed = await db.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      include: {
        items: true,
        allocations: { include: { payment: { include: { receipt: true } } } },
      },
    });
    assert.equal(billed.items.length, 1);
    assert.equal(billed.allocations.length, 2);
    assert.ok(billed.allocations.every((a) => a.payment.receipt));
    assert.equal(
      billed.allocations[0].amount
        .add(billed.allocations[1].amount)
        .mul(100)
        .toString(),
      billed.totalMinor.toString(),
    );
  });
});
