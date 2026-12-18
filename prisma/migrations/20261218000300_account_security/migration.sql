BEGIN;

ALTER TABLE "users"
  ADD COLUMN "password_hash" TEXT,
  ADD COLUMN "disabled_at" TIMESTAMP(3);

CREATE TABLE "auth_throttles" (
  "key" TEXT PRIMARY KEY,
  "hits" INTEGER NOT NULL,
  "expires" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "auth_throttles_expires_idx" ON "auth_throttles" ("expires");
CREATE INDEX "sessions_expires_idx" ON "sessions" ("expires");
CREATE INDEX "verification_tokens_expires_idx" ON "verification_tokens" ("expires");

COMMIT;
