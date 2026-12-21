ALTER TABLE rooms
  DROP CONSTRAINT rooms_positive_rent,
  DROP CONSTRAINT rooms_capacity_check,
  ADD CHECK (rent >= 0),
  ADD CHECK (capacity BETWEEN 1 AND 32767),
  ADD COLUMN default_deposit DECIMAL(10,2) CHECK (default_deposit >= 0),
  ADD COLUMN area_sqm DECIMAL(6,2) CHECK (area_sqm > 0),
  ADD COLUMN bed_count SMALLINT NOT NULL DEFAULT 1 CHECK (bed_count >= 0),
  ADD COLUMN bathroom_count SMALLINT NOT NULL DEFAULT 1 CHECK (bathroom_count >= 0),
  ADD COLUMN has_balcony BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN has_kitchen BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN furnishing_status TEXT NOT NULL DEFAULT 'UNFURNISHED',
  ADD COLUMN cover_image_url VARCHAR(500),
  ADD COLUMN gallery_images TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN created_by TEXT,
  ADD COLUMN electricity_rate_override DECIMAL(10,4) CHECK (electricity_rate_override >= 0),
  ADD COLUMN water_rate_override DECIMAL(10,4) CHECK (water_rate_override >= 0),
  ADD COLUMN trash_fee_override DECIMAL(10,2) CHECK (trash_fee_override >= 0),
  ADD COLUMN wifi_fee_override DECIMAL(10,2) CHECK (wifi_fee_override >= 0),
  ADD CHECK (furnishing_status IN ('UNFURNISHED','SEMI_FURNISHED','FULLY_FURNISHED'));

INSERT INTO room_types (id,name)
SELECT gen_random_uuid()::text, name FROM unnest(ARRAY['Standard','AC Room','Studio','Family','VIP','Shophouse']) AS name
ON CONFLICT (name) DO NOTHING;

ALTER TABLE meters ADD COLUMN property_id TEXT;
UPDATE meters m SET property_id = r.property_id FROM rooms r WHERE r.id = m.room_id;
ALTER TABLE meters ADD CHECK (property_id IS NOT NULL);
CREATE FUNCTION meters_set_property() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT property_id INTO NEW.property_id FROM rooms WHERE id = NEW.room_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER meters_property BEFORE INSERT OR UPDATE OF room_id, property_id ON meters
  FOR EACH ROW EXECUTE FUNCTION meters_set_property();
CREATE UNIQUE INDEX meters_property_id_serial_key ON meters(property_id,serial);
DROP INDEX meters_serial_key;
