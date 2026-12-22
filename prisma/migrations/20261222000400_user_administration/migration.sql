-- User administration: last successful sign-in, invitations, verified email
-- changes and an uploaded profile photo. Adds columns only; no data changes.

ALTER TABLE "users"
  ADD COLUMN "last_login_at" TIMESTAMP(3),
  ADD COLUMN "last_login_ip" INET,
  ADD COLUMN "invited_at"    TIMESTAMP(3),
  ADD COLUMN "pending_email" TEXT,
  ADD COLUMN "photo_key"     TEXT,
  ADD COLUMN "photo_type"    TEXT;
