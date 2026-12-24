-- The property manager's email, beside the manager's name and phone.
-- Existing rows stay as they are.
ALTER TABLE "properties" ADD COLUMN "manager_email" TEXT;
