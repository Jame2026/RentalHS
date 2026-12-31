-- Public opt-in room listings and prospective tenant inquiries.
ALTER TABLE "rooms"
  ADD COLUMN "is_listed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "listing_title" VARCHAR(160),
  ADD COLUMN "listing_description" TEXT;

CREATE INDEX "rooms_is_listed_idx" ON "rooms"("is_listed") WHERE "is_listed" = true;

CREATE TABLE "listing_inquiries" (
  "id" TEXT NOT NULL,
  "room_id" TEXT NOT NULL,
  "property_id" TEXT NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "phone" VARCHAR(40) NOT NULL,
  "preferred_move_in" DATE,
  "message" TEXT,
  "status" VARCHAR(20) NOT NULL DEFAULT 'new',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "listing_inquiries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "listing_inquiries_status_check" CHECK ("status" IN ('new', 'contacted', 'closed')),
  CONSTRAINT "listing_inquiries_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "listing_inquiries_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "listing_inquiries_property_status_idx" ON "listing_inquiries"("property_id", "status", "created_at");
CREATE INDEX "listing_inquiries_room_id_idx" ON "listing_inquiries"("room_id");
