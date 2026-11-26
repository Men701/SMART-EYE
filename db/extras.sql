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

-- Seed a sourced, explicitly hypothetical market-sizing scenario into the untouched Lab 13 profile.
-- The predicate prevents later application starts from overwriting an owner-edited project passport.
UPDATE project_profile
SET market_trend = $market_trend$
  ҚР Ұлттық статистика бюросының 2026-07-01 кестесінде көтерме және бөлшек сауда, автокөлік пен мотоцикл жөндеу санатында 718 146 белсенді ШОБ субъектісі көрсетілген; 2025-07-01-де 739 854 болған. Бұл санаттағы белсенді субъект саны азайған, оны сұраныс өсімі деп түсіндіруге болмайды. Санат көтерме сауда мен жөндеуді де қамтиды, сондықтан 718 146 — жеке дүкендердің дәл саны емес, SmartEye үшін тек жоғарғы шек-прокси. Сатып алу сұранысы кемінде бес сұхбат және пилот арқылы бөлек тексерілуі керек.
$market_trend$,
    market_sources = $market_sources$
  2026-07-01 · ҚР Ұлттық статистика бюросы · қызмет түрлері бойынша ШОБ: көтерме және бөлшек сауда, автокөлік пен мотоцикл жөндеу санатында 718 146 белсенді субъект; https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519975/
  2025-07-01 салыстыруы: 739 854 белсенді субъект. 2026-11-26 күні қаралды. Бұл кең секторлық сан; жеке сауда нүктелерін, камерасы бар дүкендерді немесе сатып алуға дайын клиенттерді санамайды.
$market_sources$,
    market_year = 2026,
    sizing_source = $sizing_source$
  ҚР Ұлттық статистика бюросы, 2026-07-01: көтерме және бөлшек сауда, автокөлік пен мотоцикл жөндеу саласындағы 718 146 белсенді ШОБ субъектісі. https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519975/ Бұл SmartEye-ге толық сәйкес келетін дүкендер саны емес, кең сектордың жоғарғы шек-проксиі.
$sizing_source$,
    sizing_method = $sizing_method$
  Алдын ала сценарий, нақты сатылым болжамы емес: бір ұйымға баға гипотезасы 10 000 ₸/ай × 12 = 120 000 ₸/жыл. TAM = 718 146 ұйым × 120 000 ₸ = 86 177 520 000 ₸/жыл. SAM = TAM × 15% бастапқы қамту жорамалы = 12 926 628 000 ₸/жыл. SOM = SAM × 1% үш жылдық қолжетімді үлес жорамалы = 129 266 280 ₸/жыл. 718 146 саны көтерме сауда мен жөндеуді де қамтиды; 15%, 1% және баға ресми статистика емес. Сұхбат, камерасы бар дүкендер саны және нақты төлеуге дайындығы бойынша жорамалдарды тексеріп жаңартыңыз.
$sizing_method$,
    customers = 718146,
    annual_value_kzt = 120000,
    sam_share_pct = 15,
    som_share_pct = 1,
    interview_summary = 'Сұхбат әлі өткізілген жоқ: 0/5. Бұл өріске нақты сұхбат санын, күнін және анонимдендірілген жинақ қорытындысын ғана енгізіңіз; сұхбатты ойдан қоспаңыз.',
    updated_at = now()
WHERE id = 1
  AND customers = 0
  AND annual_value_kzt = 0
  AND sam_share_pct = 0
  AND som_share_pct = 0
  AND sizing_source LIKE 'TODO(student):%';
