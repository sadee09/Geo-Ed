"""
LDOE Data Downloader
Downloads School Performance Score XLSX files and the RSD Eligible Schools PDF
from the Louisiana Department of Education.
"""

import os
import time
import requests

RAW_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "raw")

LDOE_BASE = "https://doe.louisiana.gov/docs/default-source/data-management"
WEBSITE_FILES_BASE = "https://cdn.prod.website-files.com/695bf341cd066e845e9ead4e"

DOWNLOAD_TARGETS = [
    # --- Core SPS files (multi-year trend: 2021–2025) ---
    {
        "filename": "2025-school-performance-scores.xlsx",
        "url": f"{LDOE_BASE}/2025-school-performance-scores.xlsx?sfvrsn=d20027d6_4",
        "label": "2025 School Performance Scores",
    },
    {
        "filename": "2025-school-performance-scores-subgroup.xlsx",
        "url": f"{LDOE_BASE}/2025-school-performance-scores-subgroup.xlsx?sfvrsn=391fb83b_5",
        "label": "2025 School Performance Scores Subgroup",
    },
    {
        "filename": "2024-school-performance-scores.xlsx",
        "url": f"{LDOE_BASE}/2024-school-performance-scores.xlsx?sfvrsn=d6160d73_4",
        "label": "2024 School Performance Scores",
    },
    {
        "filename": "2023-school-performance-scores.xlsx",
        "url": f"{LDOE_BASE}/2023-school-performance-scores.xlsx?sfvrsn=9ef26118_0",
        "label": "2023 School Performance Scores",
    },
    {
        "filename": "2022-school-performance-scores.xlsx",
        "url": f"{LDOE_BASE}/2022-school-performance-scores.xlsx?sfvrsn=d3e96318_0",
        "label": "2022 School Performance Scores",
    },
    {
        "filename": "2021-school-performance-scores.xlsx",
        "url": f"{LDOE_BASE}/2021-school-performance-scores.xlsx?sfvrsn=3c426418_0",
        "label": "2021 School Performance Scores",
    },
    # --- RSD Eligible Schools PDF ---
    {
        "filename": "rsd-eligible-schools.pdf",
        "url": f"{WEBSITE_FILES_BASE}/69dd166213ad95e2b145cb72_list-of-current-or-prospectively-rsd-eligible-schools%5B7%5D.pdf",
        "label": "RSD Eligible Schools List (PDF)",
    },
]

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "application/octet-stream, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://doe.louisiana.gov/",
}


def download_file(url: str, dest_path: str, label: str) -> bool:
    if os.path.exists(dest_path):
        print(f"  [SKIP]  {label} — already exists")
        return True

    try:
        response = requests.get(url, headers=HEADERS, timeout=60, stream=True)
        response.raise_for_status()

        with open(dest_path, "wb") as f:
            for chunk in response.iter_content(chunk_size=8192):
                f.write(chunk)

        size_kb = os.path.getsize(dest_path) / 1024
        print(f"  [OK]    {label} — {size_kb:.1f} KB")
        return True

    except requests.HTTPError as e:
        print(f"  [FAIL]  {label} — HTTP {e.response.status_code}: {url}")
        return False
    except Exception as e:
        print(f"  [FAIL]  {label} — {e}")
        return False


def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    print(f"Saving files to: {os.path.abspath(RAW_DIR)}\n")

    results = {"ok": 0, "skipped": 0, "failed": 0}

    for target in DOWNLOAD_TARGETS:
        dest = os.path.join(RAW_DIR, target["filename"])
        already_existed = os.path.exists(dest)

        success = download_file(target["url"], dest, target["label"])

        if success and already_existed:
            results["skipped"] += 1
        elif success:
            results["ok"] += 1
        else:
            results["failed"] += 1

        time.sleep(0.5)

    print(f"\nDone — {results['ok']} downloaded, {results['skipped']} skipped, {results['failed']} failed.")


if __name__ == "__main__":
    main()
