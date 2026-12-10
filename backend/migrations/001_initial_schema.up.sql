CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL CHECK (email = lower(email) AND position('@' IN email) > 1),
  password_hash text NOT NULL,
  display_name  text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 100),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (email);

CREATE TABLE refresh_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user_id_idx ON refresh_tokens (user_id);

CREATE TABLE fields (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  crop       text NOT NULL CHECK (length(btrim(crop)) BETWEEN 1 AND 100),
  area_ha    numeric(10, 2) NOT NULL CHECK (area_ha > 0),
  latitude   numeric(8, 5) CHECK (latitude BETWEEN -90 AND 90),
  longitude  numeric(8, 5) CHECK (longitude BETWEEN -180 AND 180),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((latitude IS NULL) = (longitude IS NULL))
);
CREATE INDEX fields_owner_id_idx ON fields (owner_id);

CREATE TABLE records (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  field_id    uuid REFERENCES fields (id) ON DELETE SET NULL,
  title       text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  body        text NOT NULL CHECK (length(btrim(body)) > 0),
  visibility  text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shared')),
  recorded_on date NOT NULL DEFAULT current_date,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX records_author_id_idx ON records (author_id, recorded_on DESC);
CREATE INDEX records_field_id_idx ON records (field_id);
CREATE INDEX records_shared_idx ON records (recorded_on DESC) WHERE visibility = 'shared';
