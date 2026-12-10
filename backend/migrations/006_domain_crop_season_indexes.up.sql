-- Season-only research queries; production_records_crop_season_idx leads with crop_id and cannot serve them.
CREATE INDEX production_records_season_year_idx ON production_records (season_year);
-- Crop type filters on the other crop-linked tables (crop_id is a foreign key without an index).
CREATE INDEX fertilizer_uses_crop_id_idx ON fertilizer_uses (crop_id);
CREATE INDEX pest_disease_incidents_crop_id_idx ON pest_disease_incidents (crop_id);
CREATE INDEX family_history_entries_crop_id_idx ON family_history_entries (crop_id);
