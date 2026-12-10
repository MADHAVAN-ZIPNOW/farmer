-- Location columns for community and research queries (optional, like latitude/longitude).
ALTER TABLE fields
  ADD COLUMN village text CONSTRAINT fields_village_len CHECK (length(btrim(village)) BETWEEN 1 AND 100),
  ADD COLUMN region  text CONSTRAINT fields_region_len CHECK (length(btrim(region)) BETWEEN 1 AND 100);

-- Region -> village drill-down; the leading region column also serves region-only filters.
CREATE INDEX fields_region_village_idx ON fields (region, village);
-- Village-only filters (a village name alone is not covered by the region-first index).
CREATE INDEX fields_village_idx ON fields (village);
-- Case-insensitive crop type lookups, matching how crop names are typed by farmers.
CREATE INDEX fields_crop_idx ON fields (lower(crop));
-- Season (year) filters; the unique (field_id, season_year) index cannot serve a season-first scan.
CREATE INDEX season_figures_season_year_idx ON season_figures (season_year);
