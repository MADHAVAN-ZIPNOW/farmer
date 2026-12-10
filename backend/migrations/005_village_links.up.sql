-- Link users and community-facing rows to villages (SET NULL keeps the row if a village is removed).
ALTER TABLE users ADD COLUMN village_id uuid REFERENCES villages (id) ON DELETE SET NULL;
ALTER TABLE production_records ADD COLUMN village_id uuid REFERENCES villages (id) ON DELETE SET NULL;
ALTER TABLE pest_disease_incidents ADD COLUMN village_id uuid REFERENCES villages (id) ON DELETE SET NULL;
ALTER TABLE knowledge_posts ADD COLUMN village_id uuid REFERENCES villages (id) ON DELETE SET NULL;
ALTER TABLE family_history_entries ADD COLUMN village_id uuid REFERENCES villages (id) ON DELETE SET NULL;

-- Rows tied to a farm start in that farm's village.
UPDATE production_records t SET village_id = f.village_id FROM farms f WHERE f.id = t.farm_id;
UPDATE pest_disease_incidents t SET village_id = f.village_id FROM farms f WHERE f.id = t.farm_id;
UPDATE family_history_entries t SET village_id = f.village_id FROM farms f WHERE f.id = t.farm_id;

CREATE INDEX users_village_id_idx ON users (village_id);
CREATE INDEX production_records_village_id_idx ON production_records (village_id);
CREATE INDEX pest_disease_incidents_village_id_idx ON pest_disease_incidents (village_id);
CREATE INDEX knowledge_posts_village_id_idx ON knowledge_posts (village_id);
CREATE INDEX family_history_entries_village_id_idx ON family_history_entries (village_id);
