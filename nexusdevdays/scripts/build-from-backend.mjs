/**
 * Transforms backend/data/processed/frontend_dataset.json
 * into the shape consumed by the Next.js app:
 *   public/data/districts.json
 *   public/data/public-schools-by-geoid.json
 *
 * Joins LDOE `school_system` → Census 7-digit GEOID using
 * public/data/school-district-index.json + a few manual overrides
 * for LDOE naming quirks.
 */

import { readFile, writeFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { buildGapZones } from "./gap-zones.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

const BACKEND_PATH = path.join(root, "public/data/backend_dataset.json");
const INDEX_PATH = path.join(root, "public/data/school-district-index.json");
const CENSUS_PATH = path.join(root, "public/data/_census.json");
const DISTRICTS_OUT = path.join(root, "public/data/districts.json");
const SCHOOLS_OUT = path.join(root, "public/data/public-schools-by-geoid.json");
const TOP_CRITICAL_OUT = path.join(root, "public/data/top-critical.json");
const STATEWIDE_OUT = path.join(root, "public/data/statewide.json");
const INVESTMENTS_OUT = path.join(root, "public/data/investments.json");
const RECOMMENDATIONS_OUT = path.join(root, "public/data/recommendations.json");
const INVEST_GEO_PATH = path.join(__dirname, "investment-geo.json");
const PRIVATE_SCHOOLS_PATH = path.join(root, "public/data/private-schools.json");

// Precise site coordinates per investment ("company|parish"), loaded in main().
let INVEST_GEO = {};
// NCES private-school data, loaded in main(): { byParish, schools }.
let PRIVATE = { byParish: {}, schools: [] };
let PRIVATE_BY_PARISH_SCHOOLS = {}; // parish -> [private schools]

// Map LDOE school_system → Census district name (in the GEOID index)
const MANUAL_NAME_MAP = {
  // Parish school boards — LDOE drops the "School District"
  "Acadia Parish": "Acadia Parish School District",
  "Allen Parish": "Allen Parish School District",
  "Ascension Parish": "Ascension Parish School District",
  "Assumption Parish": "Assumption Parish School District",
  "Avoyelles Parish": "Avoyelles Parish School District",
  "Beauregard Parish": "Beauregard Parish School District",
  "Bienville Parish": "Bienville Parish School District",
  "Bossier Parish": "Bossier Parish School District",
  "Caddo Parish": "Caddo Parish School District",
  "Calcasieu Parish": "Calcasieu Parish School District",
  "Caldwell Parish": "Caldwell Parish School District",
  "Cameron Parish": "Cameron Parish School District",
  "Catahoula Parish": "Catahoula Parish School District",
  "Claiborne Parish": "Claiborne Parish School District",
  "Concordia Parish": "Concordia Parish School District",
  "Desoto Parish": "De Soto Parish School District",
  "De Soto Parish": "De Soto Parish School District",
  "East Baton Rouge Parish": "East Baton Rouge Parish School District",
  "East Carroll Parish": "East Carroll Parish School District",
  "East Feliciana Parish": "East Feliciana Parish School District",
  "Evangeline Parish": "Evangeline Parish School District",
  "Franklin Parish": "Franklin Parish School District",
  "Grant Parish": "Grant Parish School District",
  "Iberia Parish": "Iberia Parish School District",
  "Iberville Parish": "Iberville Parish School District",
  "Jackson Parish": "Jackson Parish School District",
  "Jefferson Davis Parish": "Jefferson Davis Parish School District",
  "Jefferson Parish": "Jefferson Parish School District",
  "Lafayette Parish": "Lafayette Parish School District",
  "Lafourche Parish": "Lafourche Parish School District",
  "Lasalle Parish": "La Salle Parish School District",
  "LaSalle Parish": "La Salle Parish School District",
  "La Salle Parish": "La Salle Parish School District",
  "Lincoln Parish": "Lincoln Parish School District",
  "Livingston Parish": "Livingston Parish School District",
  "Madison Parish": "Madison Parish School District",
  "Morehouse Parish": "Morehouse Parish School District",
  "Natchitoches Parish": "Natchitoches Parish School District",
  "Orleans Parish": "Orleans Parish School District",
  "Ouachita Parish": "Ouachita Parish School District",
  "Plaquemines Parish": "Plaquemines Parish School District",
  "Pointe Coupee Parish": "Pointe Coupee Parish School District",
  "Rapides Parish": "Rapides Parish School District",
  "Red River Parish": "Red River Parish School District",
  "Richland Parish": "Richland Parish School District",
  "Sabine Parish": "Sabine Parish School District",
  "St. Bernard Parish": "St. Bernard Parish School District",
  "St. Charles Parish": "St. Charles Parish School District",
  "St. Helena Parish": "St. Helena Parish School District",
  "St. James Parish": "St. James Parish School District",
  "St. John The Baptist Parish": "St. John the Baptist Parish School District",
  "St. John the Baptist Parish": "St. John the Baptist Parish School District",
  "St. Landry Parish": "St. Landry Parish School District",
  "St. Martin Parish": "St. Martin Parish School District",
  "St. Mary Parish": "St. Mary Parish School District",
  "St. Tammany Parish": "St. Tammany Parish School District",
  "Tangipahoa Parish": "Tangipahoa Parish School District",
  "Tensas Parish": "Tensas Parish School District",
  "Terrebonne Parish": "Terrebonne Parish School District",
  "Union Parish": "Union Parish School District",
  "Vermilion Parish": "Vermilion Parish School District",
  "Vernon Parish": "Vernon Parish School District",
  "Washington Parish": "Washington Parish School District",
  "Webster Parish": "Webster Parish School District",
  "West Baton Rouge Parish": "West Baton Rouge Parish School District",
  "West Carroll Parish": "West Carroll Parish School District",
  "West Feliciana Parish": "West Feliciana Parish School District",
  "Winn Parish": "Winn Parish School District",
  // City districts
  "City of Baker School District": "Baker City School District",
  "City of Bogalusa School District": "Bogalusa City School District",
  "City of Monroe School District": "Monroe City School District",
  "Central Community School District": "Central Community School District",
  "Zachary Community School District": "Zachary Community School District",
};

// Slugify a name into a stable id for React
function slug(name) {
  return name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function tierFor(d) {
  // Backend health_tier: CRITICAL | HIGH_NEED | WATCH | HEALTHY
  // Frontend health_tier: critical | high_need | watch | healthy
  const m = (d.health_tier || "").toLowerCase();
  if (m === "critical") return "critical";
  if (m === "high_need") return "high_need";
  if (m === "watch") return "watch";
  return "healthy";
}

// Compute average + count of a numeric field across schools.
function avgOf(schools, key) {
  const vals = schools
    .map((s) => Number(s[key]))
    .filter((v) => Number.isFinite(v));
  if (!vals.length) return { value: null, count: 0 };
  const v = vals.reduce((a, b) => a + b, 0) / vals.length;
  return { value: Math.round(v * 10) / 10, count: vals.length };
}

function spsTrendDirection(schools) {
  // Compare 2025 SPS to 2022 SPS across schools that have both.
  let deltas = [];
  for (const s of schools) {
    const trend = s.sps_trend || {};
    const start = Number(trend["2022"] ?? trend["2023"]);
    const end = Number(s.sps_2025 ?? trend["2025"]);
    if (Number.isFinite(start) && Number.isFinite(end)) {
      deltas.push(end - start);
    }
  }
  if (!deltas.length) return { direction: "unknown", avgChange: null, n: 0 };
  const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  return {
    direction: avg > 0.5 ? "improving" : avg < -0.5 ? "declining" : "flat",
    avgChange: Math.round(avg * 10) / 10,
    n: deltas.length,
  };
}

function gradeMix(schools) {
  const out = {};
  for (const s of schools) {
    const g = s.letter_grade_2025;
    if (!g) continue;
    out[g] = (out[g] || 0) + 1;
  }
  return out;
}

function buildScoreFactors(district, schoolsInDistrict, censusByParish) {
  const parish = district.parish || null;
  const censusRow = parish ? censusByParish[parish] : null;
  const povertyRate = censusRow?.poverty_rate ?? null;
  const povertySource = censusRow?.poverty_rate_source ?? null;
  const medianIncome = censusRow?.median_household_income ?? null;
  const totalPop = censusRow?.total_population ?? null;

  const avgSps = avgOf(schoolsInDistrict, "sps_2025");
  const avgFrl = avgOf(schoolsInDistrict, "frl_pct");
  const avgSped = avgOf(schoolsInDistrict, "sped_pct");
  const trend = spsTrendDirection(schoolsInDistrict);
  const grades = gradeMix(schoolsInDistrict);
  const failingCount =
    (grades.F || 0) + (grades.D || 0);

  // Count of schools with one or more flagged equity subgroups
  let equitySubgroupSchools = 0;
  let totalEquitySubgroupFlags = 0;
  for (const s of schoolsInDistrict) {
    const n = Number(s?.sini?.equity_subgroups
      ? String(s.sini.equity_subgroups).split(",").filter(Boolean).length
      : 0);
    if (n > 0) equitySubgroupSchools += 1;
    totalEquitySubgroupFlags += n;
  }

  const score = district.scores || {};
  const interv = district.intervention || {};
  const sini = district.sini || {};
  const led = district.led || {};
  const bls = district.bls || {};

  // SINI need-score boost: CIR=+15, UIR=+8, UIN=+4, on_track=-5 (per school)
  const sumSiniBoost =
    (sini.cir || 0) * 15 +
    (sini.uir || 0) * 8 +
    (sini.uin || 0) * 4 -
    (interv.onTrackExit || 0) * 5;

  return {
    need: {
      score: score.need,
      formula: "50% SPS + 30% poverty + 20% trend, + SINI severity boost",
      factors: [
        {
          label: "Avg School Performance Score (2025)",
          value: avgSps.value,
          unit: "SPS",
          weight: 0.50,
          context: avgSps.value != null
            ? `${avgSps.count} schools · lower SPS → higher need`
            : "No SPS data",
        },
        {
          label: "Parish poverty",
          value: povertyRate,
          unit: "%",
          weight: 0.30,
          context: povertySource ?? "from Census / CHR",
        },
        {
          label: "SPS trend (2022 → 2025)",
          value: trend.avgChange,
          unit: trend.avgChange != null ? "pts" : null,
          weight: 0.20,
          context:
            trend.direction === "declining"
              ? `Declining across ${trend.n} schools — increases need`
              : trend.direction === "improving"
              ? `Improving across ${trend.n} schools — reduces need`
              : trend.direction === "flat"
              ? `Flat across ${trend.n} schools`
              : "Not enough years to trend",
        },
      ],
      booster: {
        label: "State intervention boost",
        boost: sumSiniBoost,
        context: `${sini.cir || 0} CIR ×15, ${sini.uir || 0} UIR ×8, ${sini.uin || 0} UIN ×4` +
          (interv.onTrackExit
            ? `, −${interv.onTrackExit * 5} for ${interv.onTrackExit} on-track-to-exit`
            : ""),
      },
      grades,
      failingCount,
    },

    opportunity: {
      score: score.opportunity,
      formula: "60% LED jobs in parish + 40% BLS unemployment trend",
      factors: [
        {
          label: "Projected jobs (LED announcements)",
          value: led.totalJobs,
          unit: "jobs",
          weight: 0.60,
          context: led.topCompany
            ? `Top: ${led.topCompany} (${(led.topCompanyJobs || 0).toLocaleString()} jobs)`
            : "No major LED-announced investment landing here",
        },
        {
          label: "MSA unemployment trend",
          value: bls.unempYoyPct,
          unit: bls.unempYoyPct != null ? "% YoY" : null,
          weight: 0.40,
          context:
            bls.unempRate != null
              ? `Current rate ${bls.unempRate.toFixed(1)}% · ${
                  (bls.unempYoyPct ?? 0) <= 0
                    ? "falling unemployment is positive"
                    : "rising unemployment reduces opportunity"
                }`
              : "No BLS data",
        },
      ],
    },

    equity: {
      score: score.equity,
      formula: "50% FRL% + 30% poverty + 20% SPED%, + SINI equity subgroup boost",
      factors: [
        {
          label: "Avg Free/Reduced Lunch %",
          value: avgFrl.value,
          unit: "%",
          weight: 0.50,
          context:
            avgFrl.count > 0
              ? `${avgFrl.count} schools reporting (RSD-eligible)`
              : "No FRL data — score uses parish poverty as fallback",
        },
        {
          label: "Parish poverty",
          value: povertyRate,
          unit: "%",
          weight: 0.30,
          context: povertySource ?? "from Census / CHR",
        },
        {
          label: "Avg Special Education %",
          value: avgSped.value,
          unit: "%",
          weight: 0.20,
          context:
            avgSped.count > 0
              ? `${avgSped.count} schools reporting`
              : "No SPED data — score uses default",
        },
      ],
      booster: {
        label: "Equity subgroup boost",
        boost: Math.min(totalEquitySubgroupFlags * 3, 15),
        context: `${equitySubgroupSchools} schools flagged with equity subgroups (${totalEquitySubgroupFlags} total flags)`,
      },
    },

    intersection: {
      score: score.intersection,
      formula: "need × opportunity / 100",
      derivation:
        score.need != null && score.opportunity != null
          ? `${score.need.toFixed(1)} × ${score.opportunity.toFixed(
              1
            )} / 100 = ${score.intersection?.toFixed(1)}`
          : null,
      context:
        "Strict — both axes must be high for this to be high. " +
        "It flags failing schools sitting in the path of major investment.",
    },

    demographics: {
      parishPopulation: totalPop,
      medianHouseholdIncome: medianIncome,
      povertyRate,
      povertySource,
    },
  };
}

function buildDistrictRow(d, geoidByName) {
  const censusName = MANUAL_NAME_MAP[d.district_name] || d.tiger_match || null;
  const geoid = censusName ? geoidByName.get(censusName) : null;

  const score = d.scores || {};
  const led = d.led || {};
  const interv = d.intervention || {};
  const sini = d.sini || {};
  const bls = d.bls || {};

  // Display health score: 100 - intersection_score (or a blend)
  // We invert intersection because high intersection = high urgency = LOW health.
  const intersection = Number(score.intersection ?? 0);
  const need = Number(score.need ?? 0);
  // Health score: 100 - weighted(need, intersection). Higher = healthier.
  const healthScore = Math.max(
    0,
    Math.min(100, Math.round(100 - need * 0.6 - intersection * 0.4))
  );

  return {
    id: slug(d.district_name),
    geoid,
    censusName,
    name: d.district_name,
    parish: d.parish || null,
    isStatewide: !!d.is_statewide,
    schoolCount: d.school_count || 0,
    healthScore,
    healthTier: tierFor(d),
    bucket: d.bucket || null,
    scores: {
      need: score.need ?? null,
      opportunity: score.opportunity ?? null,
      equity: score.equity ?? null,
      intersection: score.intersection ?? null,
    },
    intervention: {
      critical: interv.critical || 0,
      urgent: interv.urgent || 0,
      watch: interv.watch || 0,
      onTrackExit: interv.on_track_exit || 0,
    },
    sini: {
      cir: sini.cir || 0,
      uir: sini.uir || 0,
      uin: sini.uin || 0,
    },
    led: {
      totalInvestmentUsd: led.total_investment_usd || 0,
      totalJobs: led.total_jobs || 0,
      topCompany: led.top_company || null,
      topCompanyJobs: led.top_company_jobs || 0,
      sectors: led.sectors || [],
    },
    bls: {
      unempRate: bls.unemp_rate ?? null,
      unempYoyPct: bls.unemp_yoy_pct ?? null,
    },
    barriers: d.barriers
      ? {
          avgBarrierIndex: d.barriers.avg_barrier_index ?? null,
          subgroupFlagCounts: d.barriers.subgroup_flag_counts || {},
          schoolsWithAnyFlag: d.barriers.schools_with_any_flag || 0,
          schoolsTotal: d.barriers.schools_total || 0,
        }
      : undefined,
    ml: d.ml
      ? {
          dominantCluster: d.ml.dominant_cluster ?? null,
          clusterDistribution: d.ml.cluster_distribution || {},
          avgImprovementProbability: d.ml.avg_improvement_probability ?? null,
        }
      : undefined,
    aiSummary: d.ai_summary || null,
    aiRecommendations: d.ai_recommendations || null,
  };
}

function buildSchoolScoreFactors(s, censusRow, parishLed, parishBlsYoy, parishBlsRate) {
  const sps = Number(s.sps_2025 ?? NaN);
  const trend = s.sps_trend || {};
  const start = Number(trend["2022"] ?? trend["2023"]);
  const end = Number(s.sps_2025 ?? trend["2025"]);
  const trendChange =
    Number.isFinite(start) && Number.isFinite(end)
      ? Math.round((end - start) * 10) / 10
      : null;

  const povertyRate = censusRow?.poverty_rate ?? null;
  const povertySource = censusRow?.poverty_rate_source ?? null;

  // SINI severity boost per school: CIR=+15, UIR=+8, UIN=+4, on-track=-5
  const siniShort =
    s.sini?.short || s.sini?.worst_short || null;
  const siniBoostMap = { CIR: 15, UIR: 8, UIN: 4 };
  let siniBoost = siniShort ? siniBoostMap[siniShort] || 0 : 0;
  if (s.sini?.on_track_exit) siniBoost -= 5;

  const equitySubgroupCount = s.sini?.equity_subgroups
    ? String(s.sini.equity_subgroups).split(",").filter(Boolean).length
    : 0;
  const equityBoost = Math.min(equitySubgroupCount * 3, 15);

  const scores = s.scores || {};

  return {
    need: {
      score: scores.need ?? null,
      formula: "50% SPS + 30% poverty + 20% trend, + SINI boost",
      factors: [
        {
          label: "School Performance Score (2025)",
          value: Number.isFinite(sps) ? sps : null,
          unit: "SPS",
          weight: 0.50,
          context: Number.isFinite(sps)
            ? `Letter grade ${s.letter_grade_2025 ?? "—"} · lower SPS → higher need`
            : "No 2025 SPS reported",
        },
        {
          label: "Parish poverty",
          value: povertyRate,
          unit: "%",
          weight: 0.30,
          context: povertySource ?? "from Census / CHR",
        },
        {
          label: "SPS trend (2022 → 2025)",
          value: trendChange,
          unit: trendChange != null ? "pts" : null,
          weight: 0.20,
          context:
            trendChange == null
              ? "Not enough years to trend"
              : trendChange < -0.5
              ? "Declining — increases need"
              : trendChange > 0.5
              ? "Improving — reduces need"
              : "Flat",
        },
      ],
      booster: siniShort
        ? {
            label: "State intervention (SINI) boost",
            boost: siniBoost,
            context:
              `${s.sini.label || siniShort}` +
              (s.sini?.on_track_exit
                ? " · on track to exit in 2026 (−5)"
                : ""),
          }
        : undefined,
    },

    opportunity: {
      score: scores.opportunity ?? null,
      formula: "60% LED jobs in parish + 40% BLS unemployment trend",
      factors: [
        {
          label: "Projected jobs (LED — parish-wide)",
          value: parishLed?.total_projected_jobs ?? s.led_total_jobs ?? 0,
          unit: "jobs",
          weight: 0.60,
          context:
            (parishLed?.investments?.[0]?.company || s.led_top_company)
              ? `Top: ${parishLed?.investments?.[0]?.company || s.led_top_company}`
              : "No major LED-announced investment landing in this parish",
        },
        {
          label: "MSA unemployment trend",
          value: parishBlsYoy,
          unit: parishBlsYoy != null ? "% YoY" : null,
          weight: 0.40,
          context:
            parishBlsRate != null
              ? `Current rate ${parishBlsRate.toFixed(1)}% · ${
                  (parishBlsYoy ?? 0) <= 0
                    ? "falling unemployment is positive"
                    : "rising unemployment reduces opportunity"
                }`
              : "No BLS data",
        },
      ],
    },

    equity: {
      score: scores.equity ?? null,
      formula: "50% FRL% + 30% poverty + 20% SPED%, + equity subgroup boost",
      factors: [
        {
          label: "Free/Reduced Lunch %",
          value: s.frl_pct ?? null,
          unit: "%",
          weight: 0.50,
          context:
            s.frl_pct != null
              ? "Higher FRL → more underserved students"
              : "Not reported for this school (RSD-eligible only) — uses default",
        },
        {
          label: "Parish poverty",
          value: povertyRate,
          unit: "%",
          weight: 0.30,
          context: povertySource ?? "from Census / CHR",
        },
        {
          label: "Special Education %",
          value: s.sped_pct ?? null,
          unit: "%",
          weight: 0.20,
          context:
            s.sped_pct != null
              ? "Higher SPED → often under-resourced populations"
              : "Not reported — uses default",
        },
      ],
      booster:
        equitySubgroupCount > 0
          ? {
              label: "Equity subgroup boost",
              boost: equityBoost,
              context: `${equitySubgroupCount} subgroup${
                equitySubgroupCount === 1 ? "" : "s"
              } flagged: ${s.sini?.equity_subgroups || ""}`,
            }
          : undefined,
    },

    intersection: {
      score: scores.intersection ?? null,
      formula: "need × opportunity / 100",
      derivation:
        scores.need != null && scores.opportunity != null
          ? `${scores.need.toFixed(1)} × ${scores.opportunity.toFixed(
              1
            )} / 100 = ${scores.intersection?.toFixed(1) ?? "—"}`
          : null,
      context:
        "Strict — high only when failing schools sit in the path of major investment.",
    },
  };
}

function buildSchool(s, censusByParish, parishLedMap, parishBlsMap) {
  const censusRow = censusByParish[s.parish];
  const parishLed = parishLedMap[s.parish];
  const bls = parishBlsMap[s.parish] || {};

  return {
    id: s.site_code,
    name: s.name,
    lat: s.latitude,
    lng: s.longitude,
    parish: s.parish || null,
    schoolSystem: s.school_system,
    sps2025: s.sps_2025 ?? null,
    letterGrade: s.letter_grade_2025 || null,
    spsTrend: s.sps_trend || {},
    interventionUrgency: s.intervention_urgency || null,
    sini: s.sini || null,
    scores: s.scores || null,
    bucket: s.bucket || null,
    address: s.address || null,
    gradeConfig: s.grade_config || null,
    sini_short: s.sini?.short || s.sini?.worst_short || null,
    onTrackExit: s.sini?.on_track_exit || false,
    ledTopCompany: s.led_top_company || null,
    ledTotalJobs: s.led_total_jobs || 0,
    frlPct: s.frl_pct ?? null,
    spedPct: s.sped_pct ?? null,
    clusterId: s.cluster_id ?? null,
    clusterLabel: s.cluster_label ?? null,
    barrierIndex: s.barrier_index ?? null,
    improvementProbability: s.improvement_probability ?? null,
    scoreFactors: buildSchoolScoreFactors(
      s,
      censusRow,
      parishLed,
      bls.unemp_yoy_pct ?? null,
      bls.unemp_rate ?? null
    ),
  };
}

// ── Recommendations: where to open new schools ────────────────────────────
//
// We rank districts by intersection score (high need × high opportunity).
// For each top candidate, we find the geographic centroid of its failing
// schools (CIR + URGENT) — that becomes a suggested service area for a new
// or transformed school. The reasoning carries the actual data points so a
// stakeholder can see why this spot was flagged, not just that it was.
function buildRecommendations(
  districtsRows,
  schoolsByDistrict,
  backend,
  parishLedMap,
  censusByParish
) {
  const eligible = districtsRows
    .filter((d) => d.geoid && (d.scores.intersection ?? 0) >= 10)
    .sort(
      (a, b) =>
        (b.scores.intersection ?? 0) - (a.scores.intersection ?? 0)
    );

  const recs = [];

  for (const d of eligible) {
    const allSchools = (schoolsByDistrict[d.geoid] || []).filter(
      (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)
    );
    const failing = allSchools.filter(
      (s) =>
        s.interventionUrgency === "CRITICAL" ||
        s.interventionUrgency === "URGENT"
    );

    // Centroid of failing schools (or any failing F/D schools if no SINI)
    const focusSchools = failing.length
      ? failing
      : allSchools.filter(
          (s) => s.letterGrade === "F" || s.letterGrade === "D"
        );

    if (!focusSchools.length) continue;

    const centroid = {
      lat:
        focusSchools.reduce((a, b) => a + b.lat, 0) / focusSchools.length,
      lng:
        focusSchools.reduce((a, b) => a + b.lng, 0) / focusSchools.length,
    };

    // Priority: intersection (50%) + count of CIR schools (25%) + LED jobs (25%)
    const cirCount = d.sini.cir;
    const ledJobs = d.led.totalJobs;
    const priority = Math.round(
      (d.scores.intersection ?? 0) * 0.5 +
        Math.min(cirCount * 10, 30) +
        Math.min((ledJobs / 5000) * 20, 25)
    );

    const parishLed = parishLedMap[d.parish] || { investments: [] };
    const topInvestments = (parishLed.investments || []).slice(0, 3).map((inv) => {
      const site = INVEST_GEO[`${inv.company}|${inv.parish}`] || null;
      return {
        company: inv.company,
        investmentUsd: inv.investment_usd,
        totalJobs: inv.total_projected_jobs,
        sector: inv.sector,
        sourceUrl: inv.source_url,
        announcedDate: inv.announced_date,
        // Precise site location from opportunitylouisiana.gov press releases.
        lat: site?.lat ?? null,
        lng: site?.lng ?? null,
        locationName: site?.locationName ?? null,
        geoPrecision: site?.geoPrecision ?? null,
      };
    });

    const headline = buildHeadline(d, topInvestments, focusSchools.length);

    const why = [];

    if (d.sini.cir > 0) {
      why.push({
        label: "Failing schools (CIR)",
        value: `${d.sini.cir} school${d.sini.cir === 1 ? "" : "s"}`,
        weight: "primary",
        evidence:
          "LDOE 2025 'Comprehensive Intervention Required' — 3+ years of D/F or grad rate < 67%.",
      });
    }
    if (d.sini.uir > 0) {
      why.push({
        label: "Urgent intervention required (UIR)",
        value: `${d.sini.uir}`,
        weight: "secondary",
        evidence:
          "LDOE 2025 subgroup F for 2 consecutive years OR suspension rate 3× national avg.",
      });
    }
    if (ledJobs > 0) {
      why.push({
        label: "Incoming investment",
        value: `${ledJobs.toLocaleString()} projected jobs`,
        weight: "primary",
        evidence: topInvestments.length
          ? `Verified LED press releases: ${topInvestments
              .map((i) => i.company)
              .join(", ")}.`
          : "From LED Major Investments database.",
      });
    }
    if (d.led.totalInvestmentUsd > 0) {
      why.push({
        label: "Capital investment landing",
        value:
          d.led.totalInvestmentUsd >= 1e9
            ? `$${(d.led.totalInvestmentUsd / 1e9).toFixed(1)}B`
            : `$${(d.led.totalInvestmentUsd / 1e6).toFixed(0)}M`,
        weight: "primary",
        evidence: `Sum of announced project values in ${d.parish} Parish.`,
      });
    }
    if (
      d.scoreFactors?.demographics?.povertyRate != null &&
      d.scoreFactors.demographics.povertyRate >= 25
    ) {
      why.push({
        label: "High parish poverty",
        value: `${d.scoreFactors.demographics.povertyRate.toFixed(1)}%`,
        weight: "secondary",
        evidence:
          d.scoreFactors.demographics.povertySource ||
          "from Census / County Health Rankings",
      });
    }
    if (d.bls.unempYoyPct != null && d.bls.unempYoyPct <= 0) {
      why.push({
        label: "Labor market tightening",
        value: `${d.bls.unempYoyPct > 0 ? "+" : ""}${d.bls.unempYoyPct.toFixed(
          1
        )}% YoY unemp.`,
        weight: "tertiary",
        evidence: "BLS LAUS — MSA-level seasonally adjusted unemployment.",
      });
    }

    // Type recommendation based on the failing schools' grade configs
    const gradeConfigs = focusSchools.map((s) => s.gradeConfig || "");
    const recommendedType = recommendSchoolType(gradeConfigs);

    // Suggested program: hint from top LED sector
    const topSector =
      topInvestments[0]?.sector?.replace(/_/g, " ") ||
      d.led.sectors[0]?.replace(/_/g, " ") ||
      null;

    // --- Where IN the parish to build (suitability-grid siting) ------------
    // Score a candidate grid by coverage gap (distance to an adequate school),
    // need, poverty, and private-flight — penalizing sites that sit on top of
    // an existing school — to pick logical build sites, not school centroids.
    const parishCensus = (censusByParish && censusByParish[d.parish]) || {};
    const parishPrivate = PRIVATE_BY_PARISH_SCHOOLS[d.parish] || [];
    const gapZones = buildGapZones({
      allSchools: allSchools.map((s) => ({
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        sps2025: s.sps2025,
        letterGrade: s.letterGrade,
        interventionUrgency: s.interventionUrgency,
      })),
      failingSchools: focusSchools.map((s) => ({
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        address: s.address,
        sps2025: s.sps2025,
        letterGrade: s.letterGrade,
        siniShort: s.sini_short,
        interventionUrgency: s.interventionUrgency,
      })),
      privateSchools: parishPrivate,
      parishCensus,
      parish: d.parish || d.name,
    });

    const parishPrivAgg = PRIVATE.byParish?.[d.parish] || {};
    const privateContext = {
      parishPrivateSchools: parishPrivate.length,
      parishPrivateEnrollment: parishPrivate.reduce(
        (a, b) => a + (b.enrollment || 0),
        0
      ),
      // Enrollment-weighted private-school race mix for the parish (NCES PSS).
      privateWhitePct: parishPrivAgg.privateWhitePct ?? null,
      privateNonwhitePct: parishPrivAgg.privateNonwhitePct ?? null,
      childPovertyRate: parishCensus.child_poverty_rate ?? null,
      medianIncome: parishCensus.median_household_income ?? null,
    };

    recs.push({
      id: `rec-${d.id}`,
      districtId: d.id,
      districtName: d.name,
      districtGeoid: d.geoid,
      parish: d.parish,
      centroid,
      priorityScore: priority,
      bucket: d.bucket,
      healthTier: d.healthTier,
      headline,
      why,
      focusSchools: focusSchools.slice(0, 6).map((s) => ({
        id: s.id,
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        letterGrade: s.letterGrade,
        sps2025: s.sps2025,
        urgency: s.interventionUrgency,
        siniShort: s.sini_short,
        gradeConfig: s.gradeConfig,
      })),
      focusSchoolCount: focusSchools.length,
      topInvestments,
      recommendedType,
      programHint: topSector
        ? `Align CTE pathways and dual-enrollment with ${topSector} sector demand.`
        : null,
      scores: d.scores,
      sini: d.sini,
      led: d.led,
      gapZones,
      privateContext,
    });
  }

  recs.sort((a, b) => b.priorityScore - a.priorityScore);
  return recs;
}

function buildHeadline(district, topInvestments, focusN) {
  const top = topInvestments[0];
  const investStr =
    top?.investmentUsd >= 1e9
      ? `$${(top.investmentUsd / 1e9).toFixed(1)}B ${top.company}`
      : top?.company || null;
  if (district.sini.cir > 0 && investStr) {
    return `${district.sini.cir} failing school${
      district.sini.cir === 1 ? "" : "s"
    } in the path of ${investStr}`;
  }
  if (district.sini.cir > 0) {
    return `${district.sini.cir} failing schools in ${district.parish} Parish — needs new capacity or major redesign`;
  }
  if (investStr) {
    return `${investStr} is landing here — anticipated demand for new aligned-program schools`;
  }
  return `${focusN} underperforming schools cluster here — consider redesign or replacement`;
}

function recommendSchoolType(gradeConfigs) {
  const text = gradeConfigs.join(" ").toLowerCase();
  const hasElem = /pk|k|1|2|3|4|5/.test(text) && !/9|10|11|12/.test(text);
  const hasHigh = /9|10|11|12/.test(text);
  const hasMiddle = /6|7|8/.test(text);
  if (hasHigh && !hasElem) return "High School (with CTE pathways)";
  if (hasMiddle && !hasHigh) return "Middle School";
  if (hasElem) return "Elementary or PK–8 Combination";
  return "K–12 Combination";
}

async function main() {
  console.log("Loading backend dataset…");
  const backend = JSON.parse(await readFile(BACKEND_PATH, "utf8"));
  const index = JSON.parse(await readFile(INDEX_PATH, "utf8"));
  const census = JSON.parse(await readFile(CENSUS_PATH, "utf8"));
  const censusByParish = census.parishes || {};
  INVEST_GEO = JSON.parse(await readFile(INVEST_GEO_PATH, "utf8")).sites || {};
  PRIVATE = JSON.parse(await readFile(PRIVATE_SCHOOLS_PATH, "utf8"));
  PRIVATE_BY_PARISH_SCHOOLS = (PRIVATE.schools || []).reduce((acc, s) => {
    if (!s.parish) return acc;
    (acc[s.parish] = acc[s.parish] || []).push(s);
    return acc;
  }, {});
  console.log(
    `Loaded ${PRIVATE.schools?.length || 0} private schools (NCES PSS)`
  );

  // Parish lookups for per-school enrichment
  const parishLedMap = backend.led_investments_full
    ? backend.led_investments_full.reduce((acc, inv) => {
        const p = inv.parish;
        if (!p) return acc;
        if (!acc[p]) acc[p] = { total_projected_jobs: 0, investments: [] };
        acc[p].total_projected_jobs += inv.total_projected_jobs || 0;
        acc[p].investments.push(inv);
        return acc;
      }, {})
    : {};
  // Sort each parish's investments by jobs desc
  for (const p of Object.keys(parishLedMap)) {
    parishLedMap[p].investments.sort(
      (a, b) => (b.total_projected_jobs || 0) - (a.total_projected_jobs || 0)
    );
  }

  // BLS per-parish from district records (every school in a parish shares the same MSA)
  const parishBlsMap = {};
  for (const d of backend.districts) {
    if (!d.parish || parishBlsMap[d.parish]) continue;
    if (d.bls && (d.bls.unemp_rate != null || d.bls.unemp_yoy_pct != null)) {
      parishBlsMap[d.parish] = {
        unemp_rate: d.bls.unemp_rate ?? null,
        unemp_yoy_pct: d.bls.unemp_yoy_pct ?? null,
      };
    }
  }

  const geoidByName = new Map(
    index.districts.map((d) => [d.name, String(d.geoid).padStart(7, "0")])
  );

  console.log(`  ${backend.districts.length} backend districts`);
  console.log(`  ${index.districts.length} TIGER districts (GEOIDs)`);

  // Build districts with geoid + score factors
  const districts = backend.districts.map((d) => {
    const row = buildDistrictRow(d, geoidByName);
    const schoolsForDist = backend.schools_by_district[d.district_name] || [];
    row.scoreFactors = buildScoreFactors(row, schoolsForDist, censusByParish);
    return row;
  });
  const matched = districts.filter((d) => d.geoid);
  const unmatched = districts.filter((d) => !d.geoid);
  console.log(`  Matched: ${matched.length} / ${districts.length}`);
  if (unmatched.length) {
    console.log(`  Unmatched (will appear as statewide / non-geographic):`);
    unmatched.slice(0, 20).forEach((d) =>
      console.log(`    - ${d.name}  (parish=${d.parish}, statewide=${d.isStatewide})`)
    );
    if (unmatched.length > 20) console.log(`    … ${unmatched.length - 20} more`);
  }

  // Schools keyed by geoid
  const schoolsByGeoid = {};
  for (const district of districts) {
    if (!district.geoid) continue;
    const schools = backend.schools_by_district[district.name] || [];
    schoolsByGeoid[district.geoid] = schools
      .filter((s) => s.latitude && s.longitude)
      .map((s) => buildSchool(s, censusByParish, parishLedMap, parishBlsMap));
  }

  // Top-critical schools enriched with district geoid for navigation
  const topCritical = backend.top_critical_schools.map((s) => {
    const dist = districts.find((d) => d.name === s.school_system);
    return {
      ...buildSchool(s, censusByParish, parishLedMap, parishBlsMap),
      districtGeoid: dist?.geoid || null,
      districtId: dist?.id || null,
    };
  });

  // Statewide schools (no polygon)
  const statewide = backend.statewide_schools.map((s) =>
    buildSchool(s, censusByParish, parishLedMap, parishBlsMap)
  );

  // Investments — pass through with cleaner field names + precise site geo
  const investments = (backend.led_investments_full || []).map((inv) => {
    const site = INVEST_GEO[`${inv.company}|${inv.parish}`] || null;
    return {
    company: inv.company,
    parish: inv.parish,
    sector: inv.sector,
    investmentUsd: inv.investment_usd,
    directJobs: inv.direct_jobs,
    indirectJobs: inv.indirect_jobs,
    constructionJobs: inv.construction_jobs,
    totalJobs: inv.total_projected_jobs,
    avgSalary: inv.avg_salary,
    announcedDate: inv.announced_date,
    status: inv.status,
    sourceUrl: inv.source_url,
    notes: inv.notes,
    lat: site?.lat ?? null,
    lng: site?.lng ?? null,
    locationName: site?.locationName ?? null,
    geoPrecision: site?.geoPrecision ?? null,
  };
  });

  // Write all output files
  await writeFile(
    DISTRICTS_OUT,
    JSON.stringify(
      {
        meta: {
          generatedAt: new Date().toISOString(),
          sources: backend.meta?.sources,
          counts: {
            districts: districts.length,
            matched: matched.length,
            unmatched: unmatched.length,
            schools: Object.values(schoolsByGeoid).reduce(
              (a, b) => a + b.length,
              0
            ),
          },
          scoringNotes: backend.meta?.scoring_notes,
        },
        districts,
      },
      null,
      2
    )
  );
  console.log(`Wrote: ${path.relative(root, DISTRICTS_OUT)}`);

  await writeFile(SCHOOLS_OUT, JSON.stringify(schoolsByGeoid, null, 2));
  console.log(`Wrote: ${path.relative(root, SCHOOLS_OUT)}`);

  await writeFile(TOP_CRITICAL_OUT, JSON.stringify({ schools: topCritical }, null, 2));
  console.log(`Wrote: ${path.relative(root, TOP_CRITICAL_OUT)}`);

  await writeFile(STATEWIDE_OUT, JSON.stringify({ schools: statewide }, null, 2));
  console.log(`Wrote: ${path.relative(root, STATEWIDE_OUT)}`);

  await writeFile(INVESTMENTS_OUT, JSON.stringify({ investments }, null, 2));
  console.log(`Wrote: ${path.relative(root, INVESTMENTS_OUT)}`);

  const recommendations = buildRecommendations(
    districts,
    schoolsByGeoid,
    backend,
    parishLedMap,
    censusByParish
  );
  await writeFile(
    RECOMMENDATIONS_OUT,
    JSON.stringify(
      {
        meta: {
          generatedAt: new Date().toISOString(),
          methodology:
            "Districts ranked by intersection score (need × opportunity / 100). " +
            "Centroid = geographic mean of CIR + URGENT schools (or D/F-rated schools if no SINI). " +
            "Priority = 0.5·intersection + min(10·CIR, 30) + min(jobs/250, 25).",
          dataSources: backend.meta?.sources || {},
        },
        recommendations,
      },
      null,
      2
    )
  );
  console.log(`Wrote: ${path.relative(root, RECOMMENDATIONS_OUT)} (${recommendations.length} recommendations)`);

  console.log("\nSummary:");
  console.log(`  Districts in JSON: ${districts.length}`);
  console.log(`  With GEOID match: ${matched.length}`);
  console.log(`  Total school points: ${Object.values(schoolsByGeoid).reduce((a, b) => a + b.length, 0)}`);
  console.log(`  Top critical: ${topCritical.length}`);
  console.log(`  Statewide schools: ${statewide.length}`);
  console.log(`  LED investments: ${investments.length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
