"""Export the local catalogue to a UTF-8 CSV. Blank values represent unknowns."""
import csv
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]) if len(sys.argv)>1 else ROOT / 'FITSTAR-foods.csv'
foods = json.loads((ROOT/'public/catalog.json').read_text()) + json.loads((ROOT/'data/foods.json').read_text())
units = dict(protein='g', carbs='g', fat='g', fiber='g', iron='mg', calcium='mg',
             vitamin_d='ug', b12='ug', vitamin_c='mg', sodium='mg')

def source_url(key):
    if key.startswith('fdc-'):
        return 'https://fdc.nal.usda.gov/food-details/' + key[4:] + '/nutrients'
    if key.startswith('indb-'):
        return 'https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-'
    if key.startswith('cofid-'):
        return 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid'
    if key.startswith('ausnut-'):
        return 'https://www.foodstandards.gov.au/science-data/food-nutrient-databases/ausnut/data-files'
    return ''

with output.open('w',encoding='utf-8-sig',newline='') as stream:
    writer=csv.writer(stream)
    writer.writerow(['food','category','energy_kcal_per_100g',
                     *[f'{field}_{unit}_per_100g' for field,unit in units.items()],
                     'source','source_url','diet_tag_estimated','default_unit','grams_per_unit',
                     'all_units_in_grams','id'])
    for f in foods:
        row = [f['name'], f['category'], f['calories_per_100g'], *[f[k] for k in units],
               f['source'], source_url(f['id']), f['diet_type'], f['default_unit'],
               f['serving_units'][f['default_unit']], json.dumps(f['serving_units'],ensure_ascii=False),f['id']]
        writer.writerow(["'"+x if isinstance(x,str) and x.lstrip().startswith(('=','+','-','@')) else x for x in row])
print(f'Exported {len(foods):,} foods to {output}')
