# devdays — Louisiana school district health map

Interactive map of **Louisiana unified school districts** (Census TIGER boundaries) with a **health score / tier** overlay, optional **street basemap**, **district detail panel**, and **public school points** (NCES EDGE) when focusing a district.

Stack: **Next.js 16** (App Router), **React 19**, **Leaflet**, **TypeScript**. This repo targets **Next.js 16** conventions (see `AGENTS.md` / `node_modules/next/dist/docs/` if APIs differ from older Next versions).

---

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Production build** (this project uses **webpack** + a larger Node heap in `package.json` because **Turbopack** has been unstable on some Windows setups — adjust if your environment differs):

```bash
npm run build
npm run start
```

---

## Architecture (data → UI)

| Concern | Source | Loaded where | Notes |
|--------|--------|--------------|--------|
| **District metrics** (health, schools counts, demographics) | `public/data/districts.json` | Server: `src/lib/districts.ts` → `src/app/page.tsx` | Join key: **`geoid`** (7-digit Census school district GEOID, zero-padded). |
| **District polygons** | `public/geo/la-school-districts.geojson` | Client: `fetch` in `src/components/HomeExperience.tsx` via `src/lib/school-district-geo.ts` | Large static file; not embedded in the RSC payload. |
| **Public school locations** | `public/data/public-schools-by-geoid.json` | Client: `HomeExperience` (lazy fetch) | Keyed by **LEAID** string (padded to 7 chars). Treated as equal to district **`geoid`** for Louisiana in the current pipeline. |
| **District name index** (optional / debugging) | `public/data/school-district-index.json` | Not required at runtime for the main flow | Produced by the district boundary fetch script. |

The map colors polygons by matching each feature’s **`geoid`** to a row in your **`District`** list (`src/lib/district-geo.ts` — `normalizeGeoid`, `buildDistrictByGeoid`). Districts that appear on the map but have **no** metrics row use the **“No data yet”** fill.

---

## Where to plug in your own data pipeline

### 1. District health and tabular metrics (primary hook)

**Contract:** `src/types/district.ts` — each district must include at least:

- `id` — stable slug for React selection (e.g. `"ebr"`).
- `geoid` — **7-digit** Census unified school district GEOID (same namespace as TIGER `GEOID` / NCES `LEAID` for typical LA districts).
- `name`, `healthScore`, `healthTier`, school counts, `enrollment`, `pctMinority`, `pctFrpl`, `medianIncome`.

**Default loader:** `src/lib/districts.ts` reads `public/data/districts.json` (`{ "districts": [ ... ] }`).

**Replace the pipeline by either:**

- **A.** Continue writing **`public/data/districts.json`** from your ETL (CSV → JSON, DB export, etc.), or  
- **B.** Change **`getDistricts()`** in `src/lib/districts.ts` to load from a database, internal API, or blob — as long as it returns `Promise<District[]>` and respects **`geoid`** alignment with the GeoJSON.

**UI consumers:** `DistrictPanel` (`src/components/DistrictPanel.tsx`) lists the fields above; extend the type + panel together if you add metrics.

### 2. District boundaries

**Files:** `public/geo/la-school-districts.geojson`

**Regenerate:** `npm run geo:fetch-school-districts` (`scripts/fetch-la-school-districts.mjs` — Census TIGER UNSD ZIP for Louisiana).

If you swap to another vintagesource, keep **`properties.geoid`** (and optional `name`) compatible with **`normalizeGeoid`** in `src/lib/district-geo.ts`.

### 3. Public schools (dots on zoom / “View details”)

**File:** `public/data/public-schools-by-geoid.json` — flat object keyed by padded **LEAID** / district GEOID: `"2200540": [ { id, name, lat, lng }, ... ]`.

**Regenerate:** `npm run geo:fetch-public-schools` (`scripts/fetch-la-public-schools.mjs` — NCES ArcGIS EDGE layer, LA filter).

To use your own pipeline:

1. Produce the same **JSON shape** (or extend `PublicSchool` in `src/types/public-school.ts` and update **`HomeExperience`** / **`LouisianaMap`** marker + tooltip code).
2. If **`LEAID` ≠ census GEOID** for some schools, add a **crosswalk** in the ingest script instead of relying on raw key equality (see linkage notes below).

---

## Linkage model (important for agents)

- **Polygon ↔ metrics row:** `Feature.properties.geoid` ↔ **`District.geoid`** (normalized to 7 digits).
- **School ↔ district display:** Schools are grouped by **`LEAID`** padded to 7 chars and looked up under the **selected district’s `geoid`**. That assumes **LEAID aligns with GEOID** for your districts; charter / special-case LEAs may not — widen with a crosswalk table or spatial point-in-polygon join in your ETL.

---

## Key source files

| Area | Files |
|------|--------|
| Home / static shell | `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css` |
| Map + schools | `src/components/LouisianaMap.tsx`, `src/components/HomeExperience.tsx`, `src/components/DistrictPanel.tsx`, `src/components/StreetMapOverlaySwitch.tsx` |
| District/geo helpers | `src/lib/district-geo.ts`, `src/lib/school-district-geo.ts`, `src/lib/districts.ts`, `src/lib/health-colors.ts` |
| Types | `src/types/district.ts`, `src/types/public-school.ts` |
| Data fetch scripts | `scripts/fetch-la-school-districts.mjs`, `scripts/fetch-la-public-schools.mjs`, `scripts/fetch-la-parishes.mjs` |

---

## npm scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Development server (`next dev` — Turbopack; use `next dev --webpack` locally if unstable). |
| `npm run build` | Production build (webpack + `NODE_OPTIONS` heap bump in script). |
| `npm run start` | Serve `.next` after build. |
| `npm run geo:fetch-school-districts` | Download LA UNSD polygons → GeoJSON + index. |
| `npm run geo:fetch-public-schools` | Download LA public schools from NCES EDGE → keyed JSON. |
| `npm run geo:fetch` | Parish fetch script (legacy / optional for this UX). |

---

## For coding agents

1. Prefer **`geoid`** normalization via `normalizeGeoid()` whenever comparing district IDs across JSON, GeoJSON, and NCES.  
2. Treat **`districts.json`** and **`public-schools-by-geoid.json`** as **replaceable artifacts** — the app logic keys off types in `src/types/*.ts` and loaders in `src/lib/districts.ts` + client fetches in `HomeExperience`.  
3. After schema changes to **`District`**, update **`DistrictPanel`**, **`district-geo`** fills, and any demo **`districts.json`** sample rows.  
4. Large assets live under **`public/`** — suitable for CDN deployment; **`next.config.ts`** sets cache headers for `/geo/*`.  

---

## License / data attribution

District boundaries: **U.S. Census TIGER/Line**. School locations: **NCES EDGE** (CCD-based). Respect NCES/Census terms of use when redistributing or refreshing data.
