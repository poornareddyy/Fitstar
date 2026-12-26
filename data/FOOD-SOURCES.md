# FITSTAR food references

FITSTAR includes 23,474 food and recipe references, plus 137 separately labelled starter estimates retained for diary compatibility. There are 17,531 reference records with numerical values for all 11 tracked nutrients. Different sources or preparation states can describe the same kind of food. The count represents catalogue records.

| Collection | Reference entries | What the numbers represent |
| --- | ---: | --- |
| [Indian Nutrient Databank (INDB)](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-) | 978 | Calculated Indian recipes from the INDB project by Lindsay Jaacks and collaborators. The recipe code matches the published workbook. No B12 column is provided. |
| [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/) | 16,535 | Foundation Foods (April 2025), SR Legacy (April 2018), and survey foods from FNDDS 2015–16 through 2021–23. The identifier is the FDC ID. FoodData Central data are in the public domain. |
| [AUSNUT 2023](https://www.foodstandards.gov.au/science-data/food-nutrient-databases/ausnut/data-files) | 3,451 | Adapted food nutrient profiles and measures. Survey ID is preserved. © Food Standards Australia New Zealand. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| [UK CoFID 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) | 2,510 | McCance and Widdowson’s Composition of Foods Integrated Dataset. Food codes link the energy, mineral and vitamin sheets. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). |

## How to choose a record

- Match the food's preparation state, variety and brand as closely as possible. Dry and cooked weights can give very different numbers. For a homemade dish, enter your own ingredient amounts and weigh the finished batch in **Create recipe**.
- Search results show calories and protein per 100 g. Open a record to see its source, code and selected serving. Tap **Use 100 g** to compare against the reference. A serving is calculated by multiplying each per-100-g value by its gram weight and dividing by 100.
- All records support grams. When available, a household measure has a specific weight, shown in the serving selector. INDB weights are inferred from the published ratio of serving energy to energy per 100 g. A small bowl can also be labelled katori. Serving sizes vary, so use the actual weight for best results.
- A grey marker means diet classification is uncertain. Classifications are inferred from available ingredient lists, names and food groups. Verify ingredients, allergens and animal-derived additives separately. The **All diets** filter includes unclassified records.
- A dash means the source lacks a usable numerical value. In a combination, if any food lacks a value, the corresponding total, remaining amount and weekly average are unknown. The other nutrients remain usable. A reported zero stays zero. Trace codes and non-numerical values are treated as unknown.
- The values describe reference foods and may differ from your own serving. Published numbers can be rounded, estimated from recipes, imputed, or averaged over samples. Ingredients and brands change over time. Use the current package label where applicable.

## Processing and reproducibility

The [builder](../scripts/build_catalog.py) selects nutrients, standardises units, adds search metadata and filters source records. It requires Python 3.10+ with openpyxl. The shipped JSON and SQL are ready to use without Python. To reproduce them from the original downloads, run these commands in the project directory.

```sh
python3 -m pip install openpyxl
python3 scripts/build_catalog.py
npm run seed
npm test
```

The script caches the original files in the ignored .food-sources directory and checks them against [SHA-256 hashes](catalog-sources.json). Review any upstream changes before updating the hashes. The builder preserves the numerical precision of source fields within the precision of floating-point arithmetic. It converts kJ to kcal by dividing by 4.184, combines D2 and D3 when both components are available, and uses specific or general Atwater energy when the USDA Foundation kcal field is absent. AUSNUT uses energy with fibre. The source definitions of carbohydrate and fibre differ between countries and releases. Source values are retained. USDA supplies separate units and FDC nutrient numbers that differ by edition. The importer maps the two numbering systems explicitly.

Food records must contain usable energy, protein, carbohydrate and fat values. The builder favours newer FNDDS editions for repeated food codes, removes repeated normalised descriptions from the new catalogue, excludes implausible macronutrient totals and screens large energy discrepancies. In particular, 36 of 1,014 INDB entries were excluded by the energy consistency check. This quality screen cannot independently verify each measurement. The source workbooks remain authoritative for their own entries. Verify source usage terms before further redistribution.
