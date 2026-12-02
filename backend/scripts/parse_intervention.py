"""
LDOE 2025 Schools in Need of Intervention — Parser
====================================================
Reads the official LDOE intervention list XLSX and produces a clean
per-school JSON keyed on site_code.

Intervention label severity (worst → least):
  CIR  Comprehensive Intervention Required  — D/F for 3+ consecutive years OR grad rate < 67%
  UIR  Urgent Intervention Required         — subgroup F for 2 consecutive years OR suspension rate 3x national avg
  UIN  Urgent Intervention Needed           — subgroup D/F in most recent year

Output: data/processed/intervention_schools.json
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

BACKEND = Path(__file__).resolve().parent.parent
RAW_XLSX = BACKEND / "data" / "raw" / "2025-schools-in-need-of-intervention.xlsx"
OUT_JSON = BACKEND / "data" / "processed" / "intervention_schools.json"

LABEL_SEVERITY: dict[str, int] = {
    "Comprehensive Intervention Required": 3,
    "Urgent Intervention Required": 2,
    "Urgent Intervention Needed": 1,
}

LABEL_SHORT: dict[str, str] = {
    "Comprehensive Intervention Required": "CIR",
    "Urgent Intervention Required": "UIR",
    "Urgent Intervention Needed": "UIN",
}

EQUITY_SUBGROUPS = {
    "Economically Disadvantaged",
    "Black or African American",
    "Students with Disabilities",
    "English Learner",
    "Homeless",
    "Hispanic/Latino",
    "American Indian or Alaska Native",
}


def load_raw() -> pd.DataFrame:
    df = pd.read_excel(RAW_XLSX, sheet_name="Intervention", header=4)
    df.columns = [c.strip() for c in df.columns]
    df = df.dropna(subset=["Site Code"])
    df["Site Code"] = df["Site Code"].astype(str).str.strip().str.zfill(6)
    return df


def parse_school_summary(group: pd.DataFrame) -> dict:
    label_col = "2025 Intervention Label*"
    category_col = "Intervention Category (All Students, or Student Groups)"
    on_track_col = "On Track to Exit in 2026?"

    row = group.iloc[0]
    site_code = str(row["Site Code"]).zfill(6)
    site_name = str(row["Site Name"]).strip()
    school_system = str(row["School System Name"]).strip()
    school_type = str(row.get("School Type (Elementary/ Middle, High, Combination)", "")).strip()

    all_labels = group[label_col].dropna().tolist()
    categories = group[category_col].dropna().tolist()

    # Worst label across ALL rows for this school
    worst_severity = 0
    worst_label = None
    for lbl in all_labels:
        sev = LABEL_SEVERITY.get(str(lbl).strip(), 0)
        if sev > worst_severity:
            worst_severity = sev
            worst_label = str(lbl).strip()

    # All-students label (most visible / official designation)
    all_students_rows = group[
        group[category_col].astype(str).str.strip() == "All Students"
    ]
    all_students_label = None
    if not all_students_rows.empty:
        lbl = all_students_rows.iloc[0][label_col]
        if pd.notna(lbl):
            all_students_label = str(lbl).strip()

    # Equity subgroups that are flagged
    flagged_equity = sorted(
        {str(c).strip() for c in categories if str(c).strip() in EQUITY_SUBGROUPS}
    )

    # All flagged subgroups
    all_flagged = sorted({str(c).strip() for c in categories})

    # On Track to Exit — any row with Yes
    on_track = any(
        str(v).strip().lower() == "yes"
        for v in group[on_track_col].dropna().tolist()
    )

    return {
        "site_code": site_code,
        "site_name": site_name,
        "school_system": school_system,
        "school_type": school_type,
        # Worst label overall (used for sorting / scoring)
        "sini_worst_label": worst_label,
        "sini_worst_label_short": LABEL_SHORT.get(worst_label, "UIN") if worst_label else None,
        "sini_worst_severity": worst_severity,
        # Official all-students designation (the headline number)
        "sini_all_students_label": all_students_label,
        "sini_all_students_short": LABEL_SHORT.get(all_students_label, None) if all_students_label else None,
        # Breadth
        "sini_subgroup_count": len(all_flagged),
        "sini_subgroups": all_flagged,
        "sini_equity_subgroup_count": len(flagged_equity),
        "sini_equity_subgroups": flagged_equity,
        # Exit track
        "sini_on_track_exit": on_track,
    }


def main() -> None:
    print(f"Reading: {RAW_XLSX.name}")
    df = load_raw()
    print(f"  {len(df)} rows, {df['Site Code'].nunique()} unique schools\n")

    schools: list[dict] = []
    for site_code, group in df.groupby("Site Code"):
        schools.append(parse_school_summary(group))

    schools.sort(key=lambda s: (-s["sini_worst_severity"], s["site_name"]))

    # Summary stats
    by_label: dict[str, int] = {}
    for s in schools:
        lbl = s["sini_all_students_short"] or s["sini_worst_label_short"] or "subgroup_only"
        by_label[lbl] = by_label.get(lbl, 0) + 1

    on_track_count = sum(1 for s in schools if s["sini_on_track_exit"])

    result = {
        "source": "LDOE 2025 Schools in Need of Intervention List",
        "source_url": "https://doe.louisiana.gov/data-and-reports",
        "total_schools": len(schools),
        "by_label": by_label,
        "on_track_to_exit": on_track_count,
        "schools": {s["site_code"]: s for s in schools},
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JSON, "w") as f:
        json.dump(result, f, indent=2)

    print(f"Output: {OUT_JSON}")
    print(f"  Total SINI schools: {len(schools)}")
    print(f"  By label: {by_label}")
    print(f"  On track to exit: {on_track_count}")

    print("\n=== Sample — CIR schools in Richland Parish ===")
    richland = [s for s in schools if "Richland" in s["school_system"]]
    for s in richland:
        print(
            f"  {s['site_code']}  {s['site_name']:<40}"
            f"  all_students={s['sini_all_students_short'] or '--':<4}"
            f"  worst={s['sini_worst_label_short']:<4}"
            f"  subgroups={s['sini_subgroup_count']}"
            f"  on_track={s['sini_on_track_exit']}"
        )

    print("\n=== Sample — CIR schools in Calcasieu Parish ===")
    calcasieu = [s for s in schools if "Calcasieu" in s["school_system"]]
    for s in calcasieu:
        print(
            f"  {s['site_code']}  {s['site_name']:<40}"
            f"  all_students={s['sini_all_students_short'] or '--':<4}"
            f"  worst={s['sini_worst_label_short']:<4}"
            f"  subgroups={s['sini_subgroup_count']}"
        )


if __name__ == "__main__":
    main()
