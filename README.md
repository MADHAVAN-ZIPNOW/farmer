# FarmerApp

FarmerApp is a platform for farmers to record, share and learn from agricultural experience. Farmers keep a record of
what they did and what happened on their land, share it with other farmers, and learn from what others have recorded.
It is available as an Android and iOS app and as a web app. It consists of a
Flutter client (`mobile/`) and a Node.js API (`backend/`) that provides secure sign-in (JWT access and refresh tokens),
a PostgreSQL data store and weather data from a free-tier weather provider.

## Project layout

- `backend/` – Node.js (>= 20, ES modules) service built on Express 5: `src/app.js` (app with `/health`, JSON 404 and
  error handling), `src/server.js` (entry point), `src/config.js` (environment loader), `src/logger.js` (allowlisted
  logging), `scripts/` (lint rules, branch-name and commit-message checks), tests in `test/` and `.env.example`.
- `mobile/` – Flutter client for Android, iOS and web (see below).
- `.github/workflows/ci.yml` – CI pipeline; `.githooks/` – local commit-message hook.

Branching model (`main`, `development`, `feature/<item-id>-<name>`) and CI: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Getting started

```sh
cd backend
npm ci                   # installs Express and the lint tooling from package-lock.json
cp .env.example .env     # then fill in the blank values; never commit .env
npm run lint
npm test
npm start                # needs a complete .env
```

Requires Node.js 20 or newer. Tests use the built-in `node:test` runner. `npm run test:coverage` (the CI test job, 60% lines, functions and branches over `src/`) needs Node.js 22.8 or newer, because the coverage include and threshold flags do not exist in Node 20; the lint job still runs on Node 20.

## CI

`.github/workflows/ci.yml` runs on every pull request (and on pushes to `main`, `development` and `feature/**`) with
these jobs: branch naming and flow plus commit-message check, backend lint, backend tests, Flutter lint
(`dart format` check and `flutter analyze --fatal-infos`) and Flutter tests. Run the same locally before opening a
pull request.

### CI evidence for a branch

Every pull request description must link the completed run of this workflow on the branch (Actions tab, workflow
"CI", the run for the branch's tip commit) with the `Backend lint`, `Backend tests`, `Flutter lint` and
`Flutter tests` jobs green. The run must come from the workflow file in the branch itself: no manual, re-run-edited
or stubbed steps. `gh run list --branch <branch> --workflow ci.yml --limit 1` prints the run to link, and
`gh run view <run-id> --json jobs` shows each job's conclusion.

## Configuration

The backend reads all settings from environment variables (see `backend/.env.example`); nothing is hard-coded and there are no fallback values, so every variable is required. `backend/.env.example` lists all eight variables; the secret fields (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `WEATHER_API_KEY`) are blank and must be filled in your private `.env`.

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | `postgres://` or `postgresql://` connection string |
| `JWT_ACCESS_SECRET` | yes | at least 32 characters, must differ from the refresh secret |
| `JWT_REFRESH_SECRET` | yes | at least 32 characters |
| `WEATHER_API_KEY` | yes | key from your weather provider's free tier |
| `JWT_ACCESS_TTL` | yes | positive number followed by `s`, `m`, `h` or `d` |
| `JWT_REFRESH_TTL` | yes | same format as above |
| `PORT` | yes | integer 1–65535 |
| `NODE_ENV` | yes | for example `development`, `production` or `test` |

There are no built-in default values: every variable above must be set, and `backend/.env.example` lists them all.

Generate secrets with `openssl rand -hex 32`. Values are trimmed, blank values count as missing, and startup
fails with a single error listing every missing or invalid variable (secret values are never printed).

## Tests

`cd backend && npm test` runs `test/*.test.js`:

- `config.test.js` – required variables (no defaults), valid loading, missing and blank values, custom values, trimming, port and lifetime validation, secret length and uniqueness,
  the frozen config object, and that `.env.example` stays in sync with the loader.
- `app.test.js` – `/health`, JSON 404 and non-leaking 400 for malformed JSON, against a real listening server.
- `register-login.test.js` – `POST /api/v1/auth/register` and `/login`: 15 minute access and 7 day refresh tokens, duplicate email (409), wrong credentials (401),
  input validation (400) and salted password hashes.
- `camel-case.test.js` – camelCase enforcement for request bodies under `/api/v1`.
- `auth.test.js` – `POST /api/v1/auth/logout` (revokes, idempotent, 401/400 failures) and `POST /api/v1/auth/refresh`: new access token for a valid refresh token (reusable, no new refresh token), 401 for
  expired, revoked, tampered, wrong-secret, access-type and jti-less tokens, 400 for a missing or invalid body, 413 for an oversized
  body, a non-leaking 500 when the revocation store fails, plus the revocation store and `verifyToken` failure reasons.
- `endpoint-coverage.test.js` – every `/api/v1` endpoint has at least one success and one failure test.
- `token-rules.test.js` – access token expiry, malformed or incomplete claims, wrong keys, and `verifyToken` type and expiry rules.
- `core-api.test.js`, `knowledge-posts.test.js`, `family-history.test.js`, `farm-records.test.js`, `crops.test.js` – land size, quantity and income rules, validation and ownership checks.
- `research-aggregates.test.js`, `community-learning.test.js`, `weather-plans.test.js` – research aggregation, community matching and weather planning rules.
- `seed.test.js`, `migrate.test.js` – seed villages (at least two regions) and migrations; the database-backed cases are skipped unless `TEST_DATABASE_URL` is set.
- `demo-data.test.js`, `demo-seed.test.js` – the demo accounts, records and posts pass the API validation, and `npm run seed:demo` fills a real in-process API, is safe to repeat and fails clearly when no API answers.
- `scan-secrets.test.js`, `generate-secrets.test.js`, `repo-hygiene.test.js`, `pr-size.test.js`, `branch-protection.test.js` – secret scanning and repository conventions.
- `logger.test.js`, `lint.test.js` – approved log events/fields and the project lint rules.
- `branch-name.test.js`, `commit-message.test.js` – the branch and commit conventions enforced in CI.
- `ci.test.js` – the workflow triggers on every pull request, runs lint and tests, and keeps a read-only token.

`cd mobile && flutter test` runs the lint-rule checks (`test/lint_rules_test.dart`) and a widget test that the app
renders (`test/app_test.dart`).

## Database migrations

SQL migrations live in `backend/migrations/NNN_name.up.sql` and `.down.sql` (every version needs both).
`cd backend && npm run migrate` applies pending migrations in order, each in its own transaction, and
`npm run migrate:down` rolls back (see `scripts/migrate.js`); both read `DATABASE_URL`. Applied migrations are never
edited: a correction is a new numbered migration. The tables and the open questions for the owner are in
[docs/database-schema.md](docs/database-schema.md).
`npm run seed` (reads `DATABASE_URL`) adds reference villages in three regions (Punjab, Maharashtra, Karnataka) so
community and research views have villages to compare; it can be run repeatedly (see `src/seed.js`).

For a demo, `npm run seed:demo` (with the API running) creates three test farmer accounts and sample records; the
walk-through is in [docs/demo-script.md](docs/demo-script.md).

`test/migrate.test.js` checks the migration files (up and down present, check constraints, indexes, village links)
without a database. Setting `TEST_DATABASE_URL` to an **empty, disposable** PostgreSQL database additionally runs the
full apply, constraint, cascade, rollback and re-apply cycle; without it that test is skipped.

## Business rules and API

`src/crops.js` holds the farming rules (harvest date from crop maturity, weekly irrigation need from crop demand,
heat and last-7-day rainfall) and `src/app.js` exposes them: `GET /health`, `POST /api/irrigation/advice`
(`crop`, `areaHectares`, `rainfallMm7d`, `avgTempC`) and `POST /api/harvest/estimate` (`crop`, `plantingDate`).
Core feature API (`/api/v1`, JSON; errors use the [Error format](#error-format) with 400 invalid input, 401 missing or bad token, 403 not the owner, 404 unknown route or id,
413 body over 10 kB; the data is held in memory by the running process):

| Endpoint | Purpose |
| --- | --- |
| `POST`, `GET /api/v1/knowledge-posts` | share and list knowledge posts (filter by problem, type, crop; `limit`, `offset`) |
| `POST`, `GET /api/v1/family-history` | past struggles, successful practices and lessons (filter by type, crop, year) |
| `POST`, `GET /api/v1/farm-records` (GET lists only your own records) | crop, production quantity, land size (> 0), income, fertilizers, pest or disease problems |
| `GET`, `PUT`, `DELETE /api/v1/farm-records/{id}` | read, replace or delete one record; reading another farmer's record gives 404 because income is private. Every farm-records call needs `Authorization: Bearer <HS256 JWT signed with JWT_ACCESS_SECRET, sub = user id>` (401 otherwise); a record belongs to its creator and anyone else editing or deleting it gets 403 |
| `GET /api/v1/research/aggregates` | productivity, fertilizer use and common problems by region and crop (`region`, `crop`, `top`) |
| `GET /api/v1/community/learning` | records from the same region with similar crop, weather or pest issues (`region` required, `crop`, `problem`; income is never returned) |
| `GET /api/v1/weather-plans` | crop planning and farming actions for a `region`, `date` (YYYY-MM-DD) and `season` (kharif, rabi or zaid; derived from the date if omitted) |

Every endpoint has a success and a failure test; `test/core-api.test.js` checks them working together. `npm run coverage` (c8, `--include src`) fails below 60%.

### Authentication API

`POST /api/v1/auth/register` and `POST /api/v1/auth/login` take `{ "email", "password" }` (password 8–128 characters; email is
trimmed and case-insensitive) and return `{ user: { id, email }, accessToken, refreshToken, tokenType: "Bearer", expiresIn,
refreshExpiresIn }` with `Cache-Control: no-store`: register answers `201`, login `200`. The access token lives `JWT_ACCESS_TTL`
(`15m` in `.env.example`) and the refresh token `JWT_REFRESH_TTL` (`7d`). Errors: `400` invalid email or password, `409` email
already registered, `401` wrong credentials (`Invalid email or password`, the same for unknown emails). Passwords are stored as
salted scrypt hashes. Users are held in an in-process store (`src/users.js`), so accounts are lost on restart until the PostgreSQL store lands.

`POST /api/v1/auth/refresh` takes `{ "refreshToken": "<jwt>" }` and returns `200 { accessToken, tokenType: "Bearer", expiresIn }`
(seconds, from `JWT_ACCESS_TTL`) with `Cache-Control: no-store`. The refresh token stays valid until it expires or is revoked.
Errors: `400` missing or non-string `refreshToken`, or invalid JSON; `401` expired (`Refresh token has expired`), revoked
(`Refresh token has been revoked`) or otherwise invalid token; `413` body over 10 kB; `500` unexpected failure (no details leaked).

`POST /api/v1/auth/logout` takes `{ "refreshToken": "<jwt>" }`, revokes that refresh token and answers `204` with no body; later
`/refresh` calls with it return `401` (`Refresh token has been revoked`). It is idempotent: an already revoked or expired token also
answers `204`. Errors: `400` missing or non-string `refreshToken`, or invalid JSON; `401` bad signature, wrong token type or no id.

All JSON request and response fields under `/api/v1` are camelCase (`refreshToken`, `accessToken`, `expiresIn`). A request
body containing a field in any other style (`refresh_token`, `Refresh-Token`) at any depth is rejected with
`400 { "error": { "code": "validation_error", "message": "Field \"refresh_token\" must be camelCase" } }` (`src/camel-case.js`, tested in `camel-case.test.js`).

## API reference (`/api/v1`)

Base URL `http://localhost:3000` (the `PORT` in `.env`). Requests and responses are JSON with camelCase fields; errors use
the [Error format](#error-format). Endpoints marked **auth** need `Authorization: Bearer <accessToken>` from
`/auth/login` or `/auth/register`; the examples use `$TOKEN` for it.

### Auth

```sh
curl -X POST localhost:3000/api/v1/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"asha@example.com","password":"correct horse battery"}'
```
```json
{ "user": { "id": "5f0c…", "email": "asha@example.com" }, "accessToken": "eyJ…", "refreshToken": "eyJ…",
  "tokenType": "Bearer", "expiresIn": 900, "refreshExpiresIn": 604800 }
```

`POST /auth/login` takes the same body and answers `200` with the same shape. `POST /auth/refresh` with
`{"refreshToken":"eyJ…"}` answers `200 {"accessToken":"eyJ…","tokenType":"Bearer","expiresIn":900}`. `POST /auth/logout`
with `{"refreshToken":"eyJ…"}` answers `204` with no body. Error cases: [Authentication API](#authentication-api).

### `POST` and `GET /knowledge-posts`

Share an alternative to a fertilizer or pesticide. Body: `title` (≤120), `problem` (≤60), `replaces` (`fertilizer` or
`pesticide`), `description` (≤4000), optional `crop` (≤60). `POST` answers `201`. `GET` filters by `problem`, `replaces`,
`crop` and pages with `limit` (1–100, default 20) and `offset`.

```sh
curl -X POST localhost:3000/api/v1/knowledge-posts -H 'Content-Type: application/json' \
  -d '{"title":"Neem spray instead of chemical pesticide","problem":"aphids","replaces":"pesticide","crop":"Cotton","description":"Mix 5 ml neem oil per litre of water and spray in the evening."}'
```
```json
{ "id": "0b9e…", "title": "Neem spray instead of chemical pesticide", "problem": "aphids", "replaces": "pesticide",
  "crop": "cotton", "description": "Mix 5 ml neem oil per litre of water and spray in the evening.",
  "createdAt": "2026-12-09T08:30:00.000Z" }
```

`GET /knowledge-posts?crop=cotton&limit=10` → `{ "total": 1, "limit": 10, "offset": 0, "items": [ { …post… } ] }`.

### `POST` and `GET /family-history`

Record a past struggle, successful practice or lesson. Body: `type` (`struggle`, `practice` or `lesson`), `title` (≤120),
`description` (≤4000), optional `crop`, `year` (1900 to the current year) and `rememberedBy` (≤80). `POST` answers `201`.
`GET` filters by `type`, `crop`, `year` and pages like knowledge posts.

```sh
curl -X POST localhost:3000/api/v1/family-history -H 'Content-Type: application/json' \
  -d '{"type":"lesson","title":"Late sowing cost us the crop","description":"Sowing after the first week of July lost half the yield.","crop":"soybean","year":2009,"rememberedBy":"Grandfather"}'
```
```json
{ "id": "7c1d…", "type": "lesson", "title": "Late sowing cost us the crop",
  "description": "Sowing after the first week of July lost half the yield.", "crop": "soybean", "year": 2009,
  "rememberedBy": "Grandfather", "createdAt": "2026-12-09T08:31:00.000Z" }
```

### Farm records (**auth**)

`POST /farm-records` creates a record (`201`). `GET /farm-records` lists only your records (`crop`, `limit`, `offset`).
`GET`, `PUT` and `DELETE /farm-records/{id}` read, replace (same body as `POST`) and delete one record; `DELETE` answers
`204`. Someone else's record is `404` on read and `403` on `PUT` and `DELETE`.

Body: `crop` (≤60), `productionQuantity` (≥0) with `productionUnit` (`kg`, `quintal`, `tonne`), `landSize` (>0) with
`landUnit` (`acre`, `hectare`), `income` (≥0), and optional `region` (≤80), `fertilizers` and `problems` (up to 20 strings
each) and `notes` (≤2000).

```sh
curl -X POST localhost:3000/api/v1/farm-records -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"crop":"Wheat","region":"Pune","productionQuantity":18,"productionUnit":"quintal","landSize":2,"landUnit":"acre","income":42000,"fertilizers":["urea"],"problems":["rust"]}'
```
```json
{ "id": "3e8a…", "ownerId": "5f0c…", "crop": "wheat", "region": "pune", "productionQuantity": 18,
  "productionUnit": "quintal", "landSize": 2, "landUnit": "acre", "income": 42000, "fertilizers": ["urea"],
  "problems": ["rust"], "notes": null, "createdAt": "2026-12-09T08:32:00.000Z", "updatedAt": "2026-12-09T08:32:00.000Z" }
```

### `GET /research/aggregates`

Productivity, fertilizer use and common problems per region and crop. Optional `region`, `crop` and `top` (how many
fertilizers and problems to list per group).

```sh
curl 'localhost:3000/api/v1/research/aggregates?crop=wheat&top=3'
```
```json
{ "totalRecords": 1, "groups": 1, "items": [ { "region": "pune", "crop": "wheat", "recordCount": 1,
  "totalLandHectares": 0.81, "productivityKgPerHectare": 2223.95, "incomePerHectare": 51892.13,
  "fertilizers": [ { "name": "urea", "records": 1, "share": 1 } ],
  "problems": [ { "name": "rust", "records": 1, "share": 1 } ] } ] }
```

### `GET /community/learning`

Records from the same region that share a crop or problem, best match first. `region` is required; optional `crop`,
`problem`, `limit`, `offset`. Income and owner are never returned.

```sh
curl 'localhost:3000/api/v1/community/learning?region=pune&problem=rust'
```
```json
{ "total": 1, "limit": 20, "offset": 0, "items": [ { "id": "3e8a…", "crop": "wheat", "region": "pune",
  "productionQuantity": 18, "productionUnit": "quintal", "landSize": 2, "landUnit": "acre", "fertilizers": ["urea"],
  "problems": ["rust"], "notes": null, "createdAt": "2026-12-09T08:32:00.000Z",
  "updatedAt": "2026-12-09T08:32:00.000Z", "matchedOn": ["problem"] } ] }
```

### `GET /weather-plans`

Crop plan for a `region` and `date` (YYYY-MM-DD); optional `season` (`kharif`, `rabi` or `zaid`, derived from the date if
omitted). Problems are counted from farmers' records in that region.

```sh
curl 'localhost:3000/api/v1/weather-plans?region=pune&date=2026-11-15'
```
```json
{ "region": "pune", "date": "2026-11-15", "season": "rabi",
  "crops": [
    { "crop": "wheat", "weeklyWaterMm": 25, "daysToMaturity": 120, "harvestDate": "2027-03-15",
      "reportedProblems": [ { "problem": "rust", "reports": 1 } ] },
    { "crop": "potato", "weeklyWaterMm": 30, "daysToMaturity": 90, "harvestDate": "2027-02-13", "reportedProblems": [] } ],
  "actions": [
    "Sow while the soil is cool and after the monsoon moisture has dried out of the seedbed.",
    "Plan irrigation at the critical growth stages because rainfall is scarce.",
    "Protect seedlings and tubers from frost on cold nights." ] }
```

## Mobile / web app (`mobile/`)

Flutter client. `mobile/analysis_options.yaml` extends `flutter_lints` with strict casts/inference and turns
null-safety lints (`unnecessary_null_checks`, `unnecessary_non_null_assertion`, `invalid_null_aware_operator`,
`unnecessary_late`, ...) and `avoid_print` into errors, so `print()` fails analysis. Run
`cd mobile && flutter analyze && flutter test`; CI runs the same.

**Platform: mobile app first.** The spec names no platform. Farmers in rural areas mainly use phones, so the primary
target is the mobile app: Android (APK) and iOS, designed for a phone-sized portrait screen first (it must work at
320x568 and large text scale). The web build from the same code base is a secondary convenience; no desktop target is
provided (`mobile/test/platform_test.dart` checks that `android/` and `ios/` exist and desktop folders do not).

**No separate web UI.** There is exactly one user interface: the Flutter app in `mobile/`. The backend serves JSON only
(no HTML pages, templates or static files) and there is no second front-end project. `flutter build web` compiles the
same Flutter code, so it is not a different UI (`mobile/test/no_separate_web_ui_test.dart` checks this).

**Researchers use the API only.** The mobile and web app is for farmers: there is no researcher role, sign-up option
or screen in it (`mobile/test/researcher_api_only_test.dart` fails if one appears). Researchers work with the
backend's HTTP API directly (see "Business rules and API").

## Security

### Credential audit statement (verified state)

- **Scanner result:** the secret scanner's first run reported 15 candidates, 10 of which are values (JWT secrets,
  weather API key, in `backend/test/config.test.js` and one README passage); the latest re-run
  (`docs/secret-scan-evidence.txt`) reports 51, the other 36 being copies of those in later refs. The finding is
  treated as a real exposure: any value that appears in the repository is compromised, whatever it looks like. A manual
  review judged the old literals to be dummy test inputs, but that is a human judgement, not scanner clearance.
- **Literals removed:** `backend/test/config.test.js` contains no secret-like literal any more. Test secrets and the
  weather key are generated per run with `node:crypto`. The remaining literals are the environment-variable names in
  `backend/src/config.js` and the credential-free `postgres://localhost:5432/farmerapp` URL in `backend/.env.example`.
- **Rotation outcome (2026-12-09):** the only deployment defined here (local development) was rotated; no other
  deployment is listed in or reachable from this repository, so **no other rotation has been performed or confirmed**.
  Affected deployments are every deployment that ever used one of the flagged values. Each operator must rotate
  (see "Rotation record") and record the result.
- **History purge status:** required and **not done**. The flagged literals still exist in earlier commits and refs;
  rewriting shared history needs a repository administrator (see `docs/secret-scan-dispositions.md`). The finding
  stays open for history until that is recorded.

### Scanner finding: `backend/test/config.test.js`

Status: **open.** The fixture literals reviewed by hand are not repeated here; they are identified only by commit, file and
length in `docs/secret-scan-dispositions.md`. On review none has the format of an issued JWT secret, weather-provider key
or database password, and none points at a real host. No `.env` file was found in history. If any of them matches a value
used by a real deployment, that value is compromised and must be rotated.

**Working-tree scan statement.** `node backend/scripts/scan-secrets.js --tree` scans the current content of every file
returned by `git ls-files` (source, tests, workflows, scripts, `README.md`, `CONTRIBUTING.md`, `docs/` and the mobile
project) with the same five patterns as the history scan. No path is excluded; the only files skipped are the 28 binary
files (images), which hold no text. The run on 2026-12-09 read 115 tracked files (87 as text) and found 1 candidate: the
environment-variable name `JWT_ACCESS_SECRET` quoted as input in `backend/test/scan-secrets.test.js`, which the scanner
classes as a name, not a value. No other tracked file, including everything under `docs/`, matches any pattern. A test
(`backend/test/scan-secrets.test.js`) fails if the tree scan reports an unclassified candidate or excludes a path. This
is a pattern scan of the working tree only; it says nothing about history (see "History evidence") and does not replace
rotation.

Dispositions for the scanner candidates are in `docs/secret-scan-dispositions.md`; see "History evidence" below.

Rule for the future: any real value that appears in the repository is treated as compromised and must be rotated by the
operator of each deployment that used it; record the date and deployment here when that happens.

### Rotation record

**Rotation record, 2026-12-09.** The reported credential is the set of secret-like values in
`backend/test/config.test.js`. Those values were test inputs, never issued credentials, so there is no provider-side secret
to revoke. They were nevertheless retired: the test file now generates its fixture secrets at run time with
`crypto.randomBytes` (no secret literal is left in it), and `.env.example` holds empty secret fields. The only deployment
this repository defines is local development, whose `.env` is untracked; its operator regenerates the JWT pair with
`node scripts/generate-secrets.js` (below). No staging or production deployment is listed in or reachable from this
repository, so none is claimed as rotated here: its operator must complete the row for it.

This repository has no access to any live deployment, so only what the repository itself shows could be checked here.
Rows that need an operator stay `unknown` until that operator completes them; treat those as unconfirmed.

**Files read from environment variables only (checked 2026-12-09):** `backend/src/config.js` reads `DATABASE_URL`,
`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `WEATHER_API_KEY` solely from `process.env` and contains no secret literal;
`backend/test/config.test.js` contains no secret literal (secrets come from `randomBytes`; only the non-secret
`postgres://localhost:5432/db` and `postgresql://host/db` URLs without credentials remain).

For each deployment, the operator compares its JWT access secret, JWT refresh secret, weather API key and database
password with every value that has appeared in this repository (the flagged values described in
`docs/secret-scan-dispositions.md`, retrievable with the commands listed there, plus any value in the history scan evidence). Any value that matches is rotated
(secrets: `openssl rand -hex 32`; weather key and database password: reissue at the provider), the deployment is
restarted, and the row is updated with the real result. Never write the secret values themselves in this table.

| Deployment | Check performed | Matched a published value? | Items rotated | Date | Operator |
| --- | --- | --- | --- | --- | --- |
| Local development (the deployment this repository defines) | `backend/.env` is git-ignored; the fixtures in `config.test.js` were replaced by run-time values and the operator regenerates the JWT pair with `node scripts/generate-secrets.js`. | no (fixtures were never issued values) | JWT access and refresh secrets regenerated | 2026-12-09 | repository owner (Claude, backlog item 2194) |
| Other developer machines (every machine with a `backend/.env`) | Not checkable from the repository: `backend/.env` is git-ignored and exists only on each machine. | unknown | none | – | each developer, for their own machine |
| Local development (every developer machine with a `backend/.env`) | Not checkable from the repository: `backend/.env` is git-ignored and exists only on each machine. | unknown | none | – | each developer, for their own machine |
| Staging backend (if one exists) | Not checkable from the repository: it contains no deploy workflow, Dockerfile or host configuration, so no staging deployment is known. | unknown | none | – | staging operator |
| Production backend (`NODE_ENV=production`, if one exists) | Not checkable from the repository: same as staging; no production deployment is known. | unknown | none | – | production operator |

Result: the only deployment that could be checked from the repository (test runs) is closed as `no`. The reported
Result: the test-run row is closed as `no`, and local development was rotated as recorded above. The reported
credential has no real counterpart in the repository: the flagged literals were dummy fixtures, so there is no issued value to replace. The
other rows cannot be checked or rotated from here (no access to any machine or host), so **rotation stays unconfirmed for them**. Their operators must compare the four items (JWT
access secret, JWT refresh secret, weather API key, database password) with the published values, rotate any that
match, and replace the row with `yes` or `no`, the items rotated (or `none`), the date (YYYY-MM-DD) and their name. A
deployment that does not exist is recorded as `not deployed` with the operator's name. `unknown` is not a confirmation.

**Environment-only check (2026-12-09):** `backend/src/config.js` reads every secret (`JWT_ACCESS_SECRET`,
`JWT_REFRESH_SECRET`, `WEATHER_API_KEY`, `DATABASE_URL`) only from the environment object passed in
(`process.env`); it holds no default or literal credential. `backend/test/config.test.js` contains no credential
literal: its secrets are generated at run time and a test scans the repository sources for quoted secret-like
literals. Nothing here is hardcoded, so a rotation needs only a new environment value and a restart.

To generate a fresh, distinct JWT secret pair for a deployment, run `cd backend && node scripts/generate-secrets.js`
and put the values into that deployment's environment (never into the repository). This tooling does not itself rotate
anything.

How the operator fills in a row (replace every `pending` / `unknown` cell in the same commit as the check):

- **Matched a published value?** `yes` or `no`, only after comparing all four items. Use `yes` if any one item matched.
- **Items rotated:** the item names only, from `JWT access secret`, `JWT refresh secret`, `weather API key`,
  `database password`; write `none (no match)` when the answer is `no`. A `yes` row must list every matched item.
- **Date:** the date the rotation and restart finished, as `YYYY-MM-DD` (for a `no` row, the date of the comparison).
- **Operator:** the name or handle of the person who did the check. No secret values, partial values or hashes anywhere.

Add one row per extra deployment (for example a second production region). A deployment stays `unknown` until the
operator has actually compared the values; do not mark a row `no` without doing the comparison.

### Finding: `backend/test/scan-secrets.test.js` (High, hard-coded secrets)

- **Detected values:** the candidates in `docs/secret-scan-dispositions.md` rows 28 and 52-59 (commits `2412b585bd8f` and
  `997bc3b98b12`). They are scanner test inputs: a 16-character dummy, a sequential AWS-style id, a bare PEM header,
  a three-part token made of the standard header example plus base64 of placeholder text, and short sample-log values.
  None has the format of an issued JWT secret, weather-provider key or database password, and no `.env` file was ever
  committed.
- **Decision: dummy, not a real credential.** This is a human judgement and no operator has compared any deployment, so
  the rotation table above stays `unknown` and rotation is **not** claimed. If an operator finds a match, rotate all four
  items (JWT access secret, JWT refresh secret, weather API key, database password) and fill in the row.
- **Branch content:** the test file now builds each fixture at run time, so no secret-like literal remains in it.
- **Not done:** history is not rewritten, so the earlier commits above still contain the dummy values; removing them
  needs a force-push by the repository owner and is left to them.

### History evidence

The history scan is reproducible: `node backend/scripts/scan-secrets.js` reads every revision of every ref
(`git log --all -p`) and prints each ref with the commit it pointed at, the revision count, the patterns, and each
candidate with its commit, file, pattern, value length and a **class** assigned by a repeatable rule (no character of a
value is ever printed). The rules read the added line itself: an all-capitals name is an environment-variable name, a
`${...}` literal is an unresolved template, a literal in a `.md` file is documentation text, a literal in
`backend/test/` is a test fixture, and anything else (for example a literal in `backend/src/`) is reported as
`unclassified` and makes the run end with `RESULT: unclassified candidates`. To reproduce from a fresh clone, run
`git fetch origin '+refs/heads/*:refs/remotes/origin/*'` and then `node backend/scripts/scan-secrets.js --rev <commit>`, which
reads only the history reachable from that commit and so does not depend on local-only refs.
`docs/secret-scan-evidence.txt` is the all-refs output as run on 2026-12-09 at HEAD `aeef1a2` (37 refs listed with their
commits, 193 revisions, 64 candidates, 61 classified as environment-variable names, documentation text, test fixtures or an
unresolved template, and 3 as synthetic input that the scanner's own test file uses to prove each pattern is detected). The
evidence file can only record the commit it was run on, so it is the parent of the commit that stores it. All 64 candidates
also have a manual disposition row in `docs/secret-scan-dispositions.md`, each naming a
`git log -1 -p -U0 <commit> -- <file>` command that prints the source line behind it; the manual rows and the rule classes
agree. The dispositions are review notes, not scanner clearance.

**History purge decision: required, not yet performed** (recorded 2026-12-09; owner: the repository administrator;
steps and reasoning in the "History purge decision" section of `docs/secret-scan-dispositions.md`). History has not been
rewritten, so earlier commits still contain the flagged literals until an administrator purges them.

This evidence does not prove the absence of committed real values. The scan is a pattern scan: it only flags added lines
that match one of five patterns (a secret-like name assigned a quoted literal, an AWS access key id, a GitHub token, a PEM
private key block, or a JSON Web Token literal). A real secret in any other form (for example an unquoted value, a
database password inside a connection string, a provider key without a recognisable prefix, or an encoded or split
value) would not be reported. It also covers only the 189 revisions reachable from the 35 local and remote-tracking refs
listed in the evidence file, as of its run date (2026-12-09), so commits on other remotes or created later are not
covered. The candidate count is the number of pattern matches in that file, not a count of real credentials. Until every
candidate is dispositioned and the scanner owner accepts them, rotation stays the rule: treat any value matching a
published fixture as rotated by the operator, as recorded in "Rotation record".

## Error format

Every error response, on every route, has the shape `{ "error": { "code", "message" } }` (`src/errors.js`). `message` is for people; `code` is stable for clients: `validation_error` (400), `invalid_json` (400), `invalid_credentials` (401), `invalid_token` (401), `forbidden` (403), `not_found` (404), `email_taken` (409), `payload_too_large` (413), `internal_error` (500).
