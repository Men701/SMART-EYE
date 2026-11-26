-- Tenant изоляциясы: defence-in-depth (§5.2).
-- ENABLE_RLS=1 болғанда ғана қосылады. Әр транзакцияда `SET LOCAL app.store_id` керек —
-- backend мұны current_store_id context-ы арқылы автоматты жасайды (db.py).
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE cameras ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_events ON events;
CREATE POLICY tenant_events ON events USING (store_id = current_setting('app.store_id')::int);
DROP POLICY IF EXISTS tenant_items ON found_items;
CREATE POLICY tenant_items ON found_items USING (store_id = current_setting('app.store_id')::int);
DROP POLICY IF EXISTS tenant_cases ON cases;
CREATE POLICY tenant_cases ON cases USING (store_id = current_setting('app.store_id')::int);
DROP POLICY IF EXISTS tenant_cameras ON cameras;
CREATE POLICY tenant_cameras ON cameras USING (store_id = current_setting('app.store_id')::int);
