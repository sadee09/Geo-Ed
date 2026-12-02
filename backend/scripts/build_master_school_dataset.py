"""
Master School Dataset Builder
==============================
Produces ONE CSV where every row is one Louisiana school and every column
is something useful for computing Need / Opportunity / Equity / Intersection scores.

Merge chain (all keys explained inline):
  schools.json              (base table, keyed on site_code + parish)
  + census_demographics      joined on parish name
  + led_investments          joined on parish name
  + rsd_eligible_schools     matched on school_name + parish (adds FRL%, SPED%, enrollment)
  + intervention_schools     joined on site_code (LDOE 2025 SINI list)
  + BLS opportunity          joined on parish → MSA region_key

Outputs:
  data/processed/master_schools.csv   — one row per school, flat
  data/processed/master_schools.json  — same data as JSON array

Scoring columns added (all 0–100):
  need_score          = base(SPS, poverty, trend) + SINI boost (CIR=+15, UIR=+8, UIN=+4, on_track=-5)
  opportunity_score   = 0.60 * investment_jobs + 0.40 * BLS_growth
  equity_score        = 0.50 * frl + 0.30 * poverty + 0.20 * sped + SINI equity subgroup boost
  intersection_score  = need_score * opportunity_score / 100  (strict: both must be high)
  bucket              = BUILD_TRANSFORM | IMPROVE_EXISTING | EXPAND_ADAPT | MAINTAIN
  intervention_urgency = CRITICAL | URGENT | WATCH | None
    — CRITICAL: CIR (all students) + parish has LED investment coming
    — URGENT:   CIR without investment, OR UIR + investment
    — WATCH:    UIN only, or subgroup-level flags
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

BACKEND = Path(__file__).resolve().parent.parent
PROCESSED = BACKEND / "data" / "processed"
RAW_BLS = BACKEND / "data" / "raw" / "bureau_of_labour"

# ── Parish → BLS MSA mapping ─────────────────────────────────────────────────
# Used to pull MSA-level unemployment rate / employment growth per school's parish.
PARISH_TO_MSA: dict[str, str] = {
    # Baton Rouge MSA
    "East Baton Rouge": "batonrouge_msa",
    "West Baton Rouge": "batonrouge_msa",
    "Livingston": "batonrouge_msa",
    "Ascension": "batonrouge_msa",
    "Iberville": "batonrouge_msa",
    "East Feliciana": "batonrouge_msa",
    "West Feliciana": "batonrouge_msa",
    "Pointe Coupee": "batonrouge_msa",
    # New Orleans MSA
    "Orleans": "neworleans_msa",
    "Jefferson": "neworleans_msa",
    "St. Tammany": "neworleans_msa",
    "St. Bernard": "neworleans_msa",
    "Plaquemines": "neworleans_msa",
    "St. John The Baptist": "neworleans_msa",
    "St. John the Baptist": "neworleans_msa",
    "St. Charles": "neworleans_msa",
    # Lake Charles MSA
    "Calcasieu": "lakecharles_msa",
    "Cameron": "lakecharles_msa",
    # Lafayette MSA
    "Lafayette": "lafayette_msa",
    "St. Martin": "lafayette_msa",
    "Iberia": "lafayette_msa",
    "St. Mary": "lafayette_msa",
    "Vermilion": "lafayette_msa",
    # Monroe MSA
    "Ouachita": "monroe_msa",
    "Richland": "monroe_msa",
    "Union": "monroe_msa",
    "Caldwell": "monroe_msa",
    "Morehouse": "monroe_msa",
    "Lincoln": "monroe_msa",
    # Shreveport MSA
    "Caddo": "shreveport_msa",
    "Bossier": "shreveport_msa",
    "Desoto": "shreveport_msa",
    "Webster": "shreveport_msa",
    "Red River": "shreveport_msa",
    # Alexandria MSA
    "Rapides": "alexandria_msa",
    "Grant": "alexandria_msa",
    "Winn": "alexandria_msa",
    # Houma MSA
    "Terrebonne": "houma_msa",
    "Lafourche": "houma_msa",
}

# ── Parish → LWC workforce region ────────────────────────────────────────────
PARISH_TO_LWC_REGION: dict[str, str] = {
    "Orleans": "Region 1 - New Orleans",
    "Jefferson": "Region 1 - New Orleans",
    "St. Tammany": "Region 1 - New Orleans",
    "St. Bernard": "Region 1 - New Orleans",
    "Plaquemines": "Region 1 - New Orleans",
    "St. Charles": "Region 1 - New Orleans",
    "St. John The Baptist": "Region 1 - New Orleans",
    "St. John the Baptist": "Region 1 - New Orleans",
    "St. James": "Region 2 - Capital Region",
    "East Baton Rouge": "Region 2 - Capital Region",
    "West Baton Rouge": "Region 2 - Capital Region",
    "Livingston": "Region 2 - Capital Region",
    "Ascension": "Region 2 - Capital Region",
    "Iberville": "Region 2 - Capital Region",
    "Pointe Coupee": "Region 2 - Capital Region",
    "East Feliciana": "Region 2 - Capital Region",
    "West Feliciana": "Region 2 - Capital Region",
    "Assumption": "Region 3 - South Central",
    "Terrebonne": "Region 3 - South Central",
    "Lafourche": "Region 3 - South Central",
    "St. Mary": "Region 3 - South Central",
    "St. Martin": "Region 4 - Acadiana",
    "Lafayette": "Region 4 - Acadiana",
    "Acadia": "Region 4 - Acadiana",
    "Evangeline": "Region 4 - Acadiana",
    "Vermilion": "Region 4 - Acadiana",
    "Iberia": "Region 4 - Acadiana",
    "Calcasieu": "Region 5 - Southwest",
    "Cameron": "Region 5 - Southwest",
    "Allen": "Region 5 - Southwest",
    "Beauregard": "Region 5 - Southwest",
    "Jefferson Davis": "Region 5 - Southwest",
    "Rapides": "Region 6 - Central",
    "Grant": "Region 6 - Central",
    "Avoyelles": "Region 6 - Central",
    "Catahoula": "Region 6 - Central",
    "Concordia": "Region 6 - Central",
    "Winn": "Region 6 - Central",
    "LaSalle": "Region 6 - Central",
    "Vernon": "Region 7 - Northwest",
    "Sabine": "Region 7 - Northwest",
    "Natchitoches": "Region 7 - Northwest",
    "Red River": "Region 7 - Northwest",
    "De Soto": "Region 7 - Northwest",
    "Desoto": "Region 7 - Northwest",
    "Caddo": "Region 7 - Northwest",
    "Bossier": "Region 7 - Northwest",
    "Webster": "Region 7 - Northwest",
    "Claiborne": "Region 7 - Northwest",
    "Bienville": "Region 7 - Northwest",
    "Ouachita": "Region 8 - Northeast",
    "Richland": "Region 8 - Northeast",
    "Morehouse": "Region 8 - Northeast",
    "Union": "Region 8 - Northeast",
    "Caldwell": "Region 8 - Northeast",
    "Lincoln": "Region 8 - Northeast",
    "Jackson": "Region 8 - Northeast",
    "Franklin": "Region 8 - Northeast",
    "Tensas": "Region 8 - Northeast",
    "Madison": "Region 8 - Northeast",
    "West Carroll": "Region 9 - Northcentral",
    "East Carroll": "Region 9 - Northcentral",
    "Morehoure": "Region 9 - Northcentral",
    "St. Helena": "Region 9 - Northcentral",
    "Tangipahoa": "Region 9 - Northcentral",
    "Washington": "Region 9 - Northcentral",
    "St. Landry": "Region 9 - Northcentral",
}

# ── Normalisation helpers ─────────────────────────────────────────────────────

def clamp(val: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, val))


def normalize(val: float | None, lo: float, hi: float) -> float:
    """Scale val from [lo, hi] → [0, 100]. Returns 50 if val is None."""
    if val is None:
        return 50.0
    if hi == lo:
        return 50.0
    return clamp((val - lo) / (hi - lo) * 100.0)


# ── Score calculators ─────────────────────────────────────────────────────────

def compute_need_score(
    sps: float | None,
    poverty_rate: float | None,
    sps_trend_slope: float | None,
    sini_severity: int = 0,
    sini_on_track: bool = False,
) -> float:
    """
    Need Score (0–100, higher = more need).
      50% SPS component  — lower SPS → higher need (inverted, scaled 45–120 range)
      30% Poverty        — higher poverty → higher need (scaled 0–55%)
      20% Trend          — declining trend → higher need
      + SINI boost       — official state intervention status amplifies the score
          CIR (3+ years D/F): +15   UIR: +8   UIN: +4   On Track to Exit: -5
    """
    sps_need = normalize(120 - (sps or 80), 0, 75)
    pov_need = normalize(poverty_rate or 25, 0, 55)
    trend_need = normalize(-(sps_trend_slope or 0), -10, 10)

    base = 0.50 * sps_need + 0.30 * pov_need + 0.20 * trend_need

    sini_boost = {3: 15, 2: 8, 1: 4}.get(sini_severity, 0)
    if sini_on_track:
        sini_boost -= 5

    return clamp(base + sini_boost)


def compute_opportunity_score(
    parish_investment_jobs: int,
    bls_unemployment_yoy_pct: float | None,
) -> float:
    """
    Opportunity Score (0–100, higher = more new jobs coming).
      60% Investment jobs — LED-announced jobs in the parish (0 → 0, 15000+ → 100)
      40% BLS growth     — unemployment YoY % change (rising unemp → lower opportunity;
                           strong employment growth signals = higher opportunity)
    """
    # Investment: 0 jobs → 0, 15 000+ jobs → 100
    inv_score = normalize(parish_investment_jobs, 0, 15_000)

    # BLS: unemployment rising YoY is BAD for opportunity (inverted)
    # Use negative of YoY change: falling unemp (good) → positive value → higher score
    bls_score = normalize(-(bls_unemployment_yoy_pct or 0), -20, 10)

    return clamp(0.60 * inv_score + 0.40 * bls_score)


def compute_equity_score(
    frl_pct: float | None,
    poverty_rate: float | None,
    sped_pct: float | None,
    sini_equity_subgroup_count: int = 0,
) -> float:
    """
    Equity Score (0–100, higher = local kids more underserved).
      50% FRL%   — free/reduced lunch as proxy for student poverty (0–100%)
      30% Parish poverty rate
      20% SPED%  — students with disabilities, often under-resourced
      + SINI equity subgroup boost: each flagged equity group adds 3 pts (max +15)
        (confirms systemic failure across specific populations, not just aggregate)
    """
    frl_score = normalize(frl_pct or 50, 0, 100)
    pov_score = normalize(poverty_rate or 25, 0, 55)
    sped_score = normalize(sped_pct or 10, 0, 25)

    base = 0.50 * frl_score + 0.30 * pov_score + 0.20 * sped_score
    subgroup_boost = min(sini_equity_subgroup_count * 3, 15)

    return clamp(base + subgroup_boost)


def compute_intersection_score(need: float, opportunity: float) -> float:
    """Option A (strict): Need × Opportunity / 100. Both must be high."""
    return clamp(need * opportunity / 100.0)


def compute_intervention_urgency(
    sini_all_students_short: str | None,
    sini_worst_severity: int,
    led_total_projected_jobs: int,
) -> str | None:
    """
    Classify each school's intervention urgency given its SINI status and nearby investment.

    CRITICAL — CIR (state-declared failing 3+ years) + major investment landing in parish.
               These schools are failing RIGHT NOW in the path of transformative job growth.
               Local kids will be bypassed unless action happens immediately.

    URGENT   — CIR without nearby investment (still needs fixing), OR UIR with investment.

    WATCH    — UIN or subgroup-only flags. School has pockets of failure; monitor closely.

    None     — Not on the 2025 SINI list.
    """
    has_investment = led_total_projected_jobs > 0
    is_cir = sini_all_students_short == "CIR"
    is_uir = sini_all_students_short == "UIR" or (sini_worst_severity >= 2 and not is_cir)
    is_uin = sini_worst_severity >= 1

    if is_cir and has_investment:
        return "CRITICAL"
    if is_cir or (is_uir and has_investment):
        return "URGENT"
    if is_uin:
        return "WATCH"
    return None


def assign_bucket(need: float, opportunity: float) -> tuple[str, str]:
    """Four-quadrant classification."""
    NEED_THRESHOLD = 40.0
    OPP_THRESHOLD = 35.0
    high_need = need >= NEED_THRESHOLD
    high_opp = opportunity >= OPP_THRESHOLD
    if high_need and high_opp:
        return "BUILD_TRANSFORM", "BUILD or TRANSFORM — New school or major redesign. Highest urgency."
    if high_need and not high_opp:
        return "IMPROVE_EXISTING", "IMPROVE EXISTING — Schools urgently need help, no big new jobs yet."
    if not high_need and high_opp:
        return "EXPAND_ADAPT", "EXPAND or ADAPT — Good schools exist, add programs for incoming jobs."
    return "MAINTAIN", "MAINTAIN — Currently healthy. Monitor annually."


def sps_trend_slope(sps_trend: dict) -> float | None:
    """Simple first-to-last slope per year from the SPS trend dict."""
    if not sps_trend or len(sps_trend) < 2:
        return None
    years = sorted(sps_trend.keys())
    first, last = sps_trend[years[0]], sps_trend[years[-1]]
    n_years = int(years[-1]) - int(years[0])
    if n_years == 0 or first is None or last is None:
        return None
    return (float(last) - float(first)) / n_years


# ── Loaders ──────────────────────────────────────────────────────────────────

def load_schools() -> pd.DataFrame:
    with open(PROCESSED / "schools.json") as f:
        d = json.load(f)
    rows = []
    for s in d["schools"]:
        rows.append(
            {
                "school_name": s["school_name"],
                "school_system": s.get("school_system", ""),
                "parish": s.get("parish", ""),
                "site_code": s.get("site_code", ""),
                "letter_grade_2025": s.get("letter_grade_2025"),
                "sps_2025": s.get("sps_2025"),
                "sps_trend_slope": sps_trend_slope(s.get("sps_trend") or {}),
                "sps_2022": (s.get("sps_trend") or {}).get("2022"),
                "sps_2023": (s.get("sps_trend") or {}).get("2023"),
                "sps_2024": (s.get("sps_trend") or {}).get("2024"),
            }
        )
    return pd.DataFrame(rows)


def load_census() -> pd.DataFrame:
    with open(PROCESSED / "census_demographics.json") as f:
        d = json.load(f)
    rows = []
    for parish_data in d["parishes"].values():
        rows.append(
            {
                "parish": parish_data["parish"],
                "census_population": parish_data.get("total_population"),
                "census_poverty_rate": parish_data.get("poverty_rate"),
                "census_unemployment_rate": parish_data.get("unemployment_rate"),
                "census_median_income": parish_data.get("median_household_income"),
                "census_fips": parish_data.get("full_fips"),
                "census_source": parish_data.get("data_source"),
            }
        )
    return pd.DataFrame(rows)


def load_led() -> pd.DataFrame:
    with open(PROCESSED / "led_investments.json") as f:
        d = json.load(f)
    rows = []
    for parish, data in d["parishes"].items():
        top_projects = sorted(
            data.get("investments", []),
            key=lambda x: x.get("total_projected_jobs") or 0,
            reverse=True,
        )
        top2 = top_projects[:2]
        rows.append(
            {
                "parish": parish,
                "led_total_investment_usd": data.get("total_investment_usd", 0),
                "led_total_projected_jobs": data.get("total_projected_jobs", 0),
                "led_investment_count": data.get("investment_count", 0),
                "led_sectors": ", ".join(data.get("sectors", [])),
                "led_top_company": top2[0]["company"] if top2 else None,
                "led_top_company_jobs": top2[0].get("total_projected_jobs") if top2 else 0,
                "led_top_company_url": top2[0].get("source_url") if top2 else None,
                "led_2nd_company": top2[1]["company"] if len(top2) > 1 else None,
                "led_2nd_company_jobs": top2[1].get("total_projected_jobs") if len(top2) > 1 else 0,
            }
        )
    return pd.DataFrame(rows)


def load_rsd() -> pd.DataFrame:
    """Return RSD-eligible school records for FRL%, SPED%, enrollment lookup."""
    with open(PROCESSED / "rsd_eligible_schools.json") as f:
        d = json.load(f)
    rows = []
    for s in d["schools"]:
        rows.append(
            {
                "school_name": s["school_name"],
                "parish": s.get("parish", ""),
                "rsd_status": s.get("status"),
                "frl_pct": s.get("frl_pct"),
                "sped_pct": s.get("sped_pct"),
                "rsd_enrollment": s.get("enrollment"),
                "rsd_letter_grade": s.get("letter_grade"),
                "rsd_eligible_year": s.get("rsd_eligible_year"),
            }
        )
    return pd.DataFrame(rows)


def load_intervention() -> pd.DataFrame:
    """Load parsed SINI data keyed by site_code."""
    path = PROCESSED / "intervention_schools.json"
    if not path.exists():
        return pd.DataFrame()
    with open(path) as f:
        d = json.load(f)
    rows = []
    for site_code, s in d.get("schools", {}).items():
        rows.append(
            {
                "site_code": str(site_code).zfill(6),
                "sini_all_students_label": s.get("sini_all_students_label"),
                "sini_all_students_short": s.get("sini_all_students_short"),
                "sini_worst_label": s.get("sini_worst_label"),
                "sini_worst_label_short": s.get("sini_worst_label_short"),
                "sini_worst_severity": s.get("sini_worst_severity", 0),
                "sini_subgroup_count": s.get("sini_subgroup_count", 0),
                "sini_equity_subgroup_count": s.get("sini_equity_subgroup_count", 0),
                "sini_equity_subgroups": ", ".join(s.get("sini_equity_subgroups", [])),
                "sini_on_track_exit": s.get("sini_on_track_exit", False),
            }
        )
    return pd.DataFrame(rows)


def load_bls_latest() -> pd.DataFrame:
    """Return BLS opportunity metrics keyed by region_key."""
    path = RAW_BLS / "opportunity_metrics_latest.csv"
    if not path.exists():
        return pd.DataFrame()
    df = pd.read_csv(path)
    return df


def load_bls_yoy() -> pd.DataFrame:
    path = RAW_BLS / "api" / "opportunity_metrics_derived_yoy.csv"
    if not path.exists():
        return pd.DataFrame()
    return pd.read_csv(path)


# ── Build BLS parish-level lookup ────────────────────────────────────────────

def build_bls_parish_lookup(bls_yoy: pd.DataFrame) -> dict[str, dict]:
    """Map region_key → {unemployment_rate, unemp_yoy_pct_change}."""
    lookup: dict[str, dict] = {}
    if bls_yoy.empty:
        return lookup
    unemp = bls_yoy[bls_yoy["metric"] == "unemployment_rate_sa"]
    for _, row in unemp.iterrows():
        lookup[row["region_key"]] = {
            "bls_unemp_rate": row.get("current_value"),
            "bls_unemp_yoy_pct": row.get("yoy_pct_change"),
        }
    return lookup


# ── Main ─────────────────────────────────────────────────────────────────────

def main() -> None:
    print("Loading source tables …")
    schools = load_schools()
    census = load_census()
    led = load_led()
    rsd = load_rsd()
    intervention = load_intervention()
    bls_yoy = load_bls_yoy()
    bls_lookup = build_bls_parish_lookup(bls_yoy)

    print(f"  schools: {len(schools)}  census parishes: {len(census)}  "
          f"LED parishes: {len(led)}  RSD schools: {len(rsd)}  "
          f"SINI schools: {len(intervention)}")

    # Normalise site_code to 6-digit zero-padded string for safe joins
    schools["site_code"] = schools["site_code"].astype(str).str.strip().str.zfill(6)

    # Step A: add LWC region + BLS region key per school
    schools["lwc_region"] = schools["parish"].map(PARISH_TO_LWC_REGION).fillna("Unknown")
    schools["bls_region_key"] = schools["parish"].map(PARISH_TO_MSA).fillna("louisiana_state")

    # Step B: join census demographics on parish
    master = schools.merge(census, on="parish", how="left")

    # Step C: join LED investments on parish
    master = master.merge(led, on="parish", how="left")
    for col in ["led_total_investment_usd", "led_total_projected_jobs", "led_investment_count"]:
        master[col] = master[col].fillna(0).astype(int)

    # Step D: join RSD school data on school_name + parish
    rsd_dedup = rsd.drop_duplicates(subset=["school_name", "parish"])
    master = master.merge(rsd_dedup, on=["school_name", "parish"], how="left")

    # Step E: join SINI intervention data on site_code
    if not intervention.empty:
        master = master.merge(intervention, on="site_code", how="left")
        master["sini_worst_severity"] = master["sini_worst_severity"].fillna(0).astype(int)
        master["sini_subgroup_count"] = master["sini_subgroup_count"].fillna(0).astype(int)
        master["sini_equity_subgroup_count"] = master["sini_equity_subgroup_count"].fillna(0).astype(int)
        master["sini_on_track_exit"] = master["sini_on_track_exit"].fillna(False).astype(bool)
    else:
        for col in ["sini_all_students_label", "sini_all_students_short", "sini_worst_label",
                    "sini_worst_label_short", "sini_equity_subgroups"]:
            master[col] = None
        for col in ["sini_worst_severity", "sini_subgroup_count", "sini_equity_subgroup_count"]:
            master[col] = 0
        master["sini_on_track_exit"] = False

    # Step F: attach BLS MSA-level unemployment data
    def get_bls_unemp(region_key: str) -> tuple[float | None, float | None]:
        d = bls_lookup.get(region_key) or bls_lookup.get("louisiana_state") or {}
        return d.get("bls_unemp_rate"), d.get("bls_unemp_yoy_pct")

    master[["bls_unemp_rate", "bls_unemp_yoy_pct"]] = master["bls_region_key"].apply(
        lambda k: pd.Series(get_bls_unemp(k))
    )

    # Step G: compute scores (SINI data now feeds into Need and Equity)
    print("Computing Need / Opportunity / Equity / Intersection scores …")

    master["need_score"] = master.apply(
        lambda r: round(
            compute_need_score(
                r.get("sps_2025"),
                r.get("census_poverty_rate"),
                r.get("sps_trend_slope"),
                int(r.get("sini_worst_severity") or 0),
                bool(r.get("sini_on_track_exit") or False),
            ),
            1,
        ),
        axis=1,
    )

    master["opportunity_score"] = master.apply(
        lambda r: round(
            compute_opportunity_score(
                int(r.get("led_total_projected_jobs") or 0),
                r.get("bls_unemp_yoy_pct"),
            ),
            1,
        ),
        axis=1,
    )

    master["equity_score"] = master.apply(
        lambda r: round(
            compute_equity_score(
                r.get("frl_pct"),
                r.get("census_poverty_rate"),
                r.get("sped_pct"),
                int(r.get("sini_equity_subgroup_count") or 0),
            ),
            1,
        ),
        axis=1,
    )

    master["intersection_score"] = master.apply(
        lambda r: round(compute_intersection_score(r["need_score"], r["opportunity_score"]), 1),
        axis=1,
    )

    master[["bucket", "bucket_label"]] = master.apply(
        lambda r: pd.Series(assign_bucket(r["need_score"], r["opportunity_score"])),
        axis=1,
    )

    master["intervention_urgency"] = master.apply(
        lambda r: compute_intervention_urgency(
            r.get("sini_all_students_short"),
            int(r.get("sini_worst_severity") or 0),
            int(r.get("led_total_projected_jobs") or 0),
        ),
        axis=1,
    )

    # Step H: clean up and order columns
    FINAL_COLUMNS = [
        # Identity
        "site_code", "school_name", "school_system", "parish",
        "lwc_region", "bls_region_key",
        # School performance
        "letter_grade_2025", "sps_2025", "sps_2022", "sps_2023", "sps_2024", "sps_trend_slope",
        # SINI — 2025 official intervention status
        "sini_all_students_label", "sini_all_students_short",
        "sini_worst_label", "sini_worst_label_short", "sini_worst_severity",
        "sini_subgroup_count", "sini_equity_subgroup_count", "sini_equity_subgroups",
        "sini_on_track_exit",
        # RSD
        "rsd_status", "rsd_letter_grade", "rsd_eligible_year",
        "frl_pct", "sped_pct", "rsd_enrollment",
        # Demographics (Census / CHR)
        "census_fips", "census_population", "census_poverty_rate",
        "census_unemployment_rate", "census_median_income", "census_source",
        # LED investments
        "led_investment_count", "led_total_investment_usd", "led_total_projected_jobs",
        "led_sectors", "led_top_company", "led_top_company_jobs", "led_top_company_url",
        "led_2nd_company", "led_2nd_company_jobs",
        # BLS workforce
        "bls_unemp_rate", "bls_unemp_yoy_pct",
        # Scores
        "need_score", "opportunity_score", "equity_score",
        "intersection_score", "intervention_urgency", "bucket", "bucket_label",
    ]
    existing = [c for c in FINAL_COLUMNS if c in master.columns]
    master = master[existing].copy()

    # Sort: CRITICAL first, then by intersection score
    urgency_order = {"CRITICAL": 0, "URGENT": 1, "WATCH": 2, None: 3}
    master["_urgency_rank"] = master["intervention_urgency"].map(urgency_order).fillna(3)
    master = master.sort_values(
        ["_urgency_rank", "intersection_score"], ascending=[True, False]
    ).drop(columns=["_urgency_rank"]).reset_index(drop=True)

    csv_path = PROCESSED / "master_schools.csv"
    json_path = PROCESSED / "master_schools.json"
    master.to_csv(csv_path, index=False)
    master.to_json(json_path, orient="records", indent=2)

    print(f"\nOutput: {csv_path}")
    print(f"        {json_path}")
    print(f"Rows: {len(master)}  Columns: {len(master.columns)}\n")

    print("=== Bucket distribution ===")
    print(master["bucket"].value_counts().to_string())

    print("\n=== Intervention Urgency distribution ===")
    print(master["intervention_urgency"].value_counts(dropna=False).to_string())

    print("\n=== CRITICAL schools (CIR + investment parish) ===")
    critical = master[master["intervention_urgency"] == "CRITICAL"]
    print(critical[["school_name", "parish", "sini_all_students_short",
                     "sini_subgroup_count", "need_score", "opportunity_score",
                     "intersection_score", "led_top_company", "led_total_projected_jobs"]].to_string(index=False))

    print("\n=== Top 15 schools by Intersection Score ===")
    top = master[["school_name", "parish", "sini_all_students_short", "intervention_urgency",
                  "need_score", "opportunity_score", "intersection_score",
                  "led_top_company", "led_total_projected_jobs"]].head(15)
    print(top.to_string(index=False))

    print("\n=== Top parishes by Intersection Score ===")
    parish_avg = (
        master.groupby("parish")
        .agg(
            schools=("school_name", "count"),
            critical=("intervention_urgency", lambda x: (x == "CRITICAL").sum()),
            urgent=("intervention_urgency", lambda x: (x == "URGENT").sum()),
            avg_need=("need_score", "mean"),
            avg_opp=("opportunity_score", "mean"),
            avg_intersection=("intersection_score", "mean"),
            led_jobs=("led_total_projected_jobs", "first"),
        )
        .round(1)
        .sort_values("avg_intersection", ascending=False)
        .head(15)
    )
    print(parish_avg.to_string())


if __name__ == "__main__":
    main()
