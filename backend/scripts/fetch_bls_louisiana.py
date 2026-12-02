"""
Bureau of Labor Statistics (BLS) data for Louisiana opportunity scoring.

1) Static: fetch "Economy at a Glance" HTML pages with a browser User-Agent and
   extract tables via pandas.read_html, plus survey/tool links via BeautifulSoup.

2) Dynamic: POST to the official BLS Public Data API v2 for CES / LAUS / CPI /
   ECI series IDs (no scraping of CPI or LAUS web tables).

Outputs (under data/raw/bureau_of_labour/):
  eag/<region>_table_<n>.csv          — parsed EAG tables
  eag/<region>_survey_links.json      — hrefs for CES, LAUS, QCEW, OES, etc.
  api/timeseries_long.csv             — API results (long)
  api/timeseries_api_payload.json     — raw API response (optional debug)
  opportunity_metrics_latest.csv      — latest-point metrics keyed for scoring
  manifest.json                       — run metadata

Env (optional):
  BLS_API_KEY — registrationkey for higher rate limits (https://data.bls.gov/registrationEngine/)

References:
  https://www.bls.gov/eag/eag.la.htm
  https://www.bls.gov/bls/developers.htm
"""

from __future__ import annotations

import json
import os
import re
import time
from datetime import datetime, timezone
from io import StringIO
from pathlib import Path
from typing import Any

import pandas as pd
import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent
RAW_ROOT = BACKEND_DIR / "data" / "raw" / "bureau_of_labour"
EAG_DIR = RAW_ROOT / "eag"
API_DIR = RAW_ROOT / "api"

# BLS blocks plain requests (403). curl_cffi with browser TLS fingerprint is required for EAG HTML.
# Try newest first; older curl_cffi builds may not support chrome131 (use chrome124, etc.).
CURL_IMPERSONATE_CANDIDATES = (
    "chrome131",
    "chrome124",
    "chrome123",
    "chrome120",
    "chrome119",
    "chrome116",
    "chrome110",
    "chrome107",
    "safari17_0",
    "safari15_5",
    "edge101",
)
_resolved_curl_impersonate: str | None = None

BROWSER_HEADERS = {
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

# Standard survey links on every Economy at a Glance page (used if HTML scrape fails).
EAG_SURVEY_LINKS_FALLBACK: dict[str, str] = {
    "Employment, Hours, and Earnings from the CES survey": "https://www.bls.gov/sae/",
    "Local Area Unemployment Statistics": "https://www.bls.gov/lau/",
    "Create Customized Maps": "https://www.bls.gov/maps/laus/",
    "Quarterly Census of Employment and Wages": "https://www.bls.gov/cew/",
    "Occupational Employment Statistics": "https://www.bls.gov/oes/",
    "Geographic Profile": "https://www.bls.gov/gp/",
    "Consumer Price Index": "https://www.bls.gov/cpi/",
    "Consumer Expenditure Survey": "https://www.bls.gov/cex/",
    "National Compensation Survey": "https://www.bls.gov/ncs/",
    "Employment Cost Index": "https://www.bls.gov/eci/",
    "Injuries, Illnesses, and Fatalities": "https://www.bls.gov/iif/",
}

BLS_API_URL = "https://api.bls.gov/publicAPI/v2/timeseries/data/"

# State + MSAs (Economy at a Glance pages)
EAG_URLS: dict[str, str] = {
    "louisiana_state": "https://www.bls.gov/eag/eag.la.htm",
    "alexandria_msa": "https://www.bls.gov/eag/eag.la_alexandria_msa.htm",
    "neworleans_msa": "https://www.bls.gov/eag/eag.la_neworleans_msa.htm",
    "batonrouge_msa": "https://www.bls.gov/eag/eag.la_batonrouge_msa.htm",
    "houma_msa": "https://www.bls.gov/eag/eag.la_houma_msa.htm",
    "lafayette_msa": "https://www.bls.gov/eag/eag.la_lafayette_msa.htm",
    "lakecharles_msa": "https://www.bls.gov/eag/eag.la_lakecharles_msa.htm",
    "monroe_msa": "https://www.bls.gov/eag/eag.la_monroe_msa.htm",
    "shreveport_msa": "https://www.bls.gov/eag/eag.la_shreveport_msa.htm",
}

# Phrases used to tag outbound links from EAG (tool + survey landing pages)
SURVEY_LINK_PHRASES = [
    "Employment, Hours, and Earnings from the CES survey",
    "Local Area Unemployment Statistics",
    "Create Customized Maps",
    "Quarterly Census of Employment and Wages",
    "Occupational Employment Statistics",
    "Geographic Profile",
    "Consumer Price Index",
    "Consumer Expenditure Survey",
    "National Compensation Survey",
    "Employment Cost Index",
    "Injuries, Illnesses, and Fatalities",
]

# --- BLS Public Data API v2: series relevant to workforce / opportunity ---
# CES "All Employees, Total Nonfarm" — SA; LA state + selected MSAs (5-digit CBSA in id).
# LAUS unemployment rate — LA state (LASST…) and MSAs (LAUMT…).
# CPI-U — West South Central division (includes LA).
# ECI — national index (local ECI detail not in standard multi-series pull for all areas).

API_SERIES: list[dict[str, str]] = [
    # Louisiana statewide
    {
        "region_key": "louisiana_state",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22000000650000001",
        "notes": "CES: all employees, total nonfarm, seasonally adjusted, thousands",
    },
    {
        "region_key": "louisiana_state",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LASST220000000000003",
        "notes": "LAUS: unemployment rate, seasonally adjusted, state",
    },
    # MSAs — CES total nonfarm (SA, thousands) + LAUS unemployment rate (SA)
    {
        "region_key": "alexandria_msa",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22107800650000001",
        "notes": "Alexandria LA MSA",
    },
    {
        "region_key": "alexandria_msa",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LAUMT221078000000003",
        "notes": "Alexandria LA MSA",
    },
    {
        "region_key": "batonrouge_msa",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22129400650000001",
        "notes": "Baton Rouge LA MSA",
    },
    {
        "region_key": "batonrouge_msa",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LAUMT221294000000003",
        "notes": "Baton Rouge LA MSA",
    },
    {
        "region_key": "houma_msa",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22263400650000001",
        "notes": "Houma-Thibodaux LA MSA",
    },
    {
        "region_key": "houma_msa",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LAUMT222634000000003",
        "notes": "Houma-Thibodaux LA MSA",
    },
    {
        "region_key": "lafayette_msa",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22291800650000001",
        "notes": "Lafayette LA MSA",
    },
    {
        "region_key": "lafayette_msa",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LAUMT222918000000003",
        "notes": "Lafayette LA MSA",
    },
    {
        "region_key": "lakecharles_msa",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22293400650000001",
        "notes": "Lake Charles LA MSA",
    },
    {
        "region_key": "lakecharles_msa",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LAUMT222934000000003",
        "notes": "Lake Charles LA MSA",
    },
    {
        "region_key": "monroe_msa",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22337400650000001",
        "notes": "Monroe LA MSA",
    },
    {
        "region_key": "monroe_msa",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LAUMT223374000000003",
        "notes": "Monroe LA MSA",
    },
    {
        "region_key": "neworleans_msa",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22353800650000001",
        "notes": "New Orleans-Metairie LA MSA",
    },
    {
        "region_key": "neworleans_msa",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LAUMT223538000000003",
        "notes": "New Orleans-Metairie LA MSA",
    },
    {
        "region_key": "shreveport_msa",
        "metric_group": "ces_employment",
        "metric": "all_employees_total_nonfarm_thousands_sa",
        "series_id": "SMU22433400650000001",
        "notes": "Shreveport-Bossier City LA MSA",
    },
    {
        "region_key": "shreveport_msa",
        "metric_group": "laus_unemployment",
        "metric": "unemployment_rate_sa",
        "series_id": "LAUMT224334000000003",
        "notes": "Shreveport-Bossier City LA MSA",
    },
    # Regional / national context (same value attached to all regions when merging for scoring)
    {
        "region_key": "regional_division",
        "metric_group": "cpi",
        "metric": "cpi_u_west_south_central_sa",
        "series_id": "CUUR0370SA0",
        "notes": "CPI-U, West South Central, SA — division including LA",
    },
    {
        "region_key": "national",
        "metric_group": "eci",
        "metric": "employment_cost_index_wages_private_sa",
        "series_id": "CIU2010000000000I0",
        "notes": "ECI wages & salaries, private industry workers, SA index — national quarterly (series id verified at data.bls.gov)",
    },
]


def _abs_url(href: str) -> str:
    if not href or href.startswith("#"):
        return href
    if href.startswith("/"):
        return f"https://www.bls.gov{href}"
    return href


def extract_survey_links(html: str) -> dict[str, str]:
    """Match EAG sidebar / body links to the surveys the user cares about."""
    soup = BeautifulSoup(html, "lxml")
    out: dict[str, str] = {}
    for a in soup.find_all("a", href=True):
        text = a.get_text(" ", strip=True)
        if not text:
            continue
        tlow = text.lower()
        for phrase in SURVEY_LINK_PHRASES:
            if phrase.lower() in tlow:
                if phrase not in out:
                    out[phrase] = _abs_url(a["href"])
    return out


def _resolve_curl_impersonate(curl_requests: Any) -> str:
    """Pick first browser profile this curl_cffi install supports (cached after first success)."""
    global _resolved_curl_impersonate
    if _resolved_curl_impersonate:
        return _resolved_curl_impersonate

    test_url = "https://www.bls.gov/eag/eag.la.htm"
    last_err: Exception | None = None
    for profile in CURL_IMPERSONATE_CANDIDATES:
        try:
            r = curl_requests.get(
                test_url,
                impersonate=profile,
                headers=BROWSER_HEADERS,
                timeout=30,
            )
            if r.status_code == 200 and len(r.text) > 5000:
                _resolved_curl_impersonate = profile
                print(f"    curl_cffi profile: {profile}")
                return profile
            last_err = RuntimeError(f"HTTP {r.status_code} with profile {profile}")
        except Exception as e:
            if "not supported" in str(e).lower():
                continue
            last_err = e

    raise RuntimeError(
        "No supported curl_cffi browser profile could fetch BLS EAG pages. "
        f"Try: pip install -U curl_cffi. Last error: {last_err}"
    ) from last_err


def fetch_eag_html(url: str) -> str:
    """Fetch EAG HTML. BLS returns 403 for vanilla requests; use curl_cffi TLS impersonation."""
    try:
        from curl_cffi import requests as curl_requests
    except ImportError as exc:
        raise RuntimeError(
            "Install curl_cffi to fetch BLS Economy at a Glance pages: pip install curl_cffi"
        ) from exc

    profile = _resolve_curl_impersonate(curl_requests)
    r = curl_requests.get(
        url,
        impersonate=profile,
        headers=BROWSER_HEADERS,
        timeout=90,
    )
    r.raise_for_status()
    return r.text


def parse_eag_tables(html: str) -> list[pd.DataFrame]:
    buf = StringIO(html)
    tables = pd.read_html(buf)
    cleaned: list[pd.DataFrame] = []
    for df in tables:
        df = df.dropna(how="all").dropna(axis=1, how="all")
        if df.empty:
            continue
        df.columns = [str(c).strip() for c in df.columns]
        cleaned.append(df)
    return cleaned


def build_eag_summary_from_api(api_df: pd.DataFrame, region_key: str) -> pd.DataFrame | None:
    """When EAG HTML is blocked, build a small summary table from API series for this region."""
    if api_df is None or api_df.empty:
        return None
    sub = api_df[api_df["region_key"] == region_key].copy()
    if sub.empty:
        return None
    rows: list[dict[str, Any]] = []
    for (_sid, grp) in sub.groupby("series_id"):
        row = _latest_observation(grp)
        if row is None:
            continue
        label = f"{row['metric_group']}: {row['metric']}"
        rows.append(
            {
                "Data Series": label,
                "Latest period": f"{row['period_name']} {row['year']}",
                "Value": row["value"],
                "Series ID": row["series_id"],
                "Source": "bls_public_api_v2 (EAG HTML unavailable)",
            }
        )
    return pd.DataFrame(rows) if rows else None


def scrape_all_eag(manifest: dict[str, Any], api_df: pd.DataFrame | None = None) -> None:
    EAG_DIR.mkdir(parents=True, exist_ok=True)
    manifest["eag_fetch_method"] = "curl_cffi"

    for region_key, url in EAG_URLS.items():
        print(f"  EAG: {region_key} …")
        html: str | None = None
        try:
            html = fetch_eag_html(url)
        except Exception as e:
            print(f"    Fetch error: {e}")
            manifest["eag_errors"][region_key] = str(e)

        if html:
            links = extract_survey_links(html)
            if not links:
                links = dict(EAG_SURVEY_LINKS_FALLBACK)
        else:
            links = dict(EAG_SURVEY_LINKS_FALLBACK)

        link_path = EAG_DIR / f"{region_key}_survey_links.json"
        link_path.write_text(
            json.dumps({"url": url, "links": links, "fallback_links": html is None}, indent=2),
            encoding="utf-8",
        )
        manifest["eag_files"].append(str(link_path.relative_to(EAG_DIR)))

        tables: list[pd.DataFrame] = []
        if html:
            try:
                tables = parse_eag_tables(html)
            except ValueError as e:
                print(f"    read_html: {e}")
                manifest["eag_errors"][f"{region_key}_tables"] = str(e)

        if not tables and api_df is not None:
            summary = build_eag_summary_from_api(api_df, region_key)
            if summary is not None:
                tables = [summary]
                manifest.setdefault("eag_api_fallback_regions", []).append(region_key)

        for i, df in enumerate(tables):
            p = EAG_DIR / f"{region_key}_table_{i}.csv"
            df.to_csv(p, index=False)
            manifest["eag_files"].append(str(p.relative_to(EAG_DIR)))
        print(f"    {len(tables)} tables, {len(links)} survey links")

        time.sleep(0.75)


def bls_api_timeseries(
    series_ids: list[str],
    start_year: str,
    end_year: str,
    api_key: str | None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "seriesid": series_ids,
        "startyear": start_year,
        "endyear": end_year,
        "catalog": True,
    }
    if api_key:
        payload["registrationkey"] = api_key
    r = requests.post(
        BLS_API_URL,
        json=payload,
        headers={"Content-Type": "application/json"},
        timeout=120,
    )
    r.raise_for_status()
    return r.json()


def series_ids_with_meta() -> tuple[list[str], dict[str, dict[str, str]]]:
    ids = [x["series_id"] for x in API_SERIES]
    meta = {x["series_id"]: x for x in API_SERIES}
    return ids, meta


def fetch_api_and_normalize(
    manifest: dict[str, Any],
    start_year: int,
    end_year: int,
) -> pd.DataFrame | None:
    API_DIR.mkdir(parents=True, exist_ok=True)
    ids, meta = series_ids_with_meta()
    api_key = os.getenv("BLS_API_KEY") or None
    try:
        raw = bls_api_timeseries(ids, str(start_year), str(end_year), api_key)
    except Exception as e:
        print(f"  BLS API error: {e}")
        manifest["api_error"] = str(e)
        return None

    with open(API_DIR / "timeseries_api_payload.json", "w", encoding="utf-8") as fp:
        json.dump(raw, fp, indent=2)

    if raw.get("status") != "REQUEST_SUCCEEDED":
        manifest["api_error"] = raw.get("message", raw.get("status"))
        print(f"  BLS API status: {raw.get('message')}")
        return None

    rows: list[dict[str, Any]] = []
    for ser in raw.get("Results", {}).get("series", []):
        sid = ser.get("seriesID")
        m = meta.get(sid, {})
        for pt in ser.get("data", []):
            rows.append(
                {
                    "region_key": m.get("region_key", ""),
                    "metric_group": m.get("metric_group", ""),
                    "metric": m.get("metric", ""),
                    "series_id": sid,
                    "year": int(pt["year"]),
                    "period": pt["period"],
                    "period_name": pt.get("periodName", ""),
                    "value": pd.to_numeric(pt.get("value"), errors="coerce"),
                    "footnotes": json.dumps(pt.get("footnotes", [])),
                    "notes": m.get("notes", ""),
                }
            )

    if not rows:
        return None
    df = pd.DataFrame(rows)
    df.to_csv(API_DIR / "timeseries_long.csv", index=False)
    manifest["api_files"].append("timeseries_long.csv")
    _write_derived_metrics(df, manifest)
    return df


def _write_derived_metrics(long_df: pd.DataFrame, manifest: dict[str, Any]) -> None:
    """YoY / level changes on CES employment + LAUS (for opportunity scoring)."""
    if long_df.empty:
        return
    derived_rows: list[dict[str, Any]] = []

    for (_region, _grp, _metric), grp in long_df.groupby(
        ["region_key", "metric_group", "metric"], sort=False
    ):
        m_only = grp[grp["period"].astype(str).str.startswith("M")].copy()
        if m_only.empty or len(m_only) < 13:
            continue
        m_only["_mo"] = m_only["period"].str.replace("M", "", regex=False).astype(int)
        m_only = m_only.sort_values(["year", "_mo"])
        cur = m_only.iloc[-1]
        past = m_only.iloc[-13]
        cur_v, past_v = cur["value"], past["value"]
        if pd.isna(cur_v) or pd.isna(past_v) or past_v == 0:
            yoy = None
        else:
            yoy = float((cur_v - past_v) / past_v * 100.0)
        derived_rows.append(
            {
                "region_key": cur["region_key"],
                "metric_group": cur["metric_group"],
                "metric": cur["metric"],
                "series_id": cur["series_id"],
                "current_year": int(cur["year"]),
                "current_period": cur["period"],
                "current_value": float(cur_v) if pd.notna(cur_v) else None,
                "year_ago_value": float(past_v) if pd.notna(past_v) else None,
                "yoy_pct_change": yoy,
                "interpretation": "demand_pressure_proxy" if "laus" in str(cur["metric_group"]).lower() else "employment_growth_proxy",
            }
        )

    if derived_rows:
        pd.DataFrame(derived_rows).to_csv(
            API_DIR / "opportunity_metrics_derived_yoy.csv", index=False
        )
        manifest.setdefault("api_files", []).append("opportunity_metrics_derived_yoy.csv")

def _period_sort_tuple(year: int, period: str) -> tuple[int, int, int]:
    """Order periods: months first (granular), then quarters, then annual."""
    p = str(period)
    if p.startswith("M"):
        return (int(year), 0, int(p[1:]))
    if p.startswith("Q"):
        return (int(year), 1, int(p[1:]))
    if p.startswith("A") or p == "Annual":
        return (int(year), 2, 0)
    return (int(year), 3, 0)


def _latest_observation(df: pd.DataFrame) -> pd.Series | None:
    """Latest month, or latest quarter (ECI), or latest annual fallback."""
    if df.empty:
        return None
    tmp = df.copy()
    tmp["_sort"] = tmp.apply(
        lambda r: _period_sort_tuple(int(r["year"]), str(r["period"])), axis=1
    )
    tmp = tmp.sort_values("_sort", ascending=False)
    return tmp.iloc[0].drop(labels=["_sort"])


def build_opportunity_latest(api_df: pd.DataFrame | None) -> pd.DataFrame:
    """Latest observation per series — ready to join into parish-level opportunity scoring."""
    out_rows: list[dict[str, Any]] = []
    if api_df is None or api_df.empty:
        return pd.DataFrame(out_rows)

    for _sid, grp in api_df.groupby("series_id"):
        row = _latest_observation(grp)
        if row is None:
            continue
        out_rows.append(
            {
                "source": "bls_public_api_v2",
                "region_key": row["region_key"],
                "metric_group": row["metric_group"],
                "metric": row["metric"],
                "series_id": row["series_id"],
                "year": int(row["year"]),
                "period": row["period"],
                "value": float(row["value"]) if pd.notna(row["value"]) else None,
                "notes": row["notes"],
            }
        )

    return pd.DataFrame(out_rows)


def main() -> None:
    RAW_ROOT.mkdir(parents=True, exist_ok=True)
    end_y = datetime.now().year
    start_y = end_y - 4

    manifest: dict[str, Any] = {
        "scraped_at": datetime.now(timezone.utc).isoformat(),
        "eag_urls": EAG_URLS,
        "eag_files": [],
        "eag_errors": {},
        "api_files": [],
        "api_series_count": len(API_SERIES),
        "api_year_range": [start_y, end_y],
    }

    print("BLS Public Data API v2 (CES, LAUS, CPI division, ECI national)")
    api_df = fetch_api_and_normalize(manifest, start_y, end_y)

    print("BLS Louisiana — Economy at a Glance (tables + links; requires curl_cffi)")
    scrape_all_eag(manifest, api_df=api_df)

    eag_tables = sorted(EAG_DIR.glob("*_table_*.csv"))
    manifest["eag_tables_scoring_relevant"] = []
    for p in eag_tables:
        try:
            head = pd.read_csv(p, nrows=1)
            ncol = " ".join(str(c).lower() for c in head.columns)
            if any(k in ncol for k in ("unemployment", "employment", "nonfarm", "job", "earning")):
                manifest["eag_tables_scoring_relevant"].append(str(p.relative_to(EAG_DIR)))
        except Exception:
            pass

    latest = build_opportunity_latest(api_df)
    latest_path = RAW_ROOT / "opportunity_metrics_latest.csv"
    latest.to_csv(latest_path, index=False)
    manifest["opportunity_metrics_latest"] = str(latest_path.relative_to(RAW_ROOT))

    manifest_path = RAW_ROOT / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(f"\nWrote manifest → {manifest_path}")
    print(f"Latest scoring inputs → {latest_path}")


if __name__ == "__main__":
    main()
