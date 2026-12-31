-- The visitor's optional Telegram username or ID on a listing inquiry.
ALTER TABLE "listing_inquiries" ADD COLUMN "telegram" VARCHAR(64);
