-- Each change of a room's status, with its time and who made it.
CREATE TABLE "room_status_history" (
    "id" TEXT NOT NULL,
    "room_id" TEXT NOT NULL,
    "old_status" TEXT NOT NULL,
    "new_status" TEXT NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changed_by" TEXT,

    CONSTRAINT "room_status_history_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "room_status_history_room_id_changed_at_idx" ON "room_status_history"("room_id", "changed_at");
CREATE INDEX "room_status_history_changed_by_idx" ON "room_status_history"("changed_by");
ALTER TABLE "room_status_history" ADD CONSTRAINT "room_status_history_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "room_status_history" ADD CONSTRAINT "room_status_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "room_status_history"
  ADD CONSTRAINT "room_status_history_status_check" CHECK (
    "old_status" IN ('occupied', 'reserved', 'available', 'maintenance')
    AND "new_status" IN ('occupied', 'reserved', 'available', 'maintenance')
    AND "old_status" <> "new_status");

-- The maintenance switch was already logged with its time and user, and only
-- worked on a room without a contract. Those records are copied as they are.
INSERT INTO "room_status_history" ("id", "room_id", "old_status", "new_status", "changed_at", "changed_by")
SELECT gen_random_uuid()::text, a."entity_id",
  CASE a."action" WHEN 'room.maintenance.start' THEN 'available' ELSE 'maintenance' END,
  CASE a."action" WHEN 'room.maintenance.start' THEN 'maintenance' ELSE 'available' END,
  a."created_at", a."user_id"
FROM "audit_logs" a JOIN "rooms" r ON r."id" = a."entity_id"
WHERE a."entity" = 'room' AND a."action" IN ('room.maintenance.start', 'room.maintenance.end');

ALTER TABLE "room_status_history" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "room_status_history"
  USING (rhms_room_visible("room_id"))
  WITH CHECK (rhms_room_visible("room_id"));
