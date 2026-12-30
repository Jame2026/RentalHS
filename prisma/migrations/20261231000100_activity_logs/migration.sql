-- Optional setup: provision a non-owner, non-superuser app role with schema USAGE.
-- Before migrate deploy, have a DBA set the migration login's database default:
--   ALTER ROLE rhms_migrator IN DATABASE rhms SET rhms.runtime_role = 'rhms_app';
-- Substitute actual names. Deploy on a fresh connection as rhms_migrator. Then
-- have the DBA reset the default and use rhms_app for application connections:
--   ALTER ROLE rhms_migrator IN DATABASE rhms RESET rhms.runtime_role;
-- Without the setting this migration makes no runtime grant.
BEGIN;

-- Standalone snapshots: no foreign keys, cascades or audit_logs backfill.
CREATE TABLE "activity_logs" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" TEXT,
    "user_name" TEXT,
    "user_role" TEXT,
    "action" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "is_important" BOOLEAN NOT NULL DEFAULT false,
    "message_key" TEXT NOT NULL,
    "message_values" JSONB NOT NULL DEFAULT '{}',
    "record_type" TEXT,
    "record_id" TEXT,
    "property_id" TEXT,
    "organization_id" TEXT,
    "changes" JSONB,
    "reason" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "activity_logs_created_at_idx" ON "activity_logs" ("created_at");
CREATE INDEX "activity_logs_user_id_created_at_idx" ON "activity_logs" ("user_id", "created_at");
CREATE INDEX "activity_logs_section_created_at_idx" ON "activity_logs" ("section", "created_at");
CREATE INDEX "activity_logs_property_id_created_at_idx" ON "activity_logs" ("property_id", "created_at");
CREATE INDEX "activity_logs_organization_id_created_at_idx" ON "activity_logs" ("organization_id", "created_at");
CREATE INDEX "activity_logs_is_important_created_at_idx" ON "activity_logs" ("is_important", "created_at");
-- Supports failed-login history by action and time without hardcoding an event name.
CREATE INDEX "activity_logs_action_created_at_idx" ON "activity_logs" ("action", "created_at");

CREATE FUNCTION reject_activity_log_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'activity_logs is append-only';
END;
$$;

CREATE TRIGGER activity_logs_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON "activity_logs"
FOR EACH STATEMENT EXECUTE FUNCTION reject_activity_log_mutation();

REVOKE ALL ON TABLE "activity_logs" FROM PUBLIC;

DO $$
DECLARE
    runtime_role text := NULLIF(current_setting('rhms.runtime_role', true), '');
BEGIN
    IF runtime_role IS NOT NULL THEN
        -- The migration role owns the table. Reject it and roles that can assume it.
        IF pg_has_role(runtime_role, current_user, 'MEMBER') THEN
            RAISE EXCEPTION 'rhms.runtime_role must be separate from the activity_logs owner';
        END IF;
        EXECUTE format('REVOKE ALL ON TABLE activity_logs FROM %I', runtime_role);
        IF has_table_privilege(runtime_role, 'activity_logs', 'UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
            RAISE EXCEPTION 'rhms.runtime_role inherits excess privileges on activity_logs';
        END IF;
        EXECUTE format('GRANT SELECT, INSERT ON TABLE activity_logs TO %I', runtime_role);
    END IF;
END;
$$;

COMMIT;
