# Project Structure

Two tightly-coupled projects in this workspace:

| Folder | What it is | Tech |
|---|---|---|
| [`backend/`](backend/) | Data pipeline — fetches & joins public sources, produces decision-ready JSON | Python · pandas |
| [`nexusdevdays/`](nexusdevdays/) | Web app — interactive map, district panels, "where to build" view, data chatbot | Next.js 16 · React 19 · Leaflet · TypeScript |

The backend produces ONE artifact (`backend/data/processed/frontend_dataset.json`). The frontend transforms that into a handful of map-ready files and ships them as static assets. No API server in between.

---

## How data flows

```
LDOE SPS xlsx        ──┐
LDOE SINI xlsx       ──┤
LDOE Directory xlsx  ──┤   backend/scripts/*.py     backend/data/processed/
RSD pdf              ──┼──> (process · merge · ─── > frontend_dataset.json
LED press releases   ──┤      score · roll up)             │
BLS API (LAUS/CES)   ──┤                                    │
Census / CHR         ──┘                                    │
                                                             ▼
                                          nexusdevdays/scripts/build-from-backend.mjs
                                                             │
                                                             ▼
                            nexusdevdays/public/data/  (districts.json,
                                                       public-schools-by-geoid.json,
                                                       recommendations.json,
                                                       top-critical.json,
                                                       statewide.json,
                                                       investments.json)
                                                             │
                                                             ▼
                                              nexusdevdays/src  (Next.js + Leaflet)
```

---

## `backend/` — the data pipeline

```
backend/
├── data/
│   ├── raw/                                  ← downloaded source files (don't edit)
│   │   ├── 2025-school-performance-scores.xlsx
│   │   ├── 2025-schools-in-need-of-intervention.xlsx
│   │   ├── 2025-2026-school-directory.xlsx   ← lat/lon + NCES IDs
│   │   ├── rsd-eligible-schools.pdf
│   │   └── bureau_of_labour/                 ← BLS EAG tables + API responses
│   │
│   └── processed/                            ← every join + score output
│       ├── schools.json                      → LDOE SPS normalized (intermediate)
│       ├── intervention_schools.json         → 2025 SINI parsed (intermediate)
│       ├── rsd_eligible_schools.json         → RSD PDF parsed (intermediate)
│       ├── census_demographics.json          → CHR / Census, honest labels
│       ├── led_investments.json              → verified LED records w/ source URLs
│       ├── master_schools.json / .csv        → 1,262 schools × 51 columns
│       └── frontend_dataset.json    ★         → THE single artifact the frontend wants
│
└── scripts/
    ├── process_data.py                       LDOE SPS xlsx → schools.json
    ├── parse_intervention.py                 SINI xlsx → intervention_schools.json
    ├── parse_rsd_pdf.py                      RSD PDF → rsd_eligible_schools.json
    ├── fetch_census_data.py                  Census API (or CHR fallback)
    ├── fetch_bls_louisiana.py                BLS Public Data API v2
    ├── fetch_led_investments.py              LED press releases (only verified URLs)
    ├── build_master_school_dataset.py        joins everything → master_schools
    └── build_frontend_dataset.py             rollup to districts → frontend_dataset.json
```

---

## `nexusdevdays/` — the Next.js app

```
nexusdevdays/
├── public/
│   ├── data/                                 ← what ships to the browser
│   │   ├── backend_dataset.json              ← copy of backend output (build input)
│   │   ├── districts.json                  ★ ← per-district scores + factors
│   │   ├── public-schools-by-geoid.json    ★ ← per-school records w/ lat/lon
│   │   ├── recommendations.json            ★ ← 34 ranked "where to build" spots
│   │   ├── top-critical.json                 ← top 15 critical schools
│   │   ├── statewide.json                    ← 12 non-geographic schools
│   │   ├── investments.json                  ← 13 verified LED projects
│   │   ├── school-district-index.json        ← TIGER GEOID lookup
│   │   └── _census.json                      ← parish poverty/income (build input)
│   │
│   └── geo/
│       ├── la-school-districts.geojson       ← TIGER UNSD polygons (69 districts)
│       └── la-parishes.geojson               ← parish polygons (legacy / optional)
│
├── scripts/
│   ├── build-from-backend.mjs              ★ ← transforms backend_dataset.json into
│   │                                            districts.json + per-school factors
│   │                                            + recommendations
│   ├── fetch-la-school-districts.mjs         ← Census TIGER → la-school-districts.geojson
│   ├── fetch-la-public-schools.mjs           ← NCES EDGE → school points (unused now)
│   └── fetch-la-parishes.mjs                 ← Census parish polygons
│
└── src/
    ├── app/
    │   ├── layout.tsx                        ← mounts <Chatbot /> globally
    │   ├── page.tsx                          ← home: district health map
    │   ├── globals.css                       ← Tailwind + Leaflet styles
    │   └── recommendations/
    │       └── page.tsx                      ← "where to build new schools" route
    │
    ├── components/
    │   ├── HomeExperience.tsx                ← home shell: header + sidebar + map + panel
    │   ├── LouisianaMap.tsx                  ← Leaflet district map
    │   ├── DistrictPanel.tsx                 ← right rail when district selected
    │   ├── SchoolDetailPanel.tsx             ← right rail when school marker clicked
    │   ├── ScoreReasoning.tsx                ← collapsible "Why these scores?" cards
    │   ├── TopCriticalList.tsx               ← left rail: 15 critical schools
    │   ├── StreetMapOverlaySwitch.tsx        ← basemap toggle
    │   │
    │   ├── RecommendationsExperience.tsx     ← /recommendations shell
    │   ├── RecommendationsMap.tsx            ← priority-pin map
    │   ├── RecommendationPanel.tsx           ← right rail: full why-here reasoning
    │   │
    │   └── Chatbot.tsx                       ← floating "Ask the data" UI
    │
    ├── lib/
    │   ├── districts.ts                      ← server-side JSON loaders (cached)
    │   ├── district-geo.ts                   ← normalizeGeoid, buildDistrictByGeoid
    │   ├── school-district-geo.ts            ← client fetch helpers
    │   ├── health-colors.ts                  ← tier → color, urgency → color
    │   ├── format.ts                         ← fmtUsd, fmtPct, fmtJobs, fmtNum
    │   └── chatbot/
    │       ├── dataIndex.ts                  ← singleton in-memory index + fuzzy match
    │       └── respond.ts                    ← intent parser + 8 typed answer builders
    │
    └── types/
        ├── district.ts                       ← District + ScoreFactors + boosters
        ├── public-school.ts                  ← PublicSchool + per-school scoreFactors
        └── recommendation.ts                 ← Recommendation + Why + FocusSchool
```

★ = files most worth understanding first

---

## Routes

| URL | What it shows |
|---|---|
| `/` | District health map. Click a polygon for full district panel. Click a school marker for the school's full score reasoning. |
| `/recommendations` | "Where to build new schools" — separate map with ranked priority pins, full why-here panel. |
| **⌘K (any page)** | Floating data chatbot. Ask anything; answers come from the local JSON. |

---

## Where each data source ends up

| Source | Format | Lands in | Used for |
|---|---|---|---|
| LDOE 2025 School Performance Scores | xlsx | `schools.json` → `districts.json` | SPS, letter grades, trend |
| LDOE 2025 Schools in Need of Intervention | xlsx | `intervention_schools.json` | CIR / UIR / UIN labels, subgroup flags |
| LDOE 2025-26 School Directory | xlsx | per-school records in `public-schools-by-geoid.json` | lat/lon, NCES IDs, addresses |
| RSD-eligible Schools | pdf | `rsd_eligible_schools.json` | FRL%, SPED%, enrollment |
| LED press releases | live scrape | `led_investments.json` | verified $ + jobs + parish + source URL |
| BLS LAUS / CES | API | `opportunity_metrics_*.csv` | MSA unemployment + YoY |
| Census ACS / County Health Rankings | API / xlsx | `census_demographics.json` | parish population, poverty, income |
| Census TIGER UNSD 2022 | shapefile | `la-school-districts.geojson` | district polygons (GEOID join key) |

---

## Three commands you'll actually use

```bash
# Easiest — start the app on http://localhost:3000
./start.sh

# Regenerate the JSON dataset (after backend changes), then dev
./start.sh build

# Production build, then serve
./start.sh prod
```

See [`start.sh`](start.sh) for the full list.

---

## What lives where (quick lookup)

| Looking for… | File |
|---|---|
| Score formula | `backend/scripts/build_master_school_dataset.py:compute_need_score` (and the others) |
| Per-school "Why these scores?" data | `nexusdevdays/scripts/build-from-backend.mjs:buildSchoolScoreFactors` |
| "Where to build" ranking | `nexusdevdays/scripts/build-from-backend.mjs:buildRecommendations` |
| Chatbot answer rules | `nexusdevdays/src/lib/chatbot/respond.ts` |
| Map polygon coloring | `nexusdevdays/src/components/LouisianaMap.tsx` + `src/lib/health-colors.ts` |
| District panel UI | `nexusdevdays/src/components/DistrictPanel.tsx` |
| Health tier thresholds | `nexusdevdays/scripts/build-from-backend.mjs:buildDistrictRow` |
| LED source URLs (verified) | `backend/scripts/fetch_led_investments.py:INDIVIDUAL_RELEASES` |
| TIGER name overrides | `nexusdevdays/scripts/build-from-backend.mjs:MANUAL_NAME_MAP` |
