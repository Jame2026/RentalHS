BEGIN;

-- Phone numbers stay text so a leading zero or +855 prefix is preserved.
ALTER TABLE "users" ADD COLUMN "phone" TEXT;

COMMIT;
