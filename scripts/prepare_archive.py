"""List data members or convert one CSV/JSON member to the FITSTAR format.

Run locally with Python 3. No extraction, network calls, or executable content.
All nutrients must already use the units per 100 g documented in README.md.
"""
import argparse
import csv
import io
import json
from pathlib import Path
from zipfile import ZipFile

FIELDS = "id name category diet_type default_unit source".split()
NUMBERS = ("calories_per_100g protein carbs fat fiber iron calcium vitamin_d "
           "b12 vitamin_c sodium").split()


def convert(row, mapping):
    def read(key):
        return row[mapping.get(key, key)]

    record = {k: str(read(k)).strip() for k in FIELDS if k != "diet_type"}
    record["diet_type"] = row.get(mapping.get("diet_type","diet_type")) or None
    for i, key in enumerate(NUMBERS):
        value = row.get(mapping.get(key, key))
        record[key] = None if i>=4 and value in (None, "") else float(value)
    aliases = row.get(mapping.get("aliases", "aliases"), [])
    if isinstance(aliases, str):
        aliases = (json.loads(aliases) if aliases.strip().startswith("[")
                   else [s.strip() for s in aliases.split("|") if s.strip()])
    record["aliases"] = aliases
    units = row.get(mapping.get("serving_units", "serving_units"))
    if not units:
        units = {"g": 1}
        if record["default_unit"] != "g":
            units[record["default_unit"]] = float(read("grams_per_unit"))
        density = row.get(mapping.get("grams_per_ml", "grams_per_ml"))
        if density:
            units["ml"] = float(density)
    record["serving_units"] = json.loads(units) if isinstance(units, str) else units
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--member", help="Exact path of a CSV or JSON file inside the ZIP")
    parser.add_argument("--mapping", type=Path, help="JSON map of FITSTAR key to input column")
    parser.add_argument("--output", type=Path, default=Path("converted.json"))
    args = parser.parse_args()
    mapping = json.loads(args.mapping.read_text()) if args.mapping else {}
    with ZipFile(args.archive) as z:
        members = [s for s in z.namelist() if s.lower().endswith((".csv", ".json"))]
        if not args.member:
            print(json.dumps(members, ensure_ascii=False, indent=2))
            return
        if args.member not in members:
            parser.error("Select a listed CSV or JSON file")
        if z.getinfo(args.member).file_size > 128 * 1024**2:
            parser.error("Split this data table into smaller files before converting")
        with z.open(args.member) as raw, io.TextIOWrapper(raw, encoding="utf-8-sig") as src:
            rows = csv.DictReader(src) if args.member.lower().endswith(".csv") else json.load(src)
            result = []
            for i, row in enumerate(rows, 1):
                try:
                    result.append(convert(row, mapping))
                except (KeyError, TypeError, ValueError) as exc:
                    parser.error(f"Check fields and units at row {i}. {exc}")
    if not result:
        parser.error("No food rows found")
    with args.output.open("x", encoding="utf-8") as out:
        json.dump(result, out, ensure_ascii=False, allow_nan=False, indent=2)
    print(f"Prepared {len(result)} foods in {args.output}. Validate with scripts/import.mjs.")


if __name__ == "__main__":
    main()
