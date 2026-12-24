-- Who stayed in which room, from which date to which date.
CREATE TYPE "AssignmentStatus" AS ENUM ('active', 'transferred', 'ended');

-- AlterTable
ALTER TABLE "meter_readings" ADD COLUMN     "assignment_id" TEXT;

-- CreateTable
CREATE TABLE "room_assignments" (
    "id" TEXT NOT NULL,
    "room_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "people" INTEGER NOT NULL DEFAULT 1,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'active',
    "previous_assignment_id" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "room_assignments_contract_id_key" ON "room_assignments"("contract_id");

-- CreateIndex
CREATE UNIQUE INDEX "room_assignments_previous_assignment_id_key" ON "room_assignments"("previous_assignment_id");

-- CreateIndex
CREATE INDEX "room_assignments_room_id_start_date_idx" ON "room_assignments"("room_id", "start_date");

-- CreateIndex
CREATE INDEX "room_assignments_tenant_id_idx" ON "room_assignments"("tenant_id");

-- CreateIndex
CREATE INDEX "meter_readings_assignment_id_idx" ON "meter_readings"("assignment_id");

-- AddForeignKey
ALTER TABLE "room_assignments" ADD CONSTRAINT "room_assignments_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_assignments" ADD CONSTRAINT "room_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_assignments" ADD CONSTRAINT "room_assignments_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_assignments" ADD CONSTRAINT "room_assignments_previous_assignment_id_fkey" FOREIGN KEY ("previous_assignment_id") REFERENCES "room_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "room_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE "room_assignments"
  ADD CONSTRAINT "room_assignments_people_check" CHECK ("people" BETWEEN 1 AND 50),
  ADD CONSTRAINT "room_assignments_dates_check" CHECK ("end_date" >= "start_date"),
  ADD CONSTRAINT "room_assignments_status_check" CHECK (("status" = 'active') = ("end_date" IS NULL)),
  ADD CONSTRAINT "room_assignments_previous_check" CHECK ("previous_assignment_id" <> "id");
CREATE UNIQUE INDEX "room_assignments_one_active_per_room" ON "room_assignments"("room_id") WHERE "status" = 'active';

-- Contracts are created and closed in several places. Their assignment follows
-- them here, so no caller can forget to.
CREATE FUNCTION "room_assignments_sync"(target text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  c "contracts"%ROWTYPE;
BEGIN
  SELECT * INTO c FROM "contracts" WHERE "id" = target;
  IF c."status" = 'active' THEN
    INSERT INTO "room_assignments"
      ("id", "room_id", "tenant_id", "contract_id", "people", "start_date", "previous_assignment_id")
    SELECT gen_random_uuid()::text, c."room_id", ct."tenant_id", c."id", COALESCE(p."people", 1), c."start_date", p."id"
    FROM "contract_tenants" ct
    LEFT JOIN "room_assignments" p ON p."contract_id" = c."renewed_from_id"
    WHERE ct."contract_id" = c."id"
    ORDER BY ct."is_primary" DESC, ct."tenant_id"
    LIMIT 1
    ON CONFLICT ("contract_id") DO NOTHING;
  ELSIF c."status"::text IN ('expired', 'terminated', 'transferred') THEN
    UPDATE "room_assignments"
    SET "status" = CASE WHEN c."status"::text = 'transferred' THEN 'transferred' ELSE 'ended' END::"AssignmentStatus",
        "end_date" = GREATEST("start_date", COALESCE(c."moved_out_on", c."end_date", CURRENT_DATE)),
        "updated_at" = now()
    WHERE "contract_id" = c."id" AND "status" = 'active';
  END IF;
END;
$$;

CREATE FUNCTION "contracts_sync_assignment"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "room_assignments_sync"(NEW."id");
  RETURN NEW;
END;
$$;
CREATE TRIGGER "contracts_assignment" AFTER UPDATE OF "status" ON "contracts"
  FOR EACH ROW EXECUTE FUNCTION "contracts_sync_assignment"();

CREATE FUNCTION "contract_tenants_sync_assignment"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "room_assignments_sync"(NEW."contract_id");
  RETURN NEW;
END;
$$;
CREATE TRIGGER "contract_tenants_assignment" AFTER INSERT ON "contract_tenants"
  FOR EACH ROW EXECUTE FUNCTION "contract_tenants_sync_assignment"();

-- Everyone who has a room now or had one before.
INSERT INTO "room_assignments"
  ("id", "room_id", "tenant_id", "contract_id", "people", "start_date", "end_date", "status")
SELECT DISTINCT ON (c."id") gen_random_uuid()::text, c."room_id", ct."tenant_id", c."id",
  LEAST(50, GREATEST(1, (SELECT count(*) FROM "contract_occupants" o
    WHERE o."contract_id" = c."id" AND (c."status" <> 'active' OR o."moved_out_on" IS NULL)))),
  c."start_date",
  CASE WHEN c."status" <> 'active'
    THEN GREATEST(c."start_date", COALESCE(c."moved_out_on", c."end_date", CURRENT_DATE)) END,
  (CASE WHEN c."status" = 'active' THEN 'active' ELSE 'ended' END)::"AssignmentStatus"
FROM "contracts" c JOIN "contract_tenants" ct ON ct."contract_id" = c."id"
WHERE c."status" IN ('active', 'expired', 'terminated')
ORDER BY c."id", ct."is_primary" DESC, ct."tenant_id";
UPDATE "room_assignments" a SET "previous_assignment_id" = p."id"
FROM "contracts" c, "room_assignments" p
WHERE c."id" = a."contract_id" AND p."contract_id" = c."renewed_from_id";

ALTER TABLE "room_assignments" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "room_assignments"
  USING (rhms_room_visible("room_id"))
  WITH CHECK (rhms_room_visible("room_id"));
