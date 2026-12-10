-- Farm domain: villages, farms, crops and the per-season practice records farmers keep.
CREATE TABLE villages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL CONSTRAINT villages_name_len CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  region     text NOT NULL CONSTRAINT villages_region_len CHECK (length(btrim(region)) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (region, name)
);

CREATE TABLE farms (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  village_id   uuid REFERENCES villages (id) ON DELETE SET NULL,
  name         text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  land_size_ha numeric(10, 2) NOT NULL CONSTRAINT farms_land_size_positive CHECK (land_size_ha > 0),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX farms_owner_id_idx ON farms (owner_id);
CREATE INDEX farms_village_id_idx ON farms (village_id);

CREATE TABLE crops (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX crops_name_key ON crops (lower(name));

CREATE TABLE production_records (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id     uuid NOT NULL REFERENCES farms (id) ON DELETE CASCADE,
  crop_id     uuid NOT NULL REFERENCES crops (id),
  season_year smallint NOT NULL CHECK (season_year BETWEEN 1900 AND 2200),
  quantity    numeric(12, 2) NOT NULL CONSTRAINT production_records_quantity_nonneg CHECK (quantity >= 0),
  income      numeric(14, 2) CONSTRAINT production_records_income_nonneg CHECK (income >= 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (farm_id, crop_id, season_year)
);
CREATE INDEX production_records_crop_season_idx ON production_records (crop_id, season_year);

CREATE TABLE fertilizer_uses (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id    uuid NOT NULL REFERENCES farms (id) ON DELETE CASCADE,
  crop_id    uuid REFERENCES crops (id),
  product    text NOT NULL CHECK (length(btrim(product)) BETWEEN 1 AND 100),
  amount_kg  numeric(12, 2) NOT NULL CONSTRAINT fertilizer_uses_amount_nonneg CHECK (amount_kg >= 0),
  applied_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX fertilizer_uses_farm_id_idx ON fertilizer_uses (farm_id, applied_on DESC);

CREATE TABLE pest_disease_incidents (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id          uuid NOT NULL REFERENCES farms (id) ON DELETE CASCADE,
  crop_id          uuid REFERENCES crops (id),
  kind             text NOT NULL CHECK (kind IN ('pest', 'disease')),
  name             text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  pesticide_amount numeric(12, 2) CONSTRAINT pest_disease_incidents_pesticide_nonneg CHECK (pesticide_amount >= 0),
  noted_on         date NOT NULL,
  notes            text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pest_disease_incidents_farm_id_idx ON pest_disease_incidents (farm_id, noted_on DESC);

CREATE TABLE natural_methods (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 150),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX natural_methods_name_key ON natural_methods (lower(name));

CREATE TABLE knowledge_posts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id  uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  method_id  uuid REFERENCES natural_methods (id) ON DELETE SET NULL,
  title      text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  body       text NOT NULL CHECK (length(btrim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX knowledge_posts_created_idx ON knowledge_posts (created_at DESC);

CREATE TABLE family_history_entries (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id    uuid NOT NULL REFERENCES farms (id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  crop_id    uuid REFERENCES crops (id),
  generation smallint NOT NULL CHECK (generation BETWEEN 1 AND 20),
  year_from  smallint CHECK (year_from BETWEEN 1000 AND 2200),
  story      text NOT NULL CHECK (length(btrim(story)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX family_history_entries_farm_id_idx ON family_history_entries (farm_id, generation);
