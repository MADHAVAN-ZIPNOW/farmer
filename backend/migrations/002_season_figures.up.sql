-- Per-field season figures. Every amount is optional (NULL = not recorded) but never negative.
CREATE TABLE season_figures (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id            uuid NOT NULL REFERENCES fields (id) ON DELETE CASCADE,
  season_year         smallint NOT NULL CHECK (season_year BETWEEN 1900 AND 2200),
  production_quantity numeric(12, 2) CONSTRAINT season_figures_production_quantity_nonneg CHECK (production_quantity >= 0),
  income              numeric(14, 2) CONSTRAINT season_figures_income_nonneg CHECK (income >= 0),
  fertilizer_amount   numeric(12, 2) CONSTRAINT season_figures_fertilizer_amount_nonneg CHECK (fertilizer_amount >= 0),
  pesticide_amount    numeric(12, 2) CONSTRAINT season_figures_pesticide_amount_nonneg CHECK (pesticide_amount >= 0),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (field_id, season_year)
);
