
CREATE FUNCTION rhms_user_id() RETURNS text
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('rhms.user_id', true), '') $$;

CREATE FUNCTION rhms_can_see(target_property text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT target_property IS NOT NULL AND rhms_user_id() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM "memberships" m
            WHERE m."user_id" = rhms_user_id() AND m."property_id" = target_property)
    OR EXISTS (SELECT 1 FROM "properties" p
               WHERE p."id" = target_property AND p."owner_id" = rhms_user_id())
    OR EXISTS (SELECT 1 FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."role_id"
               WHERE ur."user_id" = rhms_user_id() AND r."code" = 'super_admin')
  )
$$;

CREATE FUNCTION rhms_room_visible(target_room text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "rooms" r
                 WHERE r."id" = target_room AND rhms_can_see(r."property_id"))
$$;

CREATE FUNCTION rhms_contract_visible(target_contract text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "contracts" c
                 WHERE c."id" = target_contract AND rhms_room_visible(c."room_id"))
$$;

CREATE FUNCTION rhms_tenant_visible(target_tenant text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "tenants" t
                 WHERE t."id" = target_tenant AND rhms_can_see(t."property_id"))
      OR EXISTS (SELECT 1 FROM "contract_tenants" ct
                 WHERE ct."tenant_id" = target_tenant
                   AND rhms_contract_visible(ct."contract_id"))
$$;

ALTER TABLE "properties" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "properties"
  USING (rhms_can_see("id") OR "owner_id" = rhms_user_id())
  WITH CHECK (rhms_can_see("id") OR "owner_id" = rhms_user_id());

ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "memberships"
  USING ("user_id" = rhms_user_id() OR rhms_can_see("property_id"))
  WITH CHECK (rhms_can_see("property_id"));

DO $$
DECLARE target text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'property_files', 'floors', 'rooms', 'utility_rates', 'meters',
    'expenses', 'tenant_ledger_entries', 'inventory_items', 'asset_items'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', target);
    EXECUTE format(
      'CREATE POLICY "property_scope" ON %I
         USING (rhms_can_see("property_id"))
         WITH CHECK (rhms_can_see("property_id"))', target);
  END LOOP;
END $$;

ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "tenants"
  USING (rhms_tenant_visible("id"))
  WITH CHECK (rhms_can_see("property_id") OR rhms_tenant_visible("id"));

ALTER TABLE "contracts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "contracts"
  USING (rhms_room_visible("room_id"))
  WITH CHECK (rhms_room_visible("room_id"));

ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "invoices"
  USING (rhms_contract_visible("contract_id"))
  WITH CHECK (rhms_contract_visible("contract_id"));

ALTER TABLE "deposits" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "deposits"
  USING (rhms_contract_visible("contract_id"))
  WITH CHECK (rhms_contract_visible("contract_id"));

ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "payments"
  USING (rhms_tenant_visible("tenant_id"))
  WITH CHECK (rhms_tenant_visible("tenant_id"));
