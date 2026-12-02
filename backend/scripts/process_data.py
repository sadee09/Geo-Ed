"""
Data Processor
Reads the downloaded LDOE XLSX files (2021–2025), normalizes columns, and outputs:
  - schools.json      — all schools with SPS, grade, district, and 5-year trend
  - parishes.json     — parish-level aggregates for the map
  - sps_trends.json   — year-over-year avg SPS per parish for trend charts

XLSX structure (confirmed by inspection):
  - Row 0: empty
  - Row 1: title
  - Row 2: notes / partial subheader
  - Row 3: actual column headers  (row 4 for 2021 only)
  - Row 4+: data

Key columns present in each year file:
  'School', 'School System', '{year} Letter Grade', '{year} SPS' (or '{year} Simulated SPS')

2021 note: SPS values are formatted as 'C19-60.5' — we strip to the numeric part (60.5).
"""

import json
import os
import re
import pandas as pd

RAW_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "raw")
PROCESSED_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "processed")

SPS_FILES = [
    {"year": 2025, "filename": "2025-school-performance-scores.xlsx", "header_row": 3},
    {"year": 2024, "filename": "2024-school-performance-scores.xlsx", "header_row": 3},
    {"year": 2023, "filename": "2023-school-performance-scores.xlsx", "header_row": 3},
    {"year": 2022, "filename": "2022-school-performance-scores.xlsx", "header_row": 3},
    {"year": 2021, "filename": "2021-school-performance-scores.xlsx", "header_row": 4},
]

DATA_SHEETS = ["School", "Alternative School", "Alternative"]


def find_col_contains(df_cols: list, *keywords: str) -> str | None:
    for col in df_cols:
        col_lower = str(col).lower().strip()
        if all(kw.lower() in col_lower for kw in keywords):
            return col
    return None


def parse_sps_value(raw: str) -> float | None:
    if not raw or str(raw).strip() in ("", "nan", "N/A"):
        return None
    raw = str(raw).strip()
    # Handle '2021 Simulated SPS' format like 'C19-60.5' or 'A-100.2'
    match = re.search(r"(\d+\.?\d*)$", raw)
    if match:
        try:
            v = float(match.group(1))
            return round(v, 1) if 0 < v <= 150 else None
        except ValueError:
            return None
    return None


def clean_grade(val: str) -> str:
    val = str(val).strip().upper()
    return val[:1] if val[:1] in "ABCDFT" else ""


# Louisiana's 64 official parish names (canonical form used throughout the app)
LOUISIANA_PARISHES = {
    "acadia", "allen", "ascension", "assumption", "avoyelles", "beauregard",
    "bienville", "bossier", "caddo", "calcasieu", "caldwell", "cameron",
    "catahoula", "claiborne", "concordia", "desoto", "east baton rouge",
    "east carroll", "east feliciana", "evangeline", "franklin", "grant",
    "iberia", "iberville", "jackson", "jefferson", "jefferson davis",
    "la salle", "lasalle", "lafayette", "lafourche", "lincoln", "livingston",
    "madison", "morehouse", "natchitoches", "orleans", "ouachita", "plaquemines",
    "pointe coupee", "rapides", "red river", "richland", "sabine",
    "st. bernard", "st. charles", "st. helena", "st. james",
    "st. john the baptist", "st. landry", "st. martin", "st. mary",
    "st. tammany", "tangipahoa", "tensas", "terrebonne", "union",
    "vermilion", "vernon", "washington", "webster", "west baton rouge",
    "west carroll", "west feliciana", "winn",
}

# Maps every non-standard LDOE school system name to its actual Louisiana parish.
# City school districts, charter networks, lab schools, and special institutions
# are all mapped here. "Statewide" is used for virtual/juvenile/special schools
# that don't belong to a single parish.
SCHOOL_SYSTEM_TO_PARISH: dict[str, str] = {
    # --- City / community school districts ---
    "city of baker school district":          "East Baton Rouge",
    "city of bogalusa school district":       "Washington",
    "city of monroe school district":         "Ouachita",
    "central community school district":      "East Baton Rouge",
    "zachary community school district":      "East Baton Rouge",
    # --- Charter schools / networks ---
    "acadiana renaissance charter academy":   "Lafayette",
    "advantage charter academy":              "East Baton Rouge",
    "athlos academy of jefferson":            "Jefferson",
    "avoyelles public charter school":        "Avoyelles",
    "belle chasse academy":                   "Plaquemines",
    "collegiate baton rouge":                 "East Baton Rouge",
    "community school for apprenticeship learning, inc.": "East Baton Rouge",
    "d'arbonne woods charter school":         "Union",
    "delhi charter school":                   "Richland",
    "delta charter group":                    "Ouachita",
    "discovery health sciences foundation":   "East Baton Rouge",
    "geo next generation high school":        "East Baton Rouge",
    "geo prep academy of greater baton rouge": "East Baton Rouge",
    "geo prep mid-city of greater baton rouge": "East Baton Rouge",
    "howard school":                          "Caddo",
    "iberville charter academy":              "Iberville",
    "impact charter school":                  "East Baton Rouge",
    "international school of louisiana":      "Orleans",
    "jcfa lafayette":                         "Lafayette",
    "jcfa-east":                              "East Baton Rouge",
    "js clark leadership academy":            "Caddo",
    "lafayette charter foundation":           "Lafayette",
    "lake charles charter academy foundation, inc.": "Calcasieu",
    "lake charles college prep":              "Calcasieu",
    "lincoln preparatory school":             "East Baton Rouge",
    "louisiana key academy baton rouge":      "East Baton Rouge",
    "louisiana key academy- caddo":           "Caddo",
    "louisiana key academy- northshore":      "St. Tammany",
    "louisiana school for math science & the arts": "Natchitoches",
    "louisiana virtual charter academy":      "Statewide",
    "lsu laboratory school":                  "East Baton Rouge",
    "lycee francais de la nouvelle-orleans":  "Orleans",
    "new harmony high institute":             "Orleans",
    "new orleans center for creative arts":   "Orleans",
    "new orleans military & maritime academy": "Orleans",
    "new vision learning academy":            "Jefferson",
    "noble minds":                            "East Baton Rouge",
    "northeast claiborne charter":            "Claiborne",
    "pelican educational foundation- kenilworth science": "East Baton Rouge",
    "recovery school district - baton rouge": "East Baton Rouge",
    "recovery school district - louisiana":   "Orleans",
    "southern university lab school":         "East Baton Rouge",
    "southwest louisiana charter academy":    "Calcasieu",
    "st. landry primary school, incl.":       "St. Landry",
    "the max charter school":                 "East Baton Rouge",
    "thrive academy":                         "Jefferson",
    "university view academy, inc. (frm la connections)": "Statewide",
    "v. b. glencoe charter school":           "Caddo",
    "vermilion charter foundation, inc":      "Vermilion",
    "voices for international business & education": "Orleans",
    "willow charter academy":                 "Jefferson",
    # --- Special / statewide institutions ---
    "juvenile site":                          "Statewide",
    "office of juvenile justice":             "Statewide",
    "special school district":                "Statewide",
}


def extract_parish(school_system: str) -> str:
    if not school_system or str(school_system).strip().lower() in ("", "nan", "none", "n/a"):
        return "Unknown"

    raw = str(school_system).strip()
    key = raw.lower()

    # 1. Direct lookup in our mapping table
    if key in SCHOOL_SYSTEM_TO_PARISH:
        return SCHOOL_SYSTEM_TO_PARISH[key]

    # 2. Strip common suffixes: "Acadia Parish" → "Acadia"
    cleaned = re.sub(
        r"\s*(parish school system|school system|school district|parish schools|parish)\s*$",
        "", raw, flags=re.IGNORECASE,
    ).strip()

    # 3. If the cleaned name matches a known parish, return it in Title Case
    if cleaned.lower() in LOUISIANA_PARISHES:
        return cleaned.title()

    # 4. Check if any known parish name appears inside the system name
    #    e.g. "Desoto Parish" → "Desoto", "St. Tammany Parish" → "St. Tammany"
    for parish in sorted(LOUISIANA_PARISHES, key=len, reverse=True):
        if parish in key:
            return parish.title()

    # 5. Fallback — keep the cleaned system name; it will appear in the data
    #    but won't match a map polygon. Frontend can filter these out.
    return cleaned.title()


def load_sps_file(filepath: str, year: int, header_row: int) -> pd.DataFrame | None:
    if not os.path.exists(filepath):
        print(f"  [MISSING] {os.path.basename(filepath)}")
        return None

    try:
        xl = pd.ExcelFile(filepath)
        dfs = []

        for sheet_name in xl.sheet_names:
            if not any(s.lower() in sheet_name.lower() for s in DATA_SHEETS):
                continue

            df = pd.read_excel(filepath, sheet_name=sheet_name, header=header_row, dtype=str)
            df.columns = [str(c).strip() for c in df.columns]

            school_col = find_col_contains(df.columns.tolist(), "school") or \
                         next((c for c in df.columns if str(c).lower().strip() == "school"), None)
            system_col = find_col_contains(df.columns.tolist(), "school", "system") or \
                         next((c for c in df.columns if "system" in str(c).lower()), None)
            sps_col = find_col_contains(df.columns.tolist(), str(year), "sps") or \
                      find_col_contains(df.columns.tolist(), str(year), "simulated")
            grade_col = find_col_contains(df.columns.tolist(), str(year), "letter", "grade") or \
                        find_col_contains(df.columns.tolist(), str(year), "letter")
            site_col = next((c for c in df.columns if "site" in str(c).lower() and "code" in str(c).lower()), None)

            if school_col is None:
                print(f"  [SKIP] {year}/{sheet_name}: no 'School' column found")
                continue

            result = pd.DataFrame()
            result["school_name"] = df[school_col].fillna("").str.strip()
            result["school_system"] = df[system_col].fillna("").str.strip() if system_col else ""
            result["site_code"] = df[site_col].fillna("").str.strip() if site_col else ""
            result["sps_raw"] = df[sps_col].fillna("").str.strip() if sps_col else ""
            result["grade_raw"] = df[grade_col].fillna("").str.strip() if grade_col else ""
            result["year"] = year
            result["sheet"] = sheet_name

            result = result[result["school_name"].str.len() > 2].copy()
            # Drop rows where school_name is clearly a header remnant
            result = result[~result["school_name"].str.lower().str.contains("school name|site code|unnamed", na=False)]

            dfs.append(result)

        if not dfs:
            print(f"  [WARN] {year}: no usable sheets found")
            return None

        combined = pd.concat(dfs, ignore_index=True)
        print(f"  [OK]  {year}: {len(combined)} school records across {len(dfs)} sheet(s)")
        return combined

    except Exception as e:
        print(f"  [ERROR] {year}: {e}")
        return None


def build_schools_json(all_dfs: list) -> list:
    all_data = pd.concat(all_dfs, ignore_index=True)

    # Use 2025 data as the primary roster
    base_year = max(df["year"].max() for df in all_dfs)
    base = all_data[all_data["year"] == base_year].copy()
    base["parish"] = base["school_system"].apply(extract_parish)
    base["letter_grade"] = base["grade_raw"].apply(clean_grade)
    base["sps"] = base["sps_raw"].apply(parse_sps_value)

    # Build SPS trend: pivot year → sps_score per school
    all_data["sps_numeric"] = all_data["sps_raw"].apply(parse_sps_value)
    pivot = all_data.pivot_table(
        index="school_name",
        columns="year",
        values="sps_numeric",
        aggfunc="first",
    ).reset_index()
    pivot.columns = [
        str(int(c)) if isinstance(c, (int, float)) else c
        for c in pivot.columns
    ]

    meta = base[["school_name", "school_system", "parish", "letter_grade", "site_code", "sps"]].drop_duplicates("school_name")
    # Inner join — drop historical schools (in 2021-2024 only) that don't exist
    # in the 2025 roster. They would otherwise carry NaN parish/site_code and
    # pollute the district map.
    merged = pivot.merge(meta, on="school_name", how="inner")

    schools = []
    for _, row in merged.iterrows():
        sps_trend = {}
        for year in [2021, 2022, 2023, 2024, 2025]:
            col = str(year)
            if col in row and pd.notna(row[col]):
                sps_trend[year] = float(row[col])

        schools.append({
            "school_name": str(row.get("school_name", "")),
            "school_system": str(row.get("school_system", "")),
            "parish": str(row.get("parish", "")),
            "site_code": str(row.get("site_code", "")),
            "letter_grade_2025": str(row.get("letter_grade", "")),
            "sps_2025": row.get("sps") if pd.notna(row.get("sps", float("nan"))) else None,
            "sps_trend": sps_trend,
        })

    return schools


def build_parishes_json(schools: list) -> list:
    parish_map: dict = {}

    for school in schools:
        parish = school.get("parish") or "Unknown"
        if parish not in parish_map:
            parish_map[parish] = {
                "parish": parish,
                "total_schools": 0,
                "grade_counts": {},
                "sps_2025_list": [],
                "sps_by_year": {},
            }

        entry = parish_map[parish]
        entry["total_schools"] += 1

        grade = school.get("letter_grade_2025", "")
        if grade:
            entry["grade_counts"][grade] = entry["grade_counts"].get(grade, 0) + 1

        if school.get("sps_2025") is not None:
            entry["sps_2025_list"].append(school["sps_2025"])

        for year, score in school.get("sps_trend", {}).items():
            entry["sps_by_year"].setdefault(year, []).append(score)

    parishes = []
    for parish, data in sorted(parish_map.items()):
        if parish.lower() in ("nan", "unknown", "none", ""):
            continue
        sps_list = data["sps_2025_list"]
        avg_sps_2025 = round(sum(sps_list) / len(sps_list), 1) if sps_list else None

        avg_by_year = {}
        for year, scores in data["sps_by_year"].items():
            if scores:
                avg_by_year[int(year)] = round(sum(scores) / len(scores), 1)

        d_count = data["grade_counts"].get("D", 0)
        f_count = data["grade_counts"].get("F", 0)

        parishes.append({
            "parish": parish,
            "total_schools": data["total_schools"],
            "avg_sps_2025": avg_sps_2025,
            "letter_grade_distribution": dict(sorted(data["grade_counts"].items())),
            "low_performing_schools": d_count + f_count,
            "f_rated_schools": f_count,
            "avg_sps_by_year": avg_by_year,
        })

    return parishes


def build_sps_trends_json(parishes: list) -> list:
    trends = []
    for parish in parishes:
        points = [
            {"year": yr, "avg_sps": score}
            for yr, score in sorted(parish["avg_sps_by_year"].items())
        ]
        if len(points) >= 2:
            trends.append({"parish": parish["parish"], "trend": points})
    return trends


def main():
    os.makedirs(PROCESSED_DIR, exist_ok=True)
    print("Loading LDOE SPS files...\n")

    all_dfs = []
    for entry in SPS_FILES:
        path = os.path.join(RAW_DIR, entry["filename"])
        df = load_sps_file(path, entry["year"], entry["header_row"])
        if df is not None:
            all_dfs.append(df)

    if not all_dfs:
        print("\nNo data loaded — run download_data.py first.")
        return

    total_rows = sum(len(d) for d in all_dfs)
    print(f"\nBuilding schools.json from {total_rows} total records...")
    schools = build_schools_json(all_dfs)

    unique_parishes = len({s["parish"] for s in schools})
    print(f"Building parishes.json ({unique_parishes} unique parishes)...")
    parishes = build_parishes_json(schools)

    print("Building sps_trends.json...")
    trends = build_sps_trends_json(parishes)

    out_schools  = os.path.join(PROCESSED_DIR, "schools.json")
    out_parishes = os.path.join(PROCESSED_DIR, "parishes.json")
    out_trends   = os.path.join(PROCESSED_DIR, "sps_trends.json")

    with open(out_schools, "w") as f:
        json.dump({"count": len(schools), "schools": schools}, f, indent=2)
    with open(out_parishes, "w") as f:
        json.dump({"count": len(parishes), "parishes": parishes}, f, indent=2)
    with open(out_trends, "w") as f:
        json.dump({"count": len(trends), "trends": trends}, f, indent=2)

    print(f"\nFiles written:")
    print(f"  {out_schools}  ({len(schools)} schools)")
    print(f"  {out_parishes}  ({len(parishes)} parishes)")
    print(f"  {out_trends}  ({len(trends)} trend series)")

    # Summary
    print(f"\nBottom 15 parishes by avg SPS (2025):")
    ranked = sorted([p for p in parishes if p["avg_sps_2025"] is not None], key=lambda x: x["avg_sps_2025"])
    for p in ranked[:15]:
        grades = " | ".join(f"{k}:{v}" for k, v in p["letter_grade_distribution"].items())
        print(f"  {p['parish']:<30} avg={p['avg_sps_2025']:<6}  F-rated={p['f_rated_schools']}  [{grades}]")


if __name__ == "__main__":
    main()
