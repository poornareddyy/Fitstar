# FITSTAR

Fitness like a superstar

A mobile-first Next.js App Router app for Indian food logging, body analytics and habit tracking. It uses React, TypeScript, Tailwind CSS, Lucide, Recharts and the Supabase JS client.

## Run locally

Use Node.js 22 or 24 and npm. From the project folder run

```sh
npm ci
npm run dev
```

Visit http://localhost:3000. Run `npm run build` to generate the static site in `out/`. Use `python3 -m http.server 3000 --directory out` to test that build locally. Use HTTPS when hosting away from localhost.

FITSTAR opens profile setup on your first visit. Enter your body metrics and goals, review your plan, then select **Save plan** to open your dashboard with an empty food diary. If an earlier version saved a sample profile in your browser, the new setup screen opens automatically. Local data stays in this browser’s local storage, which is accessible to anyone sharing that browser profile. Clearing site data erases it. Day boundaries and date selectors use India Standard Time.

- **Dashboard** shows today’s calories and macros. Open **View details** for macro rings and the complete micronutrient table. Tap a water row to correct a total or use the 250 ml shortcut. Open the sliders to customise water, sleep and supplements.
- **Meal Log** shows recent foods and remembers their last portions. Select a logged entry’s pencil to adjust its serving. When a meal is empty, **Copy yesterday’s meal** can reuse the corresponding meal from the prior day. **My combos** continues to support one-tap logging.
- **Food Explorer** shows catalogue and personal recipes. Choose **Create recipe**, enter ingredient weights and the finished batch weight, then set a serving name and weight. Saved recipes are private and work in meal searches and combos. Each food or recipe shows its nutrition source and serving weight.
- **What can I eat next?** compares measured portions against the selected day’s remaining calories, macros and sodium and uses the profile's diet preference. Suggestions open the serving picker before logging.
- **Progress** shows weekly nutrition and protein consistency, individual weigh-ins, a seven-day rolling weight average and the projected goal line. The goal-date estimate uses 30 days of history and requires at least three weigh-ins spanning a week.

- **Weekly check-in** reviews the last completed Monday–Sunday in India Standard Time. It compares logged intake with the targets in effect on those days and compares average weights from two completed weeks. To qualify for a calorie change, log food on at least five days, stay within 20% of target on at least five days with a weekly average within 10%, and record at least two weigh-ins two or more days apart in each week. The review also needs enough days on the current targets.
- Suggested calorie changes are limited to 100 kcal per day per review and stay within 300 kcal of the base plan and the app’s calorie limits. If you select **Apply new plan**, FITSTAR updates the dashboard, checklist and food suggestions from that day forward. Past targets and weigh-ins are preserved. The same review can be applied once.

## Connect Supabase

1. In a new Supabase project, apply [migration 001](../supabase/migrations/001_fitstar.sql), [migration 002](../supabase/migrations/002_personal_recipes.sql), [migration 003](../supabase/migrations/003_weekly_nutrition_plans.sql), [migration 004](../supabase/migrations/004_food_references.sql), then [the starter seed](../supabase/seed.sql). Import [the reference catalogue](../supabase/catalog.sql) with psql or run `node scripts/import.mjs public/catalog.json --upload` with the admin environment described below. Apply any missing migrations to an existing installation before running this version. Both seed files can be reapplied by food ID.
2. Enable email/password authentication and set Supabase Auth’s site URL to the final origin for confirmation emails.
3. Copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` to the project URL and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the project’s publishable or legacy anon key. Restart development or rebuild production. Keep service-role credentials out of the app.
4. Open the avatar menu and select **Sign in or create account**. A new account starts with onboarding. Cloud accounts and local diaries are separate. No sample meals or local health information are uploaded on sign-in.
5. To verify a deployment, create two test accounts. Save a meal, combo, weigh-in and habit with one account. Confirm persistence after reloading. Check that the second account sees its own empty diary and cannot access the first account’s records.

Row level security restricts every personal table to the authenticated owner. A composite foreign key pairs each meal item or combo item with the same owner as its parent. Authenticated users have read-only catalogue access. The database computes grams and nutrition snapshots from the referenced food on insert. Two invoker functions make multi-item meal and combo writes atomic. The client updates immediately, queues cloud writes, and reports failed sync. It reloads data at sign-in and on page reload. It does not merge simultaneous edits from two devices.

The local verification suite uses PostgreSQL through PGlite with test roles and a simulated Auth identity. Hosted sign-in, email confirmation and PostgREST require an actual project and have not been verified in this workspace.

## Catalogue and bulk import

The browser loads [23,474 additional food references](../public/catalog.json) separately from the app bundle. The total is 23,611 records. [Data sources and methodology](../data/FOOD-SOURCES.md) cover the 978 Indian recipes and the USDA, Australian and UK composition tables. The Food Explorer supports source, diet, category and nutrient coverage filters, search with Hindi and English terms, and comparison per 100 g. The meal logger starts with your diet preference. Clear filters to include entries with unverified ingredients.

[The 137 starter foods](../data/foods.json) are illustrative estimates for common ingredients and prepared foods. This is an independent catalogue. The starter values have no IFCT certification. Food photos are illustrations. Recipe nutrition, household volumes and serving weights vary. Verify data sources, preparation state, nutrients, serving weights and usage rights before public or clinical use.

Every JSON row uses a stable lowercase ID, display name, category, diet type, aliases, source, nutrient values per 100 g, serving weights in grams and a default unit. The canonical format is shown in [foods.json](../data/foods.json). Fields use the following units.

| Fields | Units per 100 g |
| --- | --- |
| calories_per_100g | kcal |
| protein, carbs, fat, fiber | g |
| iron, calcium, vitamin_c, sodium | mg |
| vitamin_d, b12 | µg |

Each serving map includes `"g": 1`. Food-specific household units and `ml` are included when a gram conversion is available. Use JSON null for unknown diet tags or unavailable fibre and micronutrients. Calories, protein, carbohydrate and fat are required. Grams-only foods open at 100 g. For example, cow milk uses 1.03 g/ml and approximately 258 g per glass. Do not treat missing measurements as verified zeros.

### Prepare an archive on your own computer

The optional Python 3 helper lists CSV and JSON entries without extracting unrelated files. It accepts a UTF-8 CSV or a JSON array. Inspect and convert source units to the documented basis before importing.

```sh
python3 scripts/prepare_archive.py archive.zip
python3 scripts/prepare_archive.py archive.zip --member foods.csv --output converted.json
node scripts/import.mjs converted.json converted.sql
```

Use the exact member path returned by the first command. Add `--mapping mapping.json` to the second command to rename incoming columns. For example, a mapping can contain `{"name":"Food Name","calories_per_100g":"Energy (kcal)"}`. CSV aliases may be separated with a vertical bar. Supply serving_units as JSON or use default_unit and grams_per_unit, plus grams_per_ml for drinks. The helper does not infer missing composition, density, preparation state or dietary classifications from images or food names.

### Load data

- Run `npm run seed` to validate the bundled JSON and regenerate the seed SQL.
- Run `python3 scripts/export_catalog.py` to export a CSV with all local foods, units and sources. Blank nutrients are unknown. Vitamin D and B12 use micrograms (ug).
- Run `node scripts/import.mjs foods.json output.sql` for a separate SQL file. Review and apply it in the Supabase SQL editor.
- For large catalogues, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in a trusted administrator shell, then run `node scripts/import.mjs foods.json --upload`. The importer validates all rows before sending batches of 250. Earlier batches can remain if a later request fails. Re-running upserts by ID.
- For local mode, keep extra custom rows in `data/foods.json` so rebuilding the reference catalogue preserves them. Use unique IDs and rebuild the app. Authenticated sessions read the database catalogue in pages of 500. Both database seed files must be applied for the full catalogue.

## Calculation notes

The adult planner uses BMI, the 18.5–24.9 reference interval, Mifflin–St Jeor and activity multipliers of 1.2, 1.375, 1.55, 1.725 and 1.9. One month is approximated as 4.345 weeks. Estimated daily energy change equals the target weight change in kg multiplied by 7,700 and divided by the timeline in days.

The calculation displays a warning and limits weight-loss targets to a maximum 1,000 kcal daily deficit and a minimum 1,200 kcal for women or 1,500 kcal for men. It offers the shortest longer timeline satisfying both constraints when possible. An unusually high surplus or underweight target also prompts review. These are planning estimates for adults. Pregnancy, lactation, illness and individual clinical needs require professional assessment.

The protein defaults for loss, gain and maintenance are 1.8, 1.6 and 1.4 g/kg respectively, capped at 35% of energy. Fat accounts for 27%, 25% and 30% respectively. Carbohydrates use remaining energy. Fiber uses 14 g per 1,000 kcal. Micronutrient planning references are based on the ICMR–NIN 2020 adult recommendations, with age 51 as a simplified proxy for postmenopausal needs. Sodium is capped at 2,000 mg per day. See [the engine](../lib/engine.ts) for the exact defaults.

Protein completion begins at 95% of target. Calorie completion is within 100 kcal inclusive. Day-level adherence is the percentage of enabled checks completed. Missing days within the plan count towards the consistency denominator. Weight forecasting uses a least-squares fit to recorded weights by date, starting from the latest measurement. It withholds a date if there are insufficient measurements or the fitted slope is moving away from the goal.

## Verification

```sh
npm test
npm run build
python3 -m http.server 3000 --directory out
# In a separate terminal with the server running
npm run browser
```

The browser suite uses a clean headless Chromium context and the full reference catalogue. Override `CHROMIUM` or `APP_URL` if needed. Set `SHOTS` to an existing directory for screenshots. It exercises responsive layouts, theme switching, diary persistence, portions, combos, nutrition details, charts, onboarding, calorie guardrails and daily targets.
