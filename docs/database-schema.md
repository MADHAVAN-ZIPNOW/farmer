# Database schema – owner confirmation

The product spec names the data FarmerApp stores but gives no exact columns. The schema in
`backend/migrations/001`–`006` is therefore an interpretation of the spec. This page lists every table and the
decisions the owner must confirm or correct before the API and the mobile client are built on top of it.
A correction is a new numbered migration; applied migrations are never edited.

Status: **awaiting owner confirmation** (not yet confirmed).

## Tables and what each one covers

| Table | Spec area | Key columns |
| --- | --- | --- |
| `users`, `refresh_tokens` | Secure sign-in | unique lower-case `email`, `password_hash`, `display_name`, `village_id`; hashed refresh tokens with expiry and revocation |
| `villages` | Village and region | `name`, `region`, unique per (`region`, `name`) |
| `farms` | Farmer land | `owner_id`, `village_id`, `name`, `land_size_ha` (> 0) |
| `crops` | Crop type | case-insensitively unique `name` |
| `production_records` | Production and income | `farm_id`, `crop_id`, `season_year`, `quantity` (>= 0), `income` (>= 0, optional), unique per farm, crop and season |
| `fertilizer_uses` | Fertilizer | `product`, `amount_kg` (>= 0), `applied_on` |
| `pest_disease_incidents` | Pests and diseases | `kind` (`pest` or `disease`), `name`, `pesticide_amount` (>= 0, optional), `noted_on`, `notes` |
| `natural_methods` | Natural farming methods | unique `name`, `description` |
| `knowledge_posts` | Sharing and learning | `author_id`, optional `method_id`, `title`, `body` |
| `family_history_entries` | Family farming history | `farm_id`, `generation` (1–20), `year_from`, `story` |
| `fields`, `records`, `season_figures` | Earlier model (migrations 001–003) | per-field crop, area, coordinates, village and region text; private or shared records; yearly figures |

`village_id` (migration 005) links users, production records, incidents, knowledge posts and family entries to
`villages` so community and research queries can group by village and region. Indexes cover village, region, crop
type and season: `fields` and `season_figures` (003), plus `production_records` season and `crop_id` on fertilizer
uses, incidents and family entries (006).

## Decisions to confirm

1. **Two overlapping models.** `fields`/`season_figures` (001–003) and `farms`/`production_records` (004) both
   describe land and yearly figures. Which one is canonical? Proposal: keep `farms` and `production_records`, move
   any needed columns (coordinates, shared/private visibility) onto them, and drop the older tables in a later
   migration.
2. **Units.** Land is stored in hectares, fertilizer in kilograms, and production `quantity` has no unit column.
   Is one unit per crop enough, or is a `unit` column needed (for example kg, quintal, tonne)?
3. **Income currency.** `income` is a plain amount with no currency. Confirm a single currency or add a column.
4. **Season.** A season is a calendar `season_year`. Confirm there is no need for named seasons (for example
   kharif/rabi) or planting and harvest dates.
5. **Visibility.** Only `records` has a private/shared flag. Should production, incidents and family history be
   shareable per row, or are they always visible to the community in aggregate only?
6. **Deletion.** Deleting a user deletes their farms and entries (`ON DELETE CASCADE`); deleting a village or
   method keeps rows and clears the link (`SET NULL`). Confirm this matches the data-retention expectation.
7. **Personal data.** Only email, display name and village are stored about a farmer. Confirm nothing else
   (phone number, language, photo) is required.
8. **Crop and method lists.** `crops` and `natural_methods` start empty; there is no seed data. Confirm who
   supplies the initial lists.
