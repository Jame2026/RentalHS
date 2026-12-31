-- Prevent overlapping committed (active or scheduled) contracts on the same room.
-- Adjacent stays sharing a boundary date (e.g. end_date = next start_date) are
-- allowed by the half-open range '[)'. Open-ended contracts (end_date IS NULL)
-- reserve [start_date, infinity).
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "contracts"
  ADD CONSTRAINT "contracts_no_overlap_per_room"
  EXCLUDE USING gist (
    "room_id" WITH =,
    daterange("start_date", "end_date", '[)') WITH &&
  )
  WHERE ("status" IN ('active', 'scheduled'));
