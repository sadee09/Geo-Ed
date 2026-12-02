# Frontend Handoff — Louisiana Schools × Economic Investment

Everything the Next.js / Leaflet app needs lives in **one file**:

```
backend/data/processed/frontend_dataset.json   (~1.5 MB)
```

Ship it as a static asset. No API server required.

---

## TL;DR — what to do

1. Copy `frontend_dataset.json` into `frontend/public/data/` (or wherever your static files live).
2. Fetch it once on app load; cache in a React context or Zustand store.
3. **Map view** — color TIGER `unsd` polygons by `districts[i].scores.intersection` (or `health_tier`). Match district to polygon via `tiger_match`.
4. **District side panel** — when a polygon is clicked, find the district by `district_key`, then list `schools_by_district[district_key]` for the school points.
5. **Top-15 page** — render `top_critical_schools` directly.
6. **Statewide schools** (RSD / OJJ / virtual / Type 2 charters with no polygon) — render in a separate side list using `statewide_schools`.
7. **AI text** in district detail panel reads from `ai_summary` and `ai_recommendations`. These are **`null` today**. Backend has a separate script (TBD) to fill them.

---

## What we built (backend side)

A pipeline that takes five public data sources and produces one decision-ready dataset:

| Step | Script | What it does |
|---|---|---|
| 1 | [`process_data.py`](backend/scripts/process_data.py) | Reads LDOE 2021–2025 School Performance Scores XLSX, normalizes columns, emits `schools.json` (1,262 schools × 5-year SPS trend). |
| 2 | [`parse_intervention.py`](backend/scripts/parse_intervention.py) | Reads LDOE 2025 Schools in Need of Intervention XLSX, emits `intervention_schools.json` (646 schools with CIR / UIR / UIN labels + flagged subgroups). |
| 3 | [`parse_rsd_pdf.py`](backend/scripts/parse_rsd_pdf.py) | Parses the RSD-eligible schools PDF, emits `rsd_eligible_schools.json` (53 schools with FRL%, SPED%, enrollment). |
| 4 | [`fetch_census_data.py`](backend/scripts/fetch_census_data.py) | Pulls parish demographics from Census API (or County Health Rankings fallback). Honest labels — `child_poverty_rate` vs `overall_poverty_rate`, etc. |
| 5 | [`fetch_bls_louisiana.py`](backend/scripts/fetch_bls_louisiana.py) | Pulls state + 8 MSA unemployment, employment, and YoY trends from the BLS Public Data API v2. |
| 6 | [`fetch_led_investments.py`](backend/scripts/fetch_led_investments.py) | Scrapes verified LED press releases from `opportunitylouisiana.gov`. 13 announcements, 10 parishes, ~$67B. No fabricated values — fields the article doesn't state are stored as `null`. |
| 7 | [`build_master_school_dataset.py`](backend/scripts/build_master_school_dataset.py) | Joins everything → `master_schools.json` / `.csv` (1,262 rows × 51 columns). Computes Need / Opportunity / Equity / Intersection scores and intervention urgency per school. |
| 8 | [`build_frontend_dataset.py`](backend/scripts/build_frontend_dataset.py) | **The new step.** Rolls schools up to districts, joins lat/lon + NCES IDs from the LDOE 2025-26 School Directory, and emits the single consolidated `frontend_dataset.json`. |

To regenerate from scratch:

```bash
cd backend
source .venv/bin/activate
python3 scripts/process_data.py            # if you want to refresh SPS
python3 scripts/parse_intervention.py
python3 scripts/fetch_census_data.py
python3 scripts/fetch_bls_louisiana.py
python3 scripts/fetch_led_investments.py
python3 scripts/build_master_school_dataset.py
python3 scripts/build_frontend_dataset.py  # writes frontend_dataset.json
```

Only step 8 is needed for normal dev — the inputs change rarely.

---

## `frontend_dataset.json` shape

```jsonc
{
  "meta": {
    "generated_at": "2026-05-16T...Z",
    "sources": {            // exact URLs every value traces back to
      "ldoe_sps_2025": "...",
      "ldoe_sini_2025": "...",
      "ldoe_directory_2025_26": "...",
      "led_press_releases": "...",
      "bls_eag": "...",
      "census_chr_fallback": "..."
    },
    "counts": {
      "districts": 123,
      "schools_total": 1262,
      "schools_with_geo": 1083,
      "top_critical": 15,
      "statewide_schools": 12,
      "districts_by_tier":   { "CRITICAL": 1, "HIGH_NEED": 33, "WATCH": 40, "HEALTHY": 49 },
      "districts_by_bucket": { "BUILD_TRANSFORM": 2, "IMPROVE_EXISTING": 111, "EXPAND_ADAPT": 1, "MAINTAIN": 9 }
    },
    "scoring_notes": { ... }   // human-readable summary of each score
  },

  "districts": [ ... ],              // 123 rows — one per LDOE school system
  "schools_by_district": { ... },    // keyed by district_key
  "top_critical_schools": [ ... ],   // 15 rows for home page
  "statewide_schools": [ ... ],      // 12 RSD/OJJ/virtual schools (no polygon)
  "led_investments_full": [ ... ]    // 13 raw investment records w/ source URLs
}
```

### 1. `districts[]` — the map's primary source

Sorted descending by intersection score. Top entry is always the most urgent.

```jsonc
{
  "district_key": "Richland Parish",          // canonical join key (use this everywhere)
  "district_name": "Richland Parish",         // display name (currently == key)
  "parish": "Richland",
  "tiger_match": "Richland Parish",           // *** name to look up in TIGER unsd GeoJSON
                                              //     null = statewide / non-geographic
  "is_statewide": false,
  "school_count": 11,

  "scores": {
    "need": 90.5,           // 0–100, weighted by enrollment where available
    "opportunity": 46.7,
    "equity": 82.9,
    "intersection": 42.3    // *** color the polygon by this (or by health_tier)
  },

  "intervention": {
    "critical": 8,          // CIR + investment landing in parish
    "urgent": 0,
    "watch": 2,
    "on_track_exit": 3      // LDOE says these may exit intervention in 2026
  },

  "sini": { "cir": 8, "uir": 0, "uin": 2 },   // raw counts, no investment weighting

  "led": {
    "total_investment_usd": 10000000000,      // sum of all announced projects in parish
    "total_jobs": 5000,
    "top_company": "Meta AI Data Center",
    "top_company_jobs": 5000,
    "sectors": ["information_technology"]
  },

  "bls": {
    "unemp_rate": 4.9,       // most recent MSA unemployment rate
    "unemp_yoy_pct": 0.0     // YoY change
  },

  "health_tier": "CRITICAL", // CRITICAL | HIGH_NEED | WATCH | HEALTHY  (see thresholds below)
  "bucket": "BUILD_TRANSFORM",
                              // BUILD_TRANSFORM | IMPROVE_EXISTING | EXPAND_ADAPT | MAINTAIN

  "ai_summary": null,         // 1–2 sentence narrative — filled by future AI step
  "ai_recommendations": null  // 3–5 bullet recommendation — filled by future AI step
}
```

**Health tier thresholds** (assigned by [`build_frontend_dataset.py:rollup_districts`](backend/scripts/build_frontend_dataset.py)):

| Tier | Rule | Suggested color |
|---|---|---|
| `CRITICAL` | `critical ≥ 1` AND `intersection ≥ 20` | red (#dc2626) |
| `HIGH_NEED` | `critical ≥ 1` OR `urgent ≥ 3` | orange (#ea580c) |
| `WATCH` | `urgent ≥ 1` OR `watch ≥ 5` | amber (#f59e0b) |
| `HEALTHY` | otherwise | green (#16a34a) |

For a continuous polygon overlay, you can ignore tiers and color by `scores.intersection` directly (0 → light, 50+ → red).

### 2. `schools_by_district` — for the detail panel + map points

Keyed by `district_key`. Each value is an array of slim school records, **pre-sorted by intervention urgency then intersection score** (so the panel shows the most urgent schools first).

```jsonc
{
  "Richland Parish": [
    {
      "site_code": "042010",
      "name": "Rayville Elementary School",
      "school_system": "Richland Parish",
      "parish": "Richland",

      "sps_2025": 38.8,
      "letter_grade_2025": "F",
      "sps_trend": { "2022": 43.2, "2023": 46.6, "2024": 45.0, "2025": 38.8 },

      "scores": {
        "need": 91.4, "opportunity": 46.7, "equity": 85.5, "intersection": 42.7
      },

      "intervention_urgency": "CRITICAL",     // CRITICAL | URGENT | WATCH | null
      "sini": {
        "label": "Comprehensive Intervention Required",
        "short": "CIR",
        "worst_short": "CIR",
        "subgroup_count": 4,
        "equity_subgroups": "Black or African American, Economically Disadvantaged, Students with Disabilities",
        "on_track_exit": false
      },

      "frl_pct": 97.7,        // free/reduced lunch — only available for RSD-eligible schools
      "sped_pct": 13.8,       // special ed — same caveat
      "bucket": "BUILD_TRANSFORM",
      "led_top_company": "Meta AI Data Center",
      "led_total_jobs": 5000,

      // From LDOE 2025-26 School Directory
      "latitude": 32.467448,
      "longitude": -91.760912,
      "nces_id": "01104",     // join key for NCES EDGE if you want richer NCES data later
      "address": "124 Learning Place Street, Rayville, 71269",
      "grade_config": "PS,PK4,K-5"
    },
    ...
  ],
  ...
}
```

**~14% of schools (179 / 1,262) have null lat/lon.** Mostly alternative schools, virtual/statewide entities, and a handful of charters whose LDOE directory row left coordinates blank. Render those as a list under the map, not as points.

### 3. `top_critical_schools[]` — the home page list

Same schema as a `schools_by_district` row. Already filtered to `intervention_urgency = "CRITICAL"` and sorted by intersection score. 15 entries.

```js
data.top_critical_schools.map(school => <SchoolCard {...school} />)
```

That's literally the whole page.

### 4. `statewide_schools[]` — non-geographic schools

12 schools whose parish is `"Statewide"` or `"Unknown"` (RSD-Louisiana, Office of Juvenile Justice, virtual charters, Special School District). They have no district polygon to attach to. Render them in a fixed side panel labeled "Statewide / Specialized Schools".

### 5. `led_investments_full[]` — raw investment records

For tooltips, citation links, and a possible "investments map" view. Each record has a `source_url` pointing to the live LED press release. 13 records across 10 parishes.

```jsonc
{
  "company": "Meta AI Data Center",
  "parish": "Richland",
  "sector": "information_technology",
  "investment_usd": 10000000000,
  "direct_jobs": null,         // null = article didn't state it (we don't fabricate)
  "indirect_jobs": null,
  "construction_jobs": 5000,
  "total_projected_jobs": 5000,
  "avg_salary": null,
  "announced_date": "2025-01-08",
  "status": "announced",
  "source_url": "https://www.opportunitylouisiana.gov/news/...",
  "notes": "4M sq-ft campus on former Franklin Farm megasite, Richland Parish."
}
```

---

## How to wire the map

### a) Coloring polygons

```ts
import districtsByName from '@/data/tiger_unsd_louisiana.geojson';   // your existing TIGER file
import data from '@/data/frontend_dataset.json';

const tierToColor = {
  CRITICAL:  '#dc2626',
  HIGH_NEED: '#ea580c',
  WATCH:     '#f59e0b',
  HEALTHY:   '#16a34a',
};

// Build a lookup from TIGER name → district record
const districtByTigerName = new Map(
  data.districts
    .filter(d => d.tiger_match)
    .map(d => [d.tiger_match, d])
);

// In your Leaflet GeoJSON layer
const style = (feature) => {
  const d = districtByTigerName.get(feature.properties.NAME);
  return {
    fillColor: d ? tierToColor[d.health_tier] : '#e5e7eb',
    fillOpacity: 0.6,
    color: '#fff',
    weight: 1,
  };
};
```

If a TIGER polygon has no matching district (rare — usually means LDOE renamed something), it falls back to gray.

### b) Click → detail panel

```ts
const onPolygonClick = (feature) => {
  const district = districtByTigerName.get(feature.properties.NAME);
  if (!district) return;
  setSelected(district);
};

// In the panel
const schools = data.schools_by_district[selected.district_key] ?? [];
```

### c) School points (when zoomed into a district)

```ts
schools
  .filter(s => s.latitude && s.longitude)
  .map(s => (
    <CircleMarker
      key={s.site_code}
      center={[s.latitude, s.longitude]}
      radius={s.intervention_urgency === 'CRITICAL' ? 8 : 5}
      pathOptions={{
        color: urgencyToColor[s.intervention_urgency ?? 'NONE'],
      }}
    >
      <Popup>{s.name} — {s.letter_grade_2025} ({s.sps_2025})</Popup>
    </CircleMarker>
  ))
```

---

## What's still empty (and on purpose)

`district.ai_summary` and `district.ai_recommendations` are `null` for all 123 districts. Two reasons:

1. **AI text should be pre-computed, not generated at request time.** That belongs in a separate backend script that batches one Claude call per district, caches the result to disk, and patches them into the same file.
2. **Cost / latency.** Per-request AI on the frontend would make the demo slow and burn credits per page view.

When that script lands, the same `frontend_dataset.json` will be re-emitted with both fields populated:

```jsonc
"ai_summary": "5 of Richland's 12 schools are in CIR status while Meta's $10B data center brings 5,000 jobs to the parish — the most acute Build/Transform candidate in Louisiana.",
"ai_recommendations": [
  "Stand up a CTE pathway aligned to data-center operations at Rayville Junior High",
  "Partner with Entergy and Meta on apprenticeships for high schoolers",
  "Prioritize K-3 literacy intervention at Delhi Elementary and Start Elementary",
  ...
]
```

Render `ai_summary` as a header paragraph in the district detail panel. Render `ai_recommendations` as a bulleted list below the school grid. If either is `null`, hide the section.

---

## Caveats / known limits

- **Census data uses the County Health Rankings fallback** (no Census API key in `.env`). This means `poverty_rate` is technically *child poverty rate* (SAIPE-derived). The field `poverty_rate_source` on the [census_demographics.json](backend/data/processed/census_demographics.json) file documents this. To switch to actual ACS data, register a free key at https://api.census.gov/data/key_signup.html and add `CENSUS_API_KEY=...` to `backend/.env`.
- **FRL% and SPED% are populated only for RSD-eligible schools** (21 schools). For all other schools the equity score uses parish poverty rate as a proxy.
- **The TIGER overrides table** in [`build_frontend_dataset.py:TIGER_NAME_OVERRIDES`](backend/scripts/build_frontend_dataset.py) maps non-parish school districts (Monroe City, Zachary, Central, Baker, Bogalusa) to TIGER's `NAME` field. If you discover a district that doesn't render on the map, add an entry there.
- **`led_investments_full`** has 13 records. Any field that the source article didn't state is stored as `null` — never fabricated. The `data_policy` field in [led_investments.json](backend/data/processed/led_investments.json) documents this.

---

## Reference — column meanings

| Score | Range | What it means |
|---|---|---|
| `need` | 0–100 | How badly the area needs intervention. 50% SPS, 30% poverty, 20% trend, + SINI severity boost (CIR +15, UIR +8, UIN +4, on-track exit −5). |
| `opportunity` | 0–100 | How much economic demand is landing. 60% LED jobs in parish (0 → 0, 15,000+ → 100), 40% BLS unemployment trend. |
| `equity` | 0–100 | How underserved local students are. 50% FRL%, 30% parish poverty, 20% SPED%, + SINI equity subgroup boost (max +15). |
| `intersection` | 0–100 | `need × opportunity / 100`. Strict — both must be high for this to be high. **The "magic" number for the map.** |

| Bucket | Meaning |
|---|---|
| `BUILD_TRANSFORM` | High need + high opportunity. Highest urgency — new school or major redesign. |
| `IMPROVE_EXISTING` | High need, low opportunity. Schools urgently need help, no big new jobs yet. |
| `EXPAND_ADAPT` | Low need, high opportunity. Good schools exist, add programs for incoming jobs. |
| `MAINTAIN` | Low need, low opportunity. Healthy — monitor annually. |

| Intervention urgency | Per-school assignment |
|---|---|
| `CRITICAL` | CIR (all students) + parish has LED investment landing. Kids will be bypassed unless action happens immediately. |
| `URGENT` | CIR without investment, OR UIR + investment. |
| `WATCH` | UIN only, or subgroup-only flags. |
| `null` | Not on the 2025 SINI list. |

---

## Files map

```
backend/
  data/
    raw/                                  # source files (don't edit)
      2025-school-performance-scores.xlsx
      2025-schools-in-need-of-intervention.xlsx
      2025-2026-school-directory.xlsx
      rsd-eligible-schools.pdf
      bureau_of_labour/                   # BLS API + EAG scrape output

    processed/
      schools.json                        # intermediate — LDOE SPS normalized
      intervention_schools.json           # intermediate — SINI parsed
      rsd_eligible_schools.json           # intermediate — RSD PDF parsed
      census_demographics.json            # intermediate — CHR / Census
      led_investments.json                # intermediate — verified LED data
      master_schools.json                 # per-school source of truth (51 cols)
      master_schools.csv                  # same, CSV
      frontend_dataset.json    👈 *** SHIP THIS ONE ***

  scripts/
    process_data.py                       # 1. LDOE SPS  →  schools.json
    parse_intervention.py                 # 2. SINI xlsx  →  intervention_schools.json
    parse_rsd_pdf.py                      # 3. RSD pdf  →  rsd_eligible_schools.json
    fetch_census_data.py                  # 4. Census / CHR  →  census_demographics.json
    fetch_bls_louisiana.py                # 5. BLS API  →  bureau_of_labour/*
    fetch_led_investments.py              # 6. LED press releases  →  led_investments.json
    build_master_school_dataset.py        # 7. JOIN ALL  →  master_schools.json
    build_frontend_dataset.py             # 8. ROLLUP + GEO  →  frontend_dataset.json
```
