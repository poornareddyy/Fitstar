"""Rebuild the reference catalogue. Run with Python 3.10+ and openpyxl."""
from collections import Counter, defaultdict
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import re
import sys
from urllib.request import urlopen, Request
from zipfile import ZipFile
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / '.food-sources'
CACHE.mkdir(parents=True, exist_ok=True)
INDB = 'https://raw.githubusercontent.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-/main/'
USDA = 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_'
AU = 'https://www.foodstandards.gov.au/sites/default/files/'
FILES = {
    'INDB.xlsx': INDB + 'INDB.xlsx',
    'recipes.xlsx': INDB + 'recipes.xlsx',
    'uk.xlsx': 'https://assets.publishing.service.gov.uk/media/60538b91e90e07527df82ae4/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx',
    'au-foods.xlsx': AU + '2025-09/AUSNUT%202023%20-%20Food%20nutrient%20profiles.xlsx?v=20250903',
    'au-portions.xlsx': AU + '2025-08/AUSNUT%202023%20-%20Food%20measures.xlsx?v=20250829',
    'foundation.zip': USDA + 'foundation_food_csv_2025-04-24.zip',
    'legacy.zip': USDA + 'sr_legacy_food_csv_2018-04.zip',
    'survey.zip': USDA + 'survey_food_csv_2024-10-31.zip',
    'survey20.zip': USDA + 'survey_food_csv_2022-10-28.zip',
    'survey18.zip': USDA + 'survey_food_csv_2020-10-30.zip',
    'survey16.zip': USDA + 'survey_food_csv_2020-03-31.zip',
}
HASHES = json.loads((ROOT / 'data/catalog-sources.json').read_text())
for filename, url in FILES.items():
    path = CACHE / filename
    if not path.exists():
        with urlopen(Request(url, headers={'User-Agent': 'Fitstar food data import 1.0'}), timeout=120) as source:
            content = source.read()
            if hashlib.sha256(content).hexdigest() != HASHES[filename]:
                raise ValueError('Check new upstream version of ' + filename)
            path.write_bytes(content)
    if hashlib.sha256(path.read_bytes()).hexdigest() != HASHES[filename]:
        raise ValueError('Source mismatch: ' + filename)

FIELDS = 'calories_per_100g protein carbs fat fiber iron calcium vitamin_d b12 vitamin_c sodium'.split()
rows, seen, survey_codes = [], set(), set()
skipped = Counter()

def number(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    if x < 0 or not math.isfinite(x):
        return None
    return int(x) if x.is_integer() else x

def vitamin_d(a, b):
    if number(a) is not None and number(b) is not None:
        return number(a) + number(b)

def text(v):
    return ' '.join(str(v or '').split())

def diet(name, category, ingredients=''):
    # Only infer from clear descriptions or ingredient lists. Never certify allergens.
    desc = (ingredients or name).lower()
    desc = re.sub(r'\beggs?,? (?:poultry|chicken|duck|turkey|quail)\b', 'egg', desc)
    desc = re.sub(r'\b(?:coconut|soy|almond|oat|rice|cashew) (?:milk|cream)|(?:peanut|cocoa) butter|eggplant|butter fruit|cream of tartar', '', desc)
    if category in ['Meat & poultry', 'Seafood'] or re.search(
        r'\b(?:meat|chicken|mutton|goat meat|lamb|beef|pork|keema|mince|veal|steak|poultry|turkey|duck|fish|fish\w+|\w+fish|pomfret|mackerel|hilsa|rohu|tuna|salmon|shrimp|prawn|crab|lobster|clam|oyster|sardine|anchov\w+|ham|bacon|salami|sausage|pepperoni|gelatin|gelatine|lard|worcestershire)s?\b', desc):
        return 'Non-Vegetarian'
    if re.search(r'\b(?:egg|eggs|anda|ande|omelet\w*|yolk|mayonnaise)\b', desc):
        return 'Eggetarian'
    if ingredients:
        if re.search(r'\b(?:milk\w*|dairy|curds?|dahi|paneer|chenna|chhena|butter\w*|makkhan|yog\w*|cream|malai|cheese|whey|ghee|kh?o[ay]a?|mawa|honey|lassi|\w+milk|casein)\b', desc):
            return 'Vegetarian'
        if re.search(r'\b(?:bread|biscuit|cake|chocolate|custard|noodles?|margarine|sauce|stock|icecream)\b', desc):
            return None
        return 'Vegan'
    if category in ('Fruit','Vegetables','Fruit & vegetables','Nuts & seeds','Pulses','Grains','Spices') and re.search(
        r'\b(raw|fresh|uncooked|boiled|dry|dried|steamed|plain)\b',desc) and not re.search(
        r'\b(with|added|mixed|mix|salad|soup|prepared|milk|butter|cream|cheese|sauce|fat|seasoned|yogurt|flavou?red|dish)\b',desc):
        return 'Vegan'
    if re.match(r'^(?:milk, (?:whole|lowfat|cow|skim|reduced|nonfat)|yogurt, plain|butter, (?:salted|unsalted))',desc):
        return 'Vegetarian'
    return None

def add(key, name, cat, source, values, units=None, aliases=(), ingredients=''):
    name = text(name)
    norm = re.sub(r'[^\w%]+', ' ', name.casefold()).strip()
    if norm in seen:
        skipped['duplicate description'] += 1
        return False
    vals = [number(x) for x in values]
    if not norm or len(vals) != len(FIELDS) or None in vals[:4] or vals[0] > 1000 or any((x or 0)>100 for x in vals[1:5]) or sum(vals[1:4]) > 102:
        skipped['missing or invalid energy/macros'] += 1
        return False
    kcal, protein, carbs, fat, fiber = vals[:5]
    # Conservative consistency screen, allowing for fibre, normal rounding, different
    # energy factors, and alcohol (energy in addition to the three macronutrients).
    implied = 4*(protein+carbs)+9*fat
    if implied-kcal > max(10,0.15*kcal) + 2.5*(fiber or 0) or (
            cat == 'Indian recipes' and kcal-implied > max(10,0.15*kcal)+2.5*(fiber or 0)):
        skipped['energy mismatch'] += 1
        return False
    seen.add(norm)
    servings = {k:v for k,v in (units or {}).items() if k and v and 0 < v <= 5000 and k != 'g'}
    # Prefer useful household portions to imperial lengths and tiny measures.
    suitable = [k for k,v in servings.items() if k != 'ml' and 0.5 <= v <= 500]
    def rank(k):
        if k in ('bowl','piece','slice','roti','banana','egg','idli','dosa','glass','cup','katori','tbsp','tablespoon'):
            return 0
        if re.search(r'\b(?:inch|oz|ounces?|nfs|cubic|school|undetermined)\b', k):
            return 2
        return 1
    default = min(suitable, key=rank, default='g')
    servings['g'] = 1
    rows.append(dict(id=key.lower(), name=name, category=cat, source=source,
        diet_type=diet(name,cat,ingredients), aliases=sorted({text(a) for a in aliases if text(a) and text(a).lower()!=name.lower()}),
        serving_units=servings, default_unit=default, **dict(zip(FIELDS, vals))))
    return True

def workbook(name):
    return load_workbook(CACHE / (name + '.xlsx'), read_only=True, data_only=True)

def india():
    ingredients, original = defaultdict(list), {}
    for r in workbook('recipes').active.iter_rows(min_row=2,values_only=True):
        original[r[1]] = r[2]
        ingredients[r[1]].extend([text(r[4]),text(r[10])])
    for r in workbook('INDB').active.iter_rows(min_row=2,values_only=True):
        code, name = r[:2]
        units = {}
        if text(r[42]) and number(r[44]) and number(r[4]):
            # Published serving energy and per-100g energy use the same cooked yield.
            grams = round(100*r[44]/r[4],4)
            label = text(r[42])
            if 1 <= grams <= 500 and not ('cup' in label and grams>300):
                units[label] = grams
                if label == 'bowl' and grams <= 250:
                    units['katori'] = grams
        add('indb-'+code, name, 'Indian recipes', 'INDB · '+code,
            [r[4],r[6],r[5],r[7],r[9],r[19],r[14],vitamin_d(r[28],r[29]),None,r[40],r[17]],
            units,[original.get(code), *re.findall(r'\(([^)]+)\)',name)],' '.join(ingredients[code]))

US_CATS = 'Other|Dairy & eggs|Spices|Infant foods|Fats & oils|Meat & poultry|Soups & sauces|Meat & poultry|Cereals|Fruit|Meat & poultry|Vegetables|Nuts & seeds|Meat & poultry|Drinks|Seafood|Pulses|Meat & poultry|Bakery|Sweets|Grains|Fast food|Mixed dishes|Snacks|Regional foods|Restaurant'.split('|')
SURVEY_CATS = ['Other','Dairy','Protein foods','Mixed dishes','Grains','Snacks & sweets','Fruit & vegetables','Drinks','Condiments','Other']
def usda(filename, title):
    survey = filename.startswith('survey')
    is_foundation = filename == 'foundation'
    with ZipFile(CACHE / (filename+'.zip')) as archive:
        def read(table):
            path = next(n for n in archive.namelist() if n.split('/')[-1] == table+'.csv')
            with archive.open(path) as stream:
                yield from csv.DictReader(io.TextIOWrapper(stream,encoding='utf-8-sig'))
        foods = {f['fdc_id']: f for f in read('food') if not is_foundation or f['data_type']=='foundation_food'}
        if survey:
            for r in read('survey_fndds_food'):
                f = foods[r['fdc_id']]
                f['code'] = r['food_code']
                f['cat'] = r.get('wweia_category_number') or r.get('wweia_category_code')
            foods = {i:f for i,f in foods.items() if f['code'] not in survey_codes}
        # FNDDS 2019-20 and 2021-23 use legacy nutrient numbers in the CSV.
        codes = ('208 203 205 204 291 303 301 328 418 401 307' if filename in ('survey','survey20')
                 else '1008 1003 1005 1004 1079 1089 1087 1114 1178 1162 1093').split()
        include = set(codes + ['2048','2047'])
        data, portions = defaultdict(dict), defaultdict(dict)
        for r in read('food_nutrient'):
            ident, k = r['fdc_id'],r['nutrient_id']
            if ident in foods and k in include:
                data[ident][k] = number(r['amount'])
        measure = {r['id']:r['name'] for r in read('measure_unit')} if is_foundation else {}
        for r in read('food_portion'):
            ident = r['fdc_id']
            if ident not in foods or not number(r['gram_weight']):
                continue
            if survey:
                label = r['portion_description']
                if not label.startswith('1 '):
                    continue
                label, n = label[2:],1
            else:
                n = number(r['amount'])
                if not n: continue
                label = measure.get(r['measure_unit_id'], r['modifier'])
                if is_foundation and r['portion_description']:
                    label = text(label)+' '+r['portion_description']
            label = text(label).lower()
            grams = round(number(r['gram_weight'])/n, 6)
            if not label or len(label)>34 or re.search(r'^(?:undetermined|quantity|unknown|not specified|[0-9]|nfs|measure|unit$|portion$)',label):
                continue
            if label in ('fl oz','fluid ounce'):
                portions[ident]['ml'] = round(grams/29.5735295625,6)
            if len(portions[ident])<5 and grams <= 1500:
                portions[ident].setdefault(label,grams)
        for ident,f in foods.items():
            vals = [data[ident].get(c) for c in codes]
            if is_foundation and vals[0] is None:
                vals[0] = data[ident].get('2048',data[ident].get('2047'))
            if survey:
                cat = SURVEY_CATS[int(f['cat'][0])]
            else:
                idx = int(f['food_category_id'] or 0)
                cat = US_CATS[idx] if idx<len(US_CATS) else 'Other'
            if cat=='Infant foods' or re.search(r'^(?:babyfood|baby |infant formula|milk, human|formula, infant)',f['description'],re.I):
                continue
            if add('fdc-'+ident,f['description'],cat,'USDA '+title+' · '+ident,vals,portions[ident]) and survey:
                survey_codes.add(f['code'])

def australia():
    cat = dict(zip(range(11,35),'Drinks|Grains|Bakery|Fats & oils|Seafood|Fruit|Eggs|Mixed dishes|Dairy|Infant foods|Soups & sauces|Nuts & seeds|Condiments|Vegetables|Pulses|Snacks|Desserts|Sweets|Drinks|Meal replacements|Supplements|Infant foods|Meat & poultry|Supplements'.split('|')))
    portions = defaultdict(dict)
    for r in workbook('au-portions').worksheets[1].iter_rows(min_row=4,values_only=True):
        if not number(r[9]) or not r[5]: continue
        u = portions[r[0]]
        label = ', '.join(text(x) for x in r[5:9] if text(x))
        if text(r[5]).lower() == 'density':
            if number(r[10]):
                u['ml'] = round(r[9]/r[10],6)
            continue
        if number(r[4]) and len(label)<=34 and len(u)<5:
            if number(r[10]):
                label += f' ({r[10]/r[4]:g} ml)'
            u.setdefault(label,round(r[9]/r[4],6))
    for r in workbook('au-foods').worksheets[1].iter_rows(min_row=4,values_only=True):
        if not r[0]: continue
        category = cat.get(int(str(r[0])[:2]), 'Other')
        if category in ('Infant foods','Supplements'): continue
        add('ausnut-'+str(r[0]),r[3],category,'AUSNUT 2023 · '+str(r[0]),
            [r[4]/4.184,r[7],r[9],r[8],r[15],r[20],r[18],vitamin_d(r[42],r[43]),r[40],r[41],r[25]],portions[r[0]])

def britain():
    wb = workbook('uk')
    base, mineral, vitamin = [{r[0]:r for r in ws.iter_rows(min_row=4,values_only=True) if r[0]} for ws in wb.worksheets[3:6]]
    cats = dict(zip('DHGFJPWAMB OCS'.replace(' ',''),'Vegetables|Spices|Nuts & seeds|Fruit|Seafood|Drinks|Condiments|Grains|Meat & poultry|Dairy|Fats & oils|Eggs|Snacks'.split('|')))
    for code,r in base.items():
        group = r[3][0]
        if group=='Q': continue
        m, v = mineral[code], vitamin[code]
        add('cofid-'+code,r[1],cats.get(group,'Other'),'UK CoFID 2021 · '+code,
            [r[12],r[9],r[11],r[10],r[25],m[12],m[9],v[10],v[19],v[23],m[7]])

india()
for edition,label in [('foundation','Foundation 2025'),('survey','FNDDS 2021–23'),('survey20','FNDDS 2019–20'),
                      ('survey18','FNDDS 2017–18'),('survey16','FNDDS 2015–16'),('legacy','SR Legacy 2018')]:
    usda(edition,label)
australia()
britain()
assert len({r['id'] for r in rows}) == len(rows)
assert len(rows)>18000
print(Counter(r['source'].split(' · ')[0] for r in rows))
print(len(rows),'foods,',sum(None not in [r[k] for k in FIELDS] for r in rows),'all nutrients,',skipped)
(ROOT/'public/catalog.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n')
