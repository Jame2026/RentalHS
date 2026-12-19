BEGIN;

-- Property-scoped roles. Platform roles such as super_admin stay in user_roles.
CREATE TABLE "memberships" (
    "user_id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("user_id","property_id")
);

CREATE INDEX "memberships_property_id_idx" ON "memberships"("property_id");
CREATE INDEX "memberships_role_id_idx" ON "memberships"("role_id");

ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "roles" ("id", "code", "name") VALUES
    (gen_random_uuid()::text, 'owner', 'Owner'),
    (gen_random_uuid()::text, 'manager', 'Manager'),
    (gen_random_uuid()::text, 'staff', 'Staff')
ON CONFLICT ("code") DO NOTHING;

-- Keep each existing owner's access to the properties they own.
INSERT INTO "memberships" ("user_id", "property_id", "role_id")
SELECT p."owner_id", p."id", r."id"
FROM "properties" p
JOIN "roles" r ON r."code" = 'owner'
ON CONFLICT DO NOTHING;

COMMIT;
