"""
Census Data Fetcher
Pulls parish-level demographic and industry employment data.

Two data sources (script tries Census API first, falls back to County Health Rankings):

  PRIMARY:  US Census Bureau ACS 5-Year 2023 API (requires a free key)
            Register at: https://api.census.gov/data/key_signup.html
            Add to backend/.env:  CENSUS_API_KEY=your_key

  FALLBACK: County Health Rankings 2024 (direct Excel download, no key needed)
            Source: countyhealthrankings.org — covers poverty, unemployment, income

Outputs:
  data/processed/census_demographics.json  — population, poverty, unemployment, income
  data/processed/census_industry.json      — employment by industry sector per parish
"""

import json
import os
import io
import time
import requests
import pandas as pd
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

PROCESSED_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "processed")
CENSUS_BASE = "https://api.census.gov/data/2023/acs/acs5"
STATE_FIPS = "22"  # Louisiana
CENSUS_API_KEY = os.getenv("CENSUS_API_KEY", "")

# County Health Rankings — direct Excel download (no auth required)
CHR_URL = (
    "https://www.countyhealthrankings.org/sites/default/files/media/document/"
    "2024_county_health_rankings_louisiana_data_-_v1.xlsx"
)

# All 64 Louisiana parishes with FIPS codes and canonical names
LOUISIANA_PARISHES = {
    "001": "Acadia",
    "003": "Allen",
    "005": "Ascension",
    "007": "Assumption",
    "009": "Avoyelles",
    "011": "Beauregard",
    "013": "Bienville",
    "015": "Bossier",
    "017": "Caddo",
    "019": "Calcasieu",
    "021": "Caldwell",
    "023": "Cameron",
    "025": "Catahoula",
    "027": "Claiborne",
    "029": "Concordia",
    "031": "Desoto",
    "033": "East Baton Rouge",
    "035": "East Carroll",
    "037": "East Feliciana",
    "039": "Evangeline",
    "041": "Franklin",
    "043": "Grant",
    "045": "Iberia",
    "047": "Iberville",
    "049": "Jackson",
    "051": "Jefferson",
    "053": "Jefferson Davis",
    "055": "Lafayette",
    "057": "Lafourche",
    "059": "Lasalle",
    "061": "Lincoln",
    "063": "Livingston",
    "065": "Madison",
    "067": "Morehouse",
    "069": "Natchitoches",
    "071": "Orleans",
    "073": "Ouachita",
    "075": "Plaquemines",
    "077": "Pointe Coupee",
    "079": "Rapides",
    "081": "Red River",
    "083": "Richland",
    "085": "Sabine",
    "087": "St. Bernard",
    "089": "St. Charles",
    "091": "St. Helena",
    "093": "St. James",
    "095": "St. John The Baptist",
    "097": "St. Landry",
    "099": "St. Martin",
    "101": "St. Mary",
    "103": "St. Tammany",
    "105": "Tangipahoa",
    "107": "Tensas",
    "109": "Terrebonne",
    "111": "Union",
    "113": "Vermilion",
    "115": "Vernon",
    "117": "Washington",
    "119": "Webster",
    "121": "West Baton Rouge",
    "123": "West Carroll",
    "125": "West Feliciana",
    "127": "Winn",
}

# ACS variables for demographics
DEMOGRAPHIC_VARS = {
    "B01003_001E": "total_population",
    "B09001_001E": "population_under_18",
    "B17001_001E": "poverty_universe",
    "B17001_002E": "population_below_poverty",
    "B23025_002E": "civilian_labor_force",
    "B23025_003E": "employed",
    "B23025_005E": "unemployed",
    "B19013_001E": "median_household_income",
}

# ACS C24030 — Sex by Industry (civilian employed, 16+)
# Male + Female totals for each sector (we use both sexes combined via _001E total)
INDUSTRY_VARS = {
    "C24030_001E": "total_employed",
    "C24030_003E": "agriculture_forestry_fishing",
    "C24030_006E": "construction",
    "C24030_007E": "manufacturing",
    "C24030_009E": "wholesale_trade",
    "C24030_010E": "retail_trade",
    "C24030_012E": "transportation_warehousing_utilities",
    "C24030_014E": "information",
    "C24030_015E": "finance_insurance_real_estate",
    "C24030_019E": "professional_scientific_management",
    "C24030_021E": "educational_health_social",
    "C24030_025E": "arts_entertainment_recreation",
    "C24030_026E": "accommodation_food_services",
    "C24030_028E": "other_services",
    "C24030_029E": "public_administration",
}

# Industry sectors that align with Louisiana's major growth areas
GROWTH_SECTORS = {
    "construction",
    "manufacturing",
    "professional_scientific_management",
    "educational_health_social",
    "transportation_warehousing_utilities",
    "information",
}


def census_get(variables: list, description: str) -> list | None:
    url = CENSUS_BASE
    params = {
        "get": ",".join(variables),
        "for": "county:*",
        "in": f"state:{STATE_FIPS}",
        "key": CENSUS_API_KEY,
    }
    try:
        resp = requests.get(url, params=params, timeout=30)
        if resp.status_code == 302 or (resp.status_code == 200 and "missing_key" in resp.text):
            print(
                f"\n  [KEY REQUIRED] Census API now requires a free key.\n"
                f"  1. Go to: https://api.census.gov/data/key_signup.html\n"
                f"  2. Enter your name + email — key arrives in ~1 min\n"
                f"  3. Copy the key into backend/.env as: CENSUS_API_KEY=your_key\n"
                f"  4. Re-run this script\n"
            )
            return None
        resp.raise_for_status()
        data = resp.json()
        print(f"  [OK]  {description} — {len(data) - 1} parishes")
        return data
    except Exception as e:
        print(f"  [FAIL] {description} — {e}")
        return None


def parse_int(val) -> int | None:
    try:
        v = int(val)
        return v if v >= 0 else None
    except (TypeError, ValueError):
        return None


def build_demographics(raw: list) -> dict:
    headers = raw[0]
    result = {}
    for row in raw[1:]:
        county_fips = row[headers.index("county")]
        parish_name = LOUISIANA_PARISHES.get(county_fips)
        if not parish_name:
            continue

        rec = {}
        for census_var, field_name in DEMOGRAPHIC_VARS.items():
            idx = headers.index(census_var)
            rec[field_name] = parse_int(row[idx])

        # Derived fields
        total_pop = rec.get("total_population") or 0
        under_18 = rec.get("population_under_18") or 0
        poverty_uni = rec.get("poverty_universe") or 1
        below_pov = rec.get("population_below_poverty") or 0
        labor_force = rec.get("civilian_labor_force") or 1
        unemployed = rec.get("unemployed") or 0

        rec["youth_pct"] = round(under_18 / total_pop * 100, 1) if total_pop else None
        rec["poverty_rate"] = round(below_pov / poverty_uni * 100, 1) if poverty_uni else None
        rec["unemployment_rate"] = round(unemployed / labor_force * 100, 1) if labor_force else None
        rec["county_fips"] = county_fips
        rec["state_fips"] = STATE_FIPS
        rec["full_fips"] = f"{STATE_FIPS}{county_fips}"

        result[parish_name] = rec
    return result


def build_industry(raw: list) -> dict:
    headers = raw[0]
    result = {}
    for row in raw[1:]:
        county_fips = row[headers.index("county")]
        parish_name = LOUISIANA_PARISHES.get(county_fips)
        if not parish_name:
            continue

        total_idx = headers.index("C24030_001E")
        total = parse_int(row[total_idx]) or 1

        sectors = {}
        for census_var, sector_name in INDUSTRY_VARS.items():
            if sector_name == "total_employed":
                continue
            idx = headers.index(census_var)
            count = parse_int(row[idx]) or 0
            sectors[sector_name] = {
                "employment": count,
                "pct_of_total": round(count / total * 100, 1) if total else 0,
            }

        # Identify top 3 sectors by employment
        sorted_sectors = sorted(sectors.items(), key=lambda x: x[1]["employment"], reverse=True)
        top_sectors = [{"sector": k, **v} for k, v in sorted_sectors[:3]]

        # Growth sector concentration score (0-100)
        growth_employment = sum(
            sectors[s]["employment"] for s in GROWTH_SECTORS if s in sectors
        )
        growth_concentration = round(growth_employment / total * 100, 1) if total else 0

        result[parish_name] = {
            "total_employed": total,
            "sectors": sectors,
            "top_3_sectors": top_sectors,
            "growth_sector_employment": growth_employment,
            "growth_sector_concentration_pct": growth_concentration,
        }
    return result


def fetch_chr_fallback() -> dict:
    """
    Downloads County Health Rankings 2024 Louisiana Excel and extracts the
    fields CHR actually reports — labelled honestly so downstream scoring
    knows what each number is.

    Confirmed columns (inspected 2024 Louisiana file):
      Sheet "Select Measure Data":
        - "Population"          → labour-force-age population (NOT total population)
        - "% Unemployed"        → parish unemployment rate (BLS LAUS-based)
        - "% Children in Poverty" → SAIPE-derived child poverty rate (NOT overall)
      Sheet "Additional Measure Data":
        - "Population" (col 322) → total parish population
        - "Median Household Income"

    CHR does NOT publish an overall (all-ages) poverty rate, so we expose
    `child_poverty_rate` and leave `overall_poverty_rate` null when using the
    CHR fallback. Downstream scoring uses child poverty as the poverty signal
    because it's the closest available indicator of family economic hardship
    affecting students.
    """
    print("  Downloading County Health Rankings 2024 (Louisiana)...")
    try:
        resp = requests.get(CHR_URL, timeout=60)
        resp.raise_for_status()
    except Exception as e:
        print(f"  [FAIL] County Health Rankings download — {e}")
        return {}

    raw = resp.content

    def safe_float(val) -> float | None:
        try:
            v = float(str(val).replace(",", "").replace("%", "").strip())
            return v if v >= 0 else None
        except (ValueError, TypeError):
            return None

    def load_sheet(sheet: str) -> pd.DataFrame:
        return pd.read_excel(io.BytesIO(raw), sheet_name=sheet, header=1, dtype=str)

    try:
        df_select = load_sheet("Select Measure Data")
        df_additional = load_sheet("Additional Measure Data")
    except Exception as e:
        print(f"  [FAIL] Reading CHR sheets — {e}")
        return {}

    # --- Select Measure Data: labour-force population, unemployment, child poverty ---
    result = {}
    for _, row in df_select.iterrows():
        parish_raw = str(row.get("Parish", "")).strip()
        fips = str(row.get("FIPS", "")).strip()
        if not parish_raw or parish_raw.lower() in ("nan", "louisiana", "state"):
            continue

        labour_force_pop = safe_float(row.get("Population"))
        unemp_raw = safe_float(row.get("% Unemployed"))
        unemployment_rate = round(unemp_raw, 2) if unemp_raw is not None else None
        child_pov_raw = safe_float(row.get("% Children in Poverty"))
        child_poverty_rate = round(child_pov_raw, 1) if child_pov_raw is not None else None

        county_fips = fips[-3:] if len(fips) >= 3 else fips

        result[parish_raw] = {
            "parish": parish_raw,
            # Total population is filled in from the Additional Measure Data
            # sheet below — the Select sheet "Population" is labour-force size.
            "total_population": None,
            "labour_force_population": int(labour_force_pop) if labour_force_pop else None,
            "population_under_18": None,
            "youth_pct": None,
            # Honest naming: CHR only publishes child poverty, not overall.
            "child_poverty_rate": child_poverty_rate,
            "overall_poverty_rate": None,
            # Downstream code (build_master_school_dataset.py) reads
            # `poverty_rate` — we expose child_poverty_rate under that key so
            # equity/need scoring still works, but the explicit
            # `poverty_rate_source` field documents what it actually is.
            "poverty_rate": child_poverty_rate,
            "poverty_rate_source": "CHR 2024 — % Children in Poverty (SAIPE)",
            "unemployment_rate": unemployment_rate,
            "unemployment_rate_source": "CHR 2024 — % Unemployed (BLS LAUS)",
            "median_household_income": None,
            "civilian_labor_force": None,
            "employed": None,
            "unemployed": None,
            "county_fips": county_fips,
            "state_fips": STATE_FIPS,
            "full_fips": fips if fips else None,
            "data_source": "County Health Rankings 2024 (fallback — no Census API key)",
        }

    # --- Additional Measure Data: total population + median household income ---
    # The "Population" column in this sheet is the actual total parish population.
    for _, row in df_additional.iterrows():
        parish_raw = str(row.get("Parish", "")).strip()
        if parish_raw not in result:
            continue
        income = safe_float(row.get("Median Household Income"))
        if income:
            result[parish_raw]["median_household_income"] = int(income)
        total_pop = safe_float(row.get("Population"))
        if total_pop:
            result[parish_raw]["total_population"] = int(total_pop)

    print(f"  [OK] {len(result)} parishes from County Health Rankings fallback")
    return result


def main():
    os.makedirs(PROCESSED_DIR, exist_ok=True)
    use_census_api = CENSUS_API_KEY and CENSUS_API_KEY != "your_key_here"

    if use_census_api:
        print("Fetching Census ACS 5-Year 2023 data for Louisiana parishes...\n")

    demographics = {}
    industry = {}

    if use_census_api:
        # Demographics via Census ACS API
        demo_vars = list(DEMOGRAPHIC_VARS.keys())
        demo_raw = census_get(demo_vars, "Demographics (population, poverty, unemployment, income)")
        time.sleep(1)

        industry_vars = list(INDUSTRY_VARS.keys())
        industry_raw = census_get(industry_vars, "Industry employment by sector")

        if demo_raw:
            demographics = build_demographics(demo_raw)
        if industry_raw:
            industry = build_industry(industry_raw)

        if not demographics:
            print("\nCensus API demographics failed — falling back to County Health Rankings...")
            demographics = fetch_chr_fallback()
    else:
        print("No Census API key configured — using County Health Rankings 2024 fallback.\n")
        print("  (For full Census data including industry employment and population,")
        print("   register free at https://api.census.gov/data/key_signup.html)")
        print("   add CENSUS_API_KEY=your_key to backend/.env and re-run)\n")
        demographics = fetch_chr_fallback()

    # Write demographics
    demo_out = os.path.join(PROCESSED_DIR, "census_demographics.json")
    with open(demo_out, "w") as f:
        json.dump({"count": len(demographics), "parishes": demographics}, f, indent=2)

    # Write industry (may be empty if no Census key — that's OK, unified builder handles it)
    industry_out = os.path.join(PROCESSED_DIR, "census_industry.json")
    with open(industry_out, "w") as f:
        json.dump({"count": len(industry), "parishes": industry}, f, indent=2)

    print(f"\nOutput:")
    print(f"  {demo_out}  ({len(demographics)} parishes)")
    print(f"  {industry_out}  ({len(industry)} parishes)")

    if demographics:
        print("\nSample (5 parishes):")
        for parish, d in list(demographics.items())[:5]:
            pop = f"{d['total_population']:,}" if d.get("total_population") else "N/A"
            pov = f"{d['poverty_rate']}%" if d.get("poverty_rate") else "N/A"
            unemp = f"{d['unemployment_rate']}%" if d.get("unemployment_rate") else "N/A"
            inc = f"${d['median_household_income']:,.0f}" if d.get("median_household_income") else "N/A"
            print(f"  {parish:<25} pop={pop:<10} poverty={pov:<8} unemp={unemp:<7} income={inc}")


if __name__ == "__main__":
    main()
