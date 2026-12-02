"""
RSD Eligible Schools PDF Parser
Extracts school records from the LDOE RSD Eligible Schools PDF.

After inspecting the raw table output, two distinct column layouts exist:

Page 2 (Currently RSD-eligible) — data rows have school name at index 1:
  1  : School Name
  3  : District / Parish
  6  : Grade Configuration
  9  : AUS Status
  12 : Letter Grade
  15 : SPS Score
  16 : Enrollment
  17 : % Free/Reduced Lunch
  18 : % Special Education
  19 : RSD Eligible Year

Pages 3-8 (Prospectively RSD-eligible) — school name at index 0:
  0  : School Name
  1  : District / Parish
  2  : Grade Configuration
  5  : AUS Status
  8  : Letter Grade
  11 : SPS Score
  12 : Enrollment
  13 : % Free/Reduced Lunch
  14 : % Special Education
  15 : Prospective Eligible Year
"""

import json
import os
import re
import pdfplumber

RAW_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "raw")
PROCESSED_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "processed")
PDF_PATH = os.path.join(RAW_DIR, "rsd-eligible-schools.pdf")
OUTPUT_PATH = os.path.join(PROCESSED_DIR, "rsd_eligible_schools.json")

# Column index maps by page type
COL_CURRENT = {
    "school_name": 1,
    "parish":      3,
    "grade_config": 6,
    "aus_status":  9,
    "letter_grade": 12,
    "sps_score":   15,
    "enrollment":  16,
    "frl_pct":     17,
    "sped_pct":    18,
    "eligible_year": 19,
}

COL_PROSPECTIVE = {
    "school_name": 0,
    "parish":      1,
    "grade_config": 2,
    "aus_status":  5,
    "letter_grade": 8,
    "sps_score":   11,
    "enrollment":  12,
    "frl_pct":     13,
    "sped_pct":    14,
    "eligible_year": 15,
}

HEADER_SKIP_PATTERNS = [
    "school name", "district", "parish", "grade config", "configuration",
    "aus status", "enrollment", "letter grade", "sps", "% frl", "% sped",
    "eligible year", "louisiana", "recovery", "charter", "opportunities",
    "children", "currently", "prospective", "2012", "2013",
]


def safe_cell(row: list, idx: int) -> str:
    if idx < len(row) and row[idx] is not None:
        raw = str(row[idx])
        # Remove soft-hyphen and non-breaking characters added by pdfplumber
        raw = raw.replace("\xad", "").replace("\u2011", "-").replace("\u2010", "-")
        return raw.strip().replace("\n", " ")
    return ""


def clean_pct(val: str) -> float | None:
    val = val.replace("%", "").strip()
    try:
        return round(float(val), 1)
    except ValueError:
        return None


def clean_sps(val: str) -> float | None:
    val = re.sub(r"[^0-9.]", "", val)
    try:
        v = float(val)
        # Sanity check — valid SPS range is 0–150
        return round(v, 1) if 0 <= v <= 150 else None
    except ValueError:
        return None


def clean_int(val: str) -> int | None:
    val = re.sub(r"[^0-9]", "", val)
    try:
        return int(val) if val else None
    except ValueError:
        return None


def clean_parish(raw: str) -> str:
    if not raw:
        return ""
    cleaned = re.sub(
        r"\s*(parish school system|school system|school district|parish schools|parish)\s*$",
        "", raw, flags=re.IGNORECASE,
    ).strip()
    return cleaned.title()


def is_header_row(row: list) -> bool:
    joined = " ".join(str(c).lower() for c in row if c)
    return any(p in joined for p in HEADER_SKIP_PATTERNS)


def parse_row(row: list, col_map: dict, status: str) -> dict | None:
    school_name = safe_cell(row, col_map["school_name"])
    if not school_name or len(school_name) < 3:
        return None
    if is_header_row([school_name]):
        return None

    raw_parish = safe_cell(row, col_map["parish"])
    parish = clean_parish(raw_parish)

    grade_config = safe_cell(row, col_map["grade_config"])
    aus_status = safe_cell(row, col_map["aus_status"])
    letter_raw = safe_cell(row, col_map["letter_grade"]).upper()
    letter_grade = letter_raw[:1] if letter_raw in "ABCDF" else "F"

    sps_score = clean_sps(safe_cell(row, col_map["sps_score"]))
    enrollment = clean_int(safe_cell(row, col_map["enrollment"]))
    frl_pct = clean_pct(safe_cell(row, col_map["frl_pct"]))
    sped_pct = clean_pct(safe_cell(row, col_map["sped_pct"]))
    eligible_year = safe_cell(row, col_map["eligible_year"])

    # Need at least school name + (parish or SPS) to be a valid record
    if not parish and sps_score is None:
        return None

    return {
        "school_name": school_name,
        "district_raw": raw_parish,
        "parish": parish,
        "grade_configuration": grade_config,
        "aus_status": aus_status,
        "letter_grade": letter_grade,
        "sps_score": sps_score,
        "enrollment": enrollment,
        "frl_pct": frl_pct,
        "sped_pct": sped_pct,
        "rsd_eligible_year": eligible_year,
        "status": status,
    }


def parse_pdf(pdf_path: str) -> list:
    all_schools = []

    with pdfplumber.open(pdf_path) as pdf:
        print(f"  PDF: {len(pdf.pages)} pages\n")

        for page_num, page in enumerate(pdf.pages, start=1):
            if page_num == 1:
                continue

            is_current = page_num == 2
            status = "current_rsd" if is_current else "prospectively_eligible"
            col_map = COL_CURRENT if is_current else COL_PROSPECTIVE

            tables = page.extract_tables()
            if not tables:
                print(f"  Page {page_num}: no tables")
                continue

            page_count = 0
            for table in tables:
                data_rows = table[2:]  # Skip 2-row merged header
                for row in data_rows:
                    record = parse_row(row, col_map, status)
                    if record:
                        all_schools.append(record)
                        page_count += 1

            print(f"  Page {page_num} ({status}): {page_count} schools")

    return all_schools


def main():
    os.makedirs(PROCESSED_DIR, exist_ok=True)

    if not os.path.exists(PDF_PATH):
        print(f"PDF not found: {PDF_PATH}")
        print("Run download_data.py first.")
        return

    print(f"Parsing: {PDF_PATH}\n")
    schools = parse_pdf(PDF_PATH)

    output = {
        "count": len(schools),
        "current_rsd_count": sum(1 for s in schools if s["status"] == "current_rsd"),
        "prospective_count": sum(1 for s in schools if s["status"] == "prospectively_eligible"),
        "schools": schools,
    }

    with open(OUTPUT_PATH, "w") as f:
        json.dump(output, f, indent=2)

    print(f"\nExtracted {len(schools)} schools")
    print(f"  Current RSD:   {output['current_rsd_count']}")
    print(f"  Prospective:   {output['prospective_count']}")
    print(f"  Output: {OUTPUT_PATH}")

    if schools:
        print("\nAll records:")
        for s in schools:
            tag = "CURR" if s["status"] == "current_rsd" else "PROS"
            print(
                f"  [{tag}] {s['school_name']:<45} | {s['parish']:<22} "
                f"| SPS: {str(s['sps_score']):<6} | Grade: {s['letter_grade']} "
                f"| Year: {s['rsd_eligible_year']}"
            )


if __name__ == "__main__":
    main()
