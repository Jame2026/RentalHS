
CREATE FUNCTION rhms_invoice_visible(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "invoices" i
                 WHERE i."id" = target AND rhms_contract_visible(i."contract_id"))
$$;

CREATE FUNCTION rhms_deposit_visible(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "deposits" d
                 WHERE d."id" = target AND rhms_contract_visible(d."contract_id"))
$$;

CREATE FUNCTION rhms_payment_visible(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "payments" p
                 WHERE p."id" = target AND rhms_tenant_visible(p."tenant_id"))
$$;

CREATE FUNCTION rhms_meter_visible(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "meters" m
                 WHERE m."id" = target AND rhms_can_see(m."property_id"))
$$;

CREATE FUNCTION rhms_expense_visible(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "expenses" e
                 WHERE e."id" = target AND rhms_can_see(e."property_id"))
$$;

CREATE FUNCTION rhms_stock_item_visible(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "inventory_items" i
                 WHERE i."id" = target AND rhms_can_see(i."property_id"))
$$;

CREATE FUNCTION rhms_asset_visible(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "asset_items" a
                 WHERE a."id" = target AND rhms_can_see(a."property_id"))
$$;

-- Staff may belong to a property without belonging to its organization.
CREATE FUNCTION rhms_org_member(target_org text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT rhms_org_visible(target_org) OR EXISTS (
    SELECT 1 FROM "memberships" m
    JOIN "properties" p ON p."id" = m."property_id"
    WHERE m."user_id" = rhms_user_id() AND p."organization_id" = target_org)
$$;


DO $$
DECLARE rule record;
BEGIN
  FOR rule IN SELECT * FROM (VALUES
    ('listing_inquiries', 'rhms_can_see("property_id") AND rhms_room_visible("room_id")'),
    ('tenant_documents', 'rhms_tenant_visible("tenant_id")'),
    ('contract_tenants', 'rhms_contract_visible("contract_id") AND rhms_tenant_visible("tenant_id")'),
    ('contract_occupants', 'rhms_contract_visible("contract_id")'),
    ('contract_documents', 'rhms_contract_visible("contract_id")'),
    ('contract_fees', 'rhms_contract_visible("contract_id")'),
    ('email_logs', '("contract_id" IS NOT NULL OR "tenant_id" IS NOT NULL)
       AND ("contract_id" IS NULL OR rhms_contract_visible("contract_id"))
       AND ("tenant_id" IS NULL OR rhms_tenant_visible("tenant_id"))'),
    ('tenant_charges', 'rhms_contract_visible("contract_id")
       AND ("invoice_id" IS NULL OR rhms_invoice_visible("invoice_id"))'),
    ('deposit_transactions', 'rhms_deposit_visible("deposit_id")
       AND ("invoice_id" IS NULL OR rhms_invoice_visible("invoice_id"))
       AND ("payment_id" IS NULL OR rhms_payment_visible("payment_id"))'),
    ('meter_readings', 'rhms_meter_visible("meter_id")'),
    ('invoice_items', 'rhms_invoice_visible("invoice_id")'),
    ('payment_methods', 'rhms_payment_visible("payment_id")'),
    ('payment_allocations', 'rhms_payment_visible("payment_id")
       AND ("invoice_id" IS NULL OR rhms_invoice_visible("invoice_id"))
       AND ("deposit_id" IS NULL OR rhms_deposit_visible("deposit_id"))'),
    ('receipts', 'rhms_payment_visible("payment_id")'),
    ('maintenance_requests', 'rhms_room_visible("room_id")'),
    ('maintenance_records', 'EXISTS (SELECT 1 FROM "maintenance_requests" r
       WHERE r."id" = "request_id")'),
    ('stock_movements', 'rhms_stock_item_visible("item_id")
       AND ("room_id" IS NULL OR rhms_room_visible("room_id"))
       AND ("expense_id" IS NULL OR rhms_expense_visible("expense_id"))'),
    ('asset_inspections', 'rhms_contract_visible("contract_id")
       AND rhms_room_visible("room_id")'),
    ('asset_inspection_items', 'rhms_asset_visible("asset_item_id")
       AND EXISTS (SELECT 1 FROM "asset_inspections" i WHERE i."id" = "inspection_id")'),
    ('asset_maintenance_logs', 'rhms_asset_visible("asset_item_id")
       AND ("expense_id" IS NULL OR rhms_expense_visible("expense_id"))'),
    ('asset_transfer_logs', 'rhms_asset_visible("asset_item_id")
       AND ("from_room_id" IS NULL OR rhms_room_visible("from_room_id"))
       AND ("to_room_id" IS NULL OR rhms_room_visible("to_room_id"))'),
    ('document_numbers', 'rhms_org_member("organization_id")')
  ) AS t(name, allowed)
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', rule.name);
    EXECUTE format(
      'CREATE POLICY "property_scope" ON %I USING (%s) WITH CHECK (%s)',
      rule.name, rule.allowed, rule.allowed);
  END LOOP;
END $$;

-- Rates without an organization are shared defaults that everyone may read.
ALTER TABLE "exchange_rates" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_scope" ON "exchange_rates"
  USING ("organization_id" IS NULL OR rhms_org_member("organization_id"))
  WITH CHECK (rhms_org_member("organization_id"));

ALTER POLICY "property_scope" ON "tenants"
  USING (rhms_can_see("property_id") OR rhms_tenant_visible("id"));

-- Organization owners administer roles on every property of their business,
-- including those they hold no membership on.
CREATE FUNCTION rhms_org_owner(target_org text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "organization_members" om
                 WHERE om."user_id" = rhms_user_id()
                   AND om."organization_id" = target_org AND om."role" = 'owner')
$$;

CREATE FUNCTION rhms_property_owned_org(target_property text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM "properties" p
                 WHERE p."id" = target_property
                   AND rhms_org_owner(p."organization_id"))
$$;

ALTER POLICY "property_scope" ON "properties"
  USING (rhms_can_see("id") OR "owner_id" = rhms_user_id()
         OR rhms_org_owner("organization_id"))
  WITH CHECK (rhms_can_see("id") OR "owner_id" = rhms_user_id()
              OR rhms_org_owner("organization_id"));

ALTER POLICY "property_scope" ON "memberships"
  USING ("user_id" = rhms_user_id() OR rhms_can_see("property_id")
         OR rhms_property_owned_org("property_id"))
  WITH CHECK (rhms_can_see("property_id")
              OR rhms_property_owned_org("property_id"));
