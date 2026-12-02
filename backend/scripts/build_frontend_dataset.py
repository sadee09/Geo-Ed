"""
Frontend dataset builder
========================
Produces ONE consolidated JSON file that the Next.js / Leaflet map and the
top-15 page can both consume directly. No additional joins required at the
frontend.

Inputs:
  data/processed/master_schools.json   (per-school scores + intervention)
  data/processed/led_investments.json  (per-parish economic context)
  data/raw/2025-2026-school-directory.xlsx  (lat/lon + NCES IDs)

Output:
  data/processed/frontend_dataset.json

Shape:
  {
    "meta": { generated_at, sources, counts },
    "districts": [                      # one per school_system
      {
        district_key,                   # canonical join key (school_system)
        district_name,                  # display name
        parish,                         # parish or "Statewide" / "Unknown"
        tiger_match,                    # name we expect from TIGER unsd (or null)
        school_count,
        scores: { need, opportunity, equity, intersection },
        intervention: { critical, urgent, watch, on_track_exit_total },
        sini: { cir, uir, uin },
        led: { total_investment_usd, total_jobs, top_company, sectors[] },
        bls_unemp_rate, bls_unemp_yoy_pct,
        bucket, bucket_label,
        ai_summary,                     # null until AI step runs
        ai_recommendations              # null until AI step runs
      },
      ...
    ],
    "schools_by_district": {
      "<district_key>": [ { site_code, name, sps_2025, letter_grade,
                            scores, intervention_urgency, sini_label,
                            latitude, longitude, address, nces_id,
                            grade_config }, ... ]
    },
    "top_critical_schools": [           # the top-15 list for the home page
      { ... school record ... }
    ],
    "statewide_schools": [              # RSD / OJJ / virtual / Special SD
      { ... }
    ],
    "led_investments_full": [ ... ]     # for tooltips, sourcing, etc.
  }
"""

from __future__ import annotations

import json
import math
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

BACKEND = Path(__file__).resolve().parent.parent
PROCESSED = BACKEND / "data" / "processed"
RAW = BACKEND / "data" / "raw"

MASTER_PATH = PROCESSED / "master_schools.json"
LED_PATH = PROCESSED / "led_investments.json"
DIRECTORY_XLSX = RAW / "2025-2026-school-directory.xlsx"
OUT_PATH = PROCESSED / "frontend_dataset.json"

TOP_CRITICAL_N = 15

# ── TIGER unified school district name overrides ────────────────────────────
# Most parish school systems match TIGER's unsd name exactly
# ("Acadia Parish School Board"). These are the exceptions where LDOE's
# `SponsorName` differs from TIGER's NAME. Used by the frontend to look up
# the right polygon for each district_key.
TIGER_NAME_OVERRIDES: dict[str, str] = {
    "City of Baker School District": "Baker City School District",
    "City of Bogalusa School District": "Bogalusa City School District",
    "City of Monroe School District": "Monroe City School District",
    "Central Community School District": "Central Community School District",
    "Zachary Community School District": "Zachary Community School District",
    # Statewide / non-geographic — frontend should render in a side panel,
    # not on the polygon map.
    "Recovery School District - Louisiana": None,
    "Recovery School District - Baton Rouge": None,
    "Special School District": None,
    "Office of Juvenile Justice": None,
    "Juvenile Site": None,
    "Louisiana Virtual Charter Academy": None,
    "University View Academy, Inc. (Frm La Connections)": None,
    "Louisiana School for Math Science & the Arts": None,
}


def safe_float(v) -> float | None:
    try:
        if v is None or (isinstance(v, float) and math.isnan(v)):
            return None
        return float(v)
    except (TypeError, ValueError):
        return None


def safe_int(v) -> int | None:
    f = safe_float(v)
    return int(f) if f is not None else None


# ── Loaders ──────────────────────────────────────────────────────────────────

def load_master() -> list[dict]:
    with open(MASTER_PATH) as f:
        return json.load(f)


def load_led() -> dict:
    with open(LED_PATH) as f:
        return json.load(f)


def load_directory() -> dict[str, dict]:
    """Site code → {lat, lon, nces_id, address, grade_config, sponsor_name}"""
    sheets = ["All_Public_Schools", "Public Charter Schools"]
    out: dict[str, dict] = {}
    for sheet in sheets:
        df = pd.read_excel(DIRECTORY_XLSX, sheet_name=sheet, dtype=str)
        for _, row in df.iterrows():
            site = str(row.get("SiteCd") or "").strip().zfill(6)
            if not site or site == "000000":
                continue
            address_parts = [
                str(row.get("PhysicalStAddr") or "").strip(),
                str(row.get("PhysicalCityAddr") or "").strip(),
                str(row.get("PhysicalZipAddr") or "").strip()[:5],
            ]
            address = ", ".join(p for p in address_parts if p and p.lower() != "nan")
            out[site] = {
                "latitude": safe_float(row.get("Latitude")),
                "longitude": safe_float(row.get("Longitude")),
                "nces_id": str(row.get("NcesSchoolIdCd") or "").strip() or None,
                "address": address or None,
                "grade_config": str(row.get("GradeConfigDesc") or "").strip() or None,
                "sponsor_name": str(row.get("SponsorName") or "").strip() or None,
            }
    return out


# ── District rollup ──────────────────────────────────────────────────────────

def _enrollment_weight(s: dict) -> float:
    """Best available proxy for size — RSD enrollment if we have it, else 1."""
    e = safe_float(s.get("rsd_enrollment"))
    return e if e and e > 0 else 1.0


def rollup_districts(schools: list[dict], led: dict) -> list[dict]:
    """One row per school_system."""
    by_sys: dict[str, list[dict]] = defaultdict(list)
    for s in schools:
        sys = (s.get("school_system") or "").strip()
        if not sys:
            continue
        by_sys[sys].append(s)

    districts = []
    for sys_name, rows in by_sys.items():
        parishes = Counter(r.get("parish") or "Unknown" for r in rows)
        primary_parish, _ = parishes.most_common(1)[0]

        weights = [_enrollment_weight(r) for r in rows]
        total_w = sum(weights) or len(rows)

        def wavg(field: str) -> float | None:
            vals = [
                (safe_float(r.get(field)), w)
                for r, w in zip(rows, weights)
                if safe_float(r.get(field)) is not None
            ]
            if not vals:
                return None
            return round(
                sum(v * w for v, w in vals) / sum(w for _, w in vals), 1
            )

        urgency_counts = Counter(r.get("intervention_urgency") for r in rows)
        sini_counts = Counter(r.get("sini_worst_label_short") for r in rows)

        # Subgroup access-gap rollup — how many schools in this district have
        # each equity subgroup flagged in SINI? These numbers turn the abstract
        # "equity" score into a concrete "who is being failed" view.
        SUBGROUP_NAMES = [
            "Economically Disadvantaged",
            "Students with Disabilities",
            "English Learner",
            "Black or African American",
            "Hispanic/Latino",
            "Homeless",
        ]
        subgroup_flag_counts = {name: 0 for name in SUBGROUP_NAMES}
        for r in rows:
            raw = r.get("sini_equity_subgroups") or ""
            if not raw:
                continue
            flagged = {p.strip() for p in str(raw).split(",") if p.strip()}
            for name in SUBGROUP_NAMES:
                if name in flagged:
                    subgroup_flag_counts[name] += 1

        # Cluster rollup — dominant ML archetype + cluster distribution
        cluster_dist = Counter(
            r.get("cluster_label") for r in rows if r.get("cluster_label")
        )
        dominant_cluster = (
            cluster_dist.most_common(1)[0][0] if cluster_dist else None
        )

        # Avg improvement probability across SINI-labeled schools
        improvement_vals = [
            r.get("improvement_probability")
            for r in rows
            if r.get("improvement_probability") is not None
            and r.get("sini_worst_label_short")
        ]
        avg_improvement = (
            round(sum(improvement_vals) / len(improvement_vals), 1)
            if improvement_vals
            else None
        )

        barrier_vals = [
            r.get("barrier_index") for r in rows if r.get("barrier_index") is not None
        ]
        avg_barrier_index = (
            round(sum(barrier_vals) / len(barrier_vals), 1) if barrier_vals else None
        )

        # LED context — pull from the parish entry
        parish_led = led.get("parishes", {}).get(primary_parish, {})
        top_company = None
        top_company_jobs = 0
        for inv in sorted(
            parish_led.get("investments", []),
            key=lambda x: x.get("total_projected_jobs") or 0,
            reverse=True,
        ):
            top_company = inv.get("company")
            top_company_jobs = inv.get("total_projected_jobs") or 0
            break

        # BLS — schools in the same district share the same MSA region, so any row works
        bls_unemp_rate = next(
            (safe_float(r.get("bls_unemp_rate")) for r in rows if r.get("bls_unemp_rate") is not None),
            None,
        )
        bls_unemp_yoy = next(
            (safe_float(r.get("bls_unemp_yoy_pct")) for r in rows if r.get("bls_unemp_yoy_pct") is not None),
            None,
        )

        # Health tier — derived from urgency + scoring
        critical = urgency_counts.get("CRITICAL", 0)
        urgent = urgency_counts.get("URGENT", 0)
        intersection_avg = wavg("intersection_score") or 0
        if critical >= 1 and intersection_avg >= 20:
            health_tier = "CRITICAL"
        elif critical >= 1 or urgent >= 3:
            health_tier = "HIGH_NEED"
        elif urgent >= 1 or urgency_counts.get("WATCH", 0) >= 5:
            health_tier = "WATCH"
        else:
            health_tier = "HEALTHY"

        bucket_counts = Counter(r.get("bucket") for r in rows)
        dominant_bucket, _ = bucket_counts.most_common(1)[0]

        districts.append({
            "district_key": sys_name,
            "district_name": sys_name,
            "parish": primary_parish,
            "tiger_match": TIGER_NAME_OVERRIDES.get(sys_name, sys_name),
            "is_statewide": primary_parish in ("Statewide", "Unknown"),
            "school_count": len(rows),
            "scores": {
                "need": wavg("need_score"),
                "opportunity": wavg("opportunity_score"),
                "equity": wavg("equity_score"),
                "intersection": wavg("intersection_score"),
            },
            "intervention": {
                "critical": critical,
                "urgent": urgent,
                "watch": urgency_counts.get("WATCH", 0),
                "on_track_exit": sum(
                    1 for r in rows if r.get("sini_on_track_exit")
                ),
            },
            "sini": {
                "cir": sini_counts.get("CIR", 0),
                "uir": sini_counts.get("UIR", 0),
                "uin": sini_counts.get("UIN", 0),
            },
            "led": {
                "total_investment_usd": parish_led.get("total_investment_usd", 0),
                "total_jobs": parish_led.get("total_projected_jobs", 0),
                "top_company": top_company,
                "top_company_jobs": top_company_jobs,
                "sectors": parish_led.get("sectors", []),
            },
            "bls": {
                "unemp_rate": bls_unemp_rate,
                "unemp_yoy_pct": bls_unemp_yoy,
            },
            "health_tier": health_tier,
            "bucket": dominant_bucket,
            "barriers": {
                "avg_barrier_index": avg_barrier_index,
                "subgroup_flag_counts": subgroup_flag_counts,
                "schools_with_any_flag": sum(
                    1 for r in rows if r.get("sini_equity_subgroup_count")
                ),
                "schools_total": len(rows),
            },
            "ml": {
                "dominant_cluster": dominant_cluster,
                "cluster_distribution": dict(cluster_dist),
                "avg_improvement_probability": avg_improvement,
            },
            # Slots populated by the AI step (separate script).
            "ai_summary": None,
            "ai_recommendations": None,
        })

    districts.sort(
        key=lambda d: (
            d["scores"]["intersection"] or 0,
            d["intervention"]["critical"],
        ),
        reverse=True,
    )
    return districts


# ── Per-school slim records ──────────────────────────────────────────────────

def slim_school(s: dict, geo: dict | None) -> dict:
    return {
        "site_code": s.get("site_code"),
        "name": s.get("school_name"),
        "school_system": s.get("school_system"),
        "parish": s.get("parish"),
        "sps_2025": s.get("sps_2025"),
        "letter_grade_2025": s.get("letter_grade_2025"),
        "sps_trend": {
            y: s.get(f"sps_{y}") for y in (2022, 2023, 2024, 2025)
            if s.get(f"sps_{y}") is not None
        },
        "scores": {
            "need": s.get("need_score"),
            "opportunity": s.get("opportunity_score"),
            "equity": s.get("equity_score"),
            "intersection": s.get("intersection_score"),
        },
        "intervention_urgency": s.get("intervention_urgency"),
        "sini": {
            "label": s.get("sini_all_students_label"),
            "short": s.get("sini_all_students_short"),
            "worst_short": s.get("sini_worst_label_short"),
            "subgroup_count": s.get("sini_subgroup_count"),
            "equity_subgroups": s.get("sini_equity_subgroups"),
            "on_track_exit": s.get("sini_on_track_exit"),
        },
        "frl_pct": s.get("frl_pct"),
        "sped_pct": s.get("sped_pct"),
        "bucket": s.get("bucket"),
        "led_top_company": s.get("led_top_company"),
        "led_total_jobs": s.get("led_total_projected_jobs"),
        # ML-derived fields (from build_ml_features.py)
        "cluster_id": s.get("cluster_id"),
        "cluster_label": s.get("cluster_label"),
        "barrier_index": s.get("barrier_index"),
        "improvement_probability": s.get("improvement_probability"),
        # Geo (from LDOE 2025-26 School Directory)
        "latitude": (geo or {}).get("latitude"),
        "longitude": (geo or {}).get("longitude"),
        "nces_id": (geo or {}).get("nces_id"),
        "address": (geo or {}).get("address"),
        "grade_config": (geo or {}).get("grade_config"),
    }


def build_schools_by_district(schools: list[dict], geo_map: dict[str, dict]) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = defaultdict(list)
    for s in schools:
        sys = (s.get("school_system") or "").strip()
        if not sys:
            continue
        site = str(s.get("site_code") or "").zfill(6)
        out[sys].append(slim_school(s, geo_map.get(site)))
    # Sort each district's schools by intervention urgency then SPS
    urgency_rank = {"CRITICAL": 0, "URGENT": 1, "WATCH": 2, None: 3}
    for sys in out:
        out[sys].sort(
            key=lambda x: (
                urgency_rank.get(x.get("intervention_urgency"), 4),
                -(x.get("scores", {}).get("intersection") or 0),
            )
        )
    return dict(out)


# ── Main ─────────────────────────────────────────────────────────────────────

def main() -> None:
    print("Loading master schools …")
    schools = load_master()
    led = load_led()
    print(f"  {len(schools)} schools, {len(led.get('parishes', {}))} LED parishes")

    print("Loading LDOE 2025-26 School Directory for lat/lon + NCES IDs …")
    geo = load_directory()
    print(f"  {len(geo)} schools in directory")

    # Coverage check
    matched = sum(1 for s in schools if str(s.get("site_code", "")).zfill(6) in geo)
    has_latlon = sum(
        1 for s in schools
        if (geo.get(str(s.get("site_code", "")).zfill(6)) or {}).get("latitude") is not None
    )
    print(f"  Geo match: {matched}/{len(schools)} schools  ({has_latlon} have lat/lon)")

    print("Rolling up to districts …")
    districts = rollup_districts(schools, led)
    print(f"  {len(districts)} districts")

    print("Building per-district school lists …")
    schools_by_district = build_schools_by_district(schools, geo)

    print("Picking top critical schools …")
    critical = [s for s in schools if s.get("intervention_urgency") == "CRITICAL"]
    critical.sort(key=lambda s: -(s.get("intersection_score") or 0))
    top_critical = [slim_school(s, geo.get(str(s.get("site_code", "")).zfill(6))) for s in critical[:TOP_CRITICAL_N]]

    print("Splitting out statewide / non-geographic schools …")
    statewide_schools = [
        slim_school(s, geo.get(str(s.get("site_code", "")).zfill(6)))
        for s in schools
        if s.get("parish") in ("Statewide", "Unknown")
    ]

    # Health tier counts
    tier_counts = Counter(d["health_tier"] for d in districts)
    bucket_counts = Counter(d["bucket"] for d in districts)

    output = {
        "meta": {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "sources": {
                "ldoe_sps_2025": "https://doe.louisiana.gov/docs/default-source/data-management/2025-school-performance-scores.xlsx",
                "ldoe_sini_2025": "https://doe.louisiana.gov/docs/default-source/school-system-support/2025-schools-in-need-of-intervention-list.xlsx",
                "ldoe_directory_2025_26": "https://doe.louisiana.gov/docs/default-source/data-management/2025-2026-school-directory.xlsx",
                "led_press_releases": "https://www.opportunitylouisiana.gov/news",
                "bls_eag": "https://www.bls.gov/eag/eag.la.htm",
                "census_chr_fallback": "https://www.countyhealthrankings.org/health-data/louisiana",
            },
            "counts": {
                "districts": len(districts),
                "schools_total": len(schools),
                "schools_with_geo": has_latlon,
                "top_critical": len(top_critical),
                "statewide_schools": len(statewide_schools),
                "districts_by_tier": dict(tier_counts),
                "districts_by_bucket": dict(bucket_counts),
            },
            "scoring_notes": {
                "need": "0–100. 50% SPS, 30% poverty, 20% trend, + SINI severity boost.",
                "opportunity": "0–100. 60% LED jobs in parish, 40% BLS unemployment trend.",
                "equity": "0–100. 50% FRL%, 30% poverty, 20% SPED%, + SINI equity subgroup boost.",
                "intersection": "need × opportunity / 100. Strict — both must be high.",
                "health_tier": "Per-district. CRITICAL: ≥1 CIR + investment landing. HIGH_NEED: ≥1 CIR or ≥3 URGENT. WATCH: ≥1 URGENT or ≥5 WATCH. HEALTHY: otherwise.",
            },
        },
        "districts": districts,
        "schools_by_district": schools_by_district,
        "top_critical_schools": top_critical,
        "statewide_schools": statewide_schools,
        "led_investments_full": [
            {**inv, "parish": parish}
            for parish, p in led.get("parishes", {}).items()
            for inv in p.get("investments", [])
        ],
    }

    OUT_PATH.write_text(json.dumps(output, indent=2, default=str))
    size_mb = OUT_PATH.stat().st_size / 1024 / 1024
    print(f"\nOutput: {OUT_PATH}  ({size_mb:.2f} MB)")
    print(f"  Districts: {len(districts)}")
    print(f"  By health tier: {dict(tier_counts)}")
    print(f"  By bucket: {dict(bucket_counts)}")
    print(f"  Top critical schools: {len(top_critical)}")
    print(f"  Statewide schools: {len(statewide_schools)}")

    print("\nTop 10 districts by intersection score:")
    for d in districts[:10]:
        sc = d["scores"]
        print(
            f"  {d['district_name']:<45} parish={d['parish']:<18} "
            f"intersection={sc['intersection']!s:<6} "
            f"critical={d['intervention']['critical']:<3} "
            f"tier={d['health_tier']}"
        )


if __name__ == "__main__":
    main()
