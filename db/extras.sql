-- Postgres-қа ғана қолданылатын қорғаныстар (§5.2)
-- Barcode inventory is deployed after existing product tables already exist.
ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode VARCHAR(14);
ALTER TABLE products ADD COLUMN IF NOT EXISTS slug VARCHAR(140);
ALTER TABLE products ADD COLUMN IF NOT EXISTS summary VARCHAR(300) NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS price_kzt INTEGER;
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url VARCHAR(500);
ALTER TABLE products ADD COLUMN IF NOT EXISTS features JSON NOT NULL DEFAULT '[]'::json;
ALTER TABLE products ADD COLUMN IF NOT EXISTS target_audience VARCHAR(300) NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS contact_method VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_catalog BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_store_barcode
  ON products(store_id, barcode);
CREATE UNIQUE INDEX IF NOT EXISTS uq_products_catalog_slug
  ON products(slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_products_is_catalog ON products(is_catalog);

-- 1) Бір затқа бір ғана белсенді резерв — race-тан DB қорғайды
CREATE UNIQUE INDEX IF NOT EXISTS one_reservation_per_item
  ON case_matches(item_id) WHERE status = 'approved';

-- 2) event_actions — append-only
CREATE OR REPLACE FUNCTION deny_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'append_only_violation: % on %', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS event_actions_append_only ON event_actions;
CREATE TRIGGER event_actions_append_only
  BEFORE UPDATE OR DELETE ON event_actions
  FOR EACH ROW EXECUTE FUNCTION deny_mutation();

DROP TRIGGER IF EXISTS audit_log_append_only ON audit_log;
CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION deny_mutation();

-- 3) Триггер: ашық іс бар болса «disposed» тыйым
CREATE OR REPLACE FUNCTION block_dispose_with_open_case() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'disposed' AND OLD.status <> 'disposed' THEN
    IF EXISTS (SELECT 1 FROM case_matches m
               WHERE m.item_id = NEW.id AND m.status = 'approved') THEN
      RAISE EXCEPTION 'open_case_blocks_disposal';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS items_block_dispose ON found_items;
CREATE TRIGGER items_block_dispose
  BEFORE UPDATE ON found_items
  FOR EACH ROW EXECUTE FUNCTION block_dispose_with_open_case();
