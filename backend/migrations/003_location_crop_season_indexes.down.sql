DROP INDEX season_figures_season_year_idx;
DROP INDEX fields_crop_idx;
DROP INDEX fields_village_idx;
DROP INDEX fields_region_village_idx;
ALTER TABLE fields DROP COLUMN region, DROP COLUMN village;
