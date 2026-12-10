# Demo script

About ten minutes, end to end. The API keeps accounts, farm records and posts in memory, so a restart gives a clean
slate and the seed command below can simply be run again.

## Before the demo

1. In `backend/`: `npm ci`, copy `.env.example` to `.env` and fill the blank values (`openssl rand -hex 32` for each
   secret), then `npm start`. The server listens on `PORT` (examples below use 3000).
2. In a second terminal in `backend/`: `npm run seed:demo` (or `node scripts/demo-seed.js http://localhost:<PORT>`).
   Running it again is safe: accounts that already exist are signed in and not filled twice.
3. Client: from `mobile/` run `flutter run -d chrome` (web) or install the APK on a phone.

## Test accounts

All three use the sign-in phrase `Harvest-Demo-2026`.

| Farmer | Email | Region | Seed data |
| --- | --- | --- | --- |
| Gurpreet | `gurpreet.demo@farmerapp.test` | punjab | wheat (yellow rust), rice (drought) |
| Sunita | `sunita.demo@farmerapp.test` | maharashtra | soybean (stem fly), tomato (leaf curl) |
| Rajesh | `rajesh.demo@farmerapp.test` | karnataka | maize (fall armyworm, drought) |

Shared seed data: two natural-alternative posts (neem oil for tomato leaf curl, compost tea for wheat) and one family
history lesson about rice. The data lives in `backend/src/demo-data.js`.

These accounts are for demos only; do not register them on a production deployment.

## Steps

1. **Sign in.** Open the app and sign in as Gurpreet. A wrong phrase shows "Invalid email or password".
2. **Own records.** Open the farm records list: the wheat and rice records appear. Open one, change the notes, save.
3. **Add a record.** Add maize, 20 quintal, 2 acres, income 40000, problem "drought". Try a land size of 0 to show the
   validation message, then correct it.
4. **Privacy.** Sign out and sign in as Sunita: only her soybean and tomato records are listed, and opening one of
   Gurpreet's records by id returns "not found" (income is private).
5. **Community learning.** `GET /api/v1/community/learning?region=punjab&problem=drought` returns Gurpreet's rice record.
6. **Research view.** `GET /api/v1/research/aggregates?top=3` shows the most common fertilizers and problems across the three regions.
7. **Weather plan.** `GET /api/v1/weather-plans?region=maharashtra&date=2026-07-15` returns the kharif season plan
   and the most reported local problems.
8. **Natural alternatives.** `GET /api/v1/knowledge-posts?problem=leaf%20curl` shows the neem oil post.
9. **Family history.** `GET /api/v1/family-history?crop=rice` shows the 1985 lesson.
10. **Sign out.** Log out; the refresh token is revoked and reusing it returns 401.

11. **New farmer.** Sign up with a new email, then log in (signing up again with the same email returns "Email is already
    registered").
12. **First record.** Add a chickpea record and open the list: only that record appears.
13. **Share a natural method.** `POST /api/v1/knowledge-posts` with a title, problem, `replaces` and description.
14. **Community feed.** `GET /api/v1/knowledge-posts?problem=aphids` lists the shared method.
15. **Family history entry.** `POST /api/v1/family-history`, then `GET /api/v1/family-history?crop=chickpea`.
16. **Weather plan.** `GET /api/v1/weather-plans?region=punjab&date=2026-12-01`.

## Dry run

With the API running and seeded, `npm run demo:run` (in `backend/`) performs steps 1 to 16 against the API, prints one
`ok` line per check and stops at the first failure. It removes the records it adds; shared posts and history entries
cannot be deleted, so restart the API for a clean feed.

## Reset

Stop the server (Ctrl+C), run `npm start` again and repeat `npm run seed:demo`.
