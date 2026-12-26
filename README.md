# FITSTAR

FITSTAR is a mobile-first food, fitness and progress tracker built around Indian meals. Look up foods such as rajma, dosa and poha, choose a portion, and see how the meal affects your daily nutrition targets. Use the weekly check-in to compare your logged intake and weight trend with the plan you set at onboarding.

## Open FITSTAR

| Platform | How to start |
| --- | --- |
| Web | [Open FITSTAR in your browser](https://fitstar-poornareddyy.cubicbroth32.chatgpt.site/) |
| Android 8.0 or newer | [Download FITSTAR.apk](https://github.com/poornareddyy/Fitstar/releases/latest/download/FITSTAR.apk) |

On Android, download the APK from GitHub Releases and open it from Downloads. If Android prompts for permission to install from that source, review the prompt and allow the installation. Open **FITSTAR** and create your profile. The installable release is distributed through GitHub Releases. The app and catalogue are bundled for offline use.

The public web and Android builds save profiles, meals and progress on the device. Browser and Android diaries are separate. Clearing browser data or uninstalling the Android app can erase the corresponding diary. An optional Supabase deployment can enable accounts and sync for a self-hosted web instance.

## Use the app

1. **Create your profile.** Enter your age, height, current weight, target weight, timeline, activity level and dietary preference. Review BMI, estimated maintenance calories and suggested calorie and macro targets.
2. **Log a meal.** Choose Breakfast, Lunch, Evening Snack, Dinner or a workout meal. Search by food name, choose grams or an available household measure, then set the quantity. Recent portions, saved combos and yesterday’s meals speed up repeat logging.
3. **Compare foods.** In Food Explorer, try *palak paneer*, *bhindi*, *राजमा* or *डोसा*. Filter by source, category or diet. Open an entry to see its published reference, serving weight and nutrient breakdown. Use **100 g** to compare entries on the same basis.
4. **Save your own recipe.** Add ingredients by weight, enter the cooked batch weight, and define a serving. FITSTAR calculates the nutrition for that recipe and adds it to your searchable catalogue.
5. **Track habits.** Log water, sleep, supplements and workouts. The checklist updates calorie and protein goals from your meals.
6. **Review progress.** Record weigh-ins regularly and open **Review last week** from Progress. FITSTAR compares the last completed Monday–Sunday with the targets in effect at the time. It can suggest a calorie adjustment once enough consistent intake and weight data are available. You choose whether to apply it.

## How nutrition and weekly reviews work

| Catalogue | Entries |
| --- | ---: |
| Indian Nutrient Databank | 978 |
| USDA FoodData Central | 16,535 |
| Australian AUSNUT | 3,451 |
| UK CoFID | 2,510 |
| FITSTAR starter estimates | 137 |
| **Total** | **23,611** |

Every food has energy, protein, carbohydrate and fat values. When available, FITSTAR also tracks fibre, iron, calcium, vitamins D, B12 and C, and sodium. An unavailable value shows as a dash and stays unknown when included in a meal or recipe. Recipe nutrition and household serving weights vary with preparation. Match the entry to the food you actually ate and weigh the serving where practical. [Food sources and import methodology](data/FOOD-SOURCES.md)

FITSTAR estimates energy needs with Mifflin–St Jeor and your activity level. It checks requested weight-loss timelines against calorie and deficit limits. Weekly reviews use logged intake and weigh-ins, require enough data before suggesting changes, and cap adjustments at 100 kcal per day per review. These are adult planning estimates. [Calculation and review details](docs/development.md)

## Build and maintain

Use Node.js 22 or 24.

```sh
npm ci
npm run dev
npm test
npm run build
```

Development runs at `http://localhost:3000`. The production build creates a static website in `out/`, which can be served at the root of any HTTPS origin. The Android app wraps that same static build using an embedded WebView and bundles the assets inside the APK.

| Folder | Contents |
| --- | --- |
| `app/`, `components/` | Next.js screens and React components |
| `lib/` | Nutrition calculations, food search, diary storage and weekly reviews |
| `data/`, `public/` | Food catalogue, source references and static assets |
| `supabase/` | Optional database migrations, row-level security and food imports |
| `android/` | Android shell, manifest and APK build script |
| `scripts/`, `tests/` | Data import and export tools, unit tests and browser checks |

- [Developer guide and Supabase setup](docs/development.md)
- [Build and sign the Android APK](android/README.md)
- [Food data sources and licensing](data/FOOD-SOURCES.md)
- [GitHub releases and checksums](https://github.com/poornareddyy/Fitstar/releases)
