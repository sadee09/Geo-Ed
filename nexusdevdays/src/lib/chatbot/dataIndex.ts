/**
 * Singleton in-memory data index for the chatbot.
 *
 * Loads every static JSON exactly once (parallel fetch), then builds fast
 * lookup maps for parish / district / school / investment queries.
 *
 * No network calls happen after the first `getDataIndex()` resolves —
 * subsequent calls hit the cached object directly.
 */
import Fuse from "fuse.js";

import type { District, DistrictsPayload } from "@/types/district";
import type { PublicSchool, SchoolsByGeoid } from "@/types/public-school";
import type {
  Recommendation,
  RecommendationsPayload,
} from "@/types/recommendation";

export type InvestmentRecord = {
  company: string;
  parish: string | null;
  sector: string | null;
  investmentUsd: number | null;
  directJobs: number | null;
  indirectJobs: number | null;
  constructionJobs: number | null;
  totalJobs: number | null;
  avgSalary: number | null;
  announcedDate: string | null;
  status: string | null;
  sourceUrl: string | null;
  notes: string | null;
};

export type DataIndex = {
  districts: District[];
  districtsById: Map<string, District>;
  districtsByGeoid: Map<string, District>;
  districtsByParish: Map<string, District[]>;
  districtsByNameLower: Map<string, District>;
  schoolsByGeoid: SchoolsByGeoid;
  allSchools: PublicSchool[];
  schoolsByParish: Map<string, PublicSchool[]>;
  recommendations: Recommendation[];
  recommendationsByDistrictId: Map<string, Recommendation>;
  recommendationsByParish: Map<string, Recommendation[]>;
  investments: InvestmentRecord[];
  investmentsByParish: Map<string, InvestmentRecord[]>;
  topCritical: (PublicSchool & {
    districtGeoid: string | null;
    districtId: string | null;
  })[];
  meta: DistrictsPayload["meta"] & {
    recsGeneratedAt?: string;
    recsMethodology?: string;
  };
  /** All parish names (canonical, original casing) present in the data. */
  parishNames: string[];
  /** Fuse instances for typo-tolerant fuzzy matching. */
  parishFuse: Fuse<string>;
  schoolFuse: Fuse<PublicSchool>;
  districtFuse: Fuse<District>;
};

let cache: DataIndex | null = null;
let inflight: Promise<DataIndex> | null = null;

function lc(s: string | null | undefined): string {
  return (s || "").toLowerCase().trim();
}

export async function getDataIndex(): Promise<DataIndex> {
  if (cache) return cache;
  if (inflight) return inflight;

  inflight = (async () => {
    const [
      districtsRaw,
      schoolsRaw,
      recsRaw,
      investmentsRaw,
      topRaw,
    ] = await Promise.all([
      fetch("/data/districts.json").then((r) => r.json()),
      fetch("/data/public-schools-by-geoid.json").then((r) => r.json()),
      fetch("/data/recommendations.json").then((r) => r.json()),
      fetch("/data/investments.json").then((r) => r.json()),
      fetch("/data/top-critical.json").then((r) => r.json()),
    ]);

    const districtsPayload = districtsRaw as DistrictsPayload;
    const districts = districtsPayload.districts;
    const schoolsByGeoid = schoolsRaw as SchoolsByGeoid;
    const recsPayload = recsRaw as RecommendationsPayload;
    const investments = (
      investmentsRaw as { investments: InvestmentRecord[] }
    ).investments;
    const topCritical = (topRaw as { schools: DataIndex["topCritical"] })
      .schools;

    const districtsById = new Map<string, District>();
    const districtsByGeoid = new Map<string, District>();
    const districtsByNameLower = new Map<string, District>();
    const districtsByParish = new Map<string, District[]>();
    for (const d of districts) {
      districtsById.set(d.id, d);
      if (d.geoid) districtsByGeoid.set(d.geoid, d);
      districtsByNameLower.set(lc(d.name), d);
      if (d.parish) {
        const list = districtsByParish.get(d.parish) || [];
        list.push(d);
        districtsByParish.set(d.parish, list);
      }
    }

    const allSchools: PublicSchool[] = [];
    const schoolsByParish = new Map<string, PublicSchool[]>();
    for (const list of Object.values(schoolsByGeoid)) {
      for (const s of list) {
        allSchools.push(s);
        const p = s.parish;
        if (p) {
          const arr = schoolsByParish.get(p) || [];
          arr.push(s);
          schoolsByParish.set(p, arr);
        }
      }
    }

    const recommendations = recsPayload.recommendations;
    const recommendationsByDistrictId = new Map<string, Recommendation>();
    const recommendationsByParish = new Map<string, Recommendation[]>();
    for (const r of recommendations) {
      recommendationsByDistrictId.set(r.districtId, r);
      if (r.parish) {
        const list = recommendationsByParish.get(r.parish) || [];
        list.push(r);
        recommendationsByParish.set(r.parish, list);
      }
    }

    const investmentsByParish = new Map<string, InvestmentRecord[]>();
    for (const inv of investments) {
      const p = inv.parish || "Unknown";
      const list = investmentsByParish.get(p) || [];
      list.push(inv);
      investmentsByParish.set(p, list);
    }

    const parishNames = Array.from(
      new Set(
        districts
          .map((d) => d.parish)
          .filter((p): p is string => !!p && p !== "Statewide" && p !== "Unknown")
      )
    ).sort();

    const parishFuse = new Fuse(parishNames, {
      threshold: 0.4,
      isCaseSensitive: false,
    });
    const schoolFuse = new Fuse(allSchools, {
      keys: ["name", "schoolSystem"],
      threshold: 0.35,
      includeScore: true,
      isCaseSensitive: false,
    });
    const districtFuse = new Fuse(districts, {
      keys: ["name", "parish"],
      threshold: 0.35,
      includeScore: true,
      isCaseSensitive: false,
    });

    cache = {
      districts,
      districtsById,
      districtsByGeoid,
      districtsByParish,
      districtsByNameLower,
      schoolsByGeoid,
      allSchools,
      schoolsByParish,
      recommendations,
      recommendationsByDistrictId,
      recommendationsByParish,
      investments,
      investmentsByParish,
      topCritical,
      meta: {
        ...(districtsPayload.meta || {}),
        recsGeneratedAt: recsPayload.meta?.generatedAt,
        recsMethodology: recsPayload.meta?.methodology,
      },
      parishNames,
      parishFuse,
      schoolFuse,
      districtFuse,
    };

    return cache;
  })();

  return inflight;
}

// ── Fuzzy entity matching ────────────────────────────────────────────────────

/**
 * Find a parish by user-typed substring.
 *   "richland" → "Richland"
 *   "EBR" / "east baton rouge" → "East Baton Rouge"
 */
export function matchParish(ix: DataIndex, query: string): string | null {
  const q = lc(query);
  if (!q) return null;
  const aliases: Record<string, string> = {
    ebr: "East Baton Rouge",
    "east bat": "East Baton Rouge",
    nola: "Orleans",
    "n.o.": "Orleans",
    "new orleans": "Orleans",
    bton: "East Baton Rouge",
    "baton rouge": "East Baton Rouge",
    "lake charles": "Calcasieu",
    shreveport: "Caddo",
    bossier: "Bossier",
    monroe: "Ouachita",
  };
  for (const [alias, parish] of Object.entries(aliases)) {
    if (q.includes(alias)) return parish;
  }
  // Exact / contains match against canonical names
  for (const p of ix.parishNames) {
    if (lc(p) === q || lc(p) === q.replace(/ parish$/, "")) return p;
  }
  for (const p of ix.parishNames) {
    if (q.includes(lc(p)) || lc(p).includes(q)) return p;
  }
  // Last resort: fuzzy match — catches typos ("richlnd" → "Richland")
  const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
  for (const t of tokens) {
    const hit = ix.parishFuse.search(t)[0];
    if (hit) return hit.item;
  }
  return null;
}

/** Extract all parish names found anywhere in the query — for 3-way compares. */
export function matchParishes(ix: DataIndex, query: string): string[] {
  const text = lc(query);
  const found = new Set<string>();
  for (const p of ix.parishNames) {
    if (text.includes(lc(p))) found.add(p);
  }
  // Also split on "and" / "vs" / "," and try each
  const parts = text.split(/\s+(?:and|vs\.?|versus|,)\s+/);
  for (const part of parts) {
    const m = matchParish(ix, part);
    if (m) found.add(m);
  }
  return [...found];
}

export function matchDistrict(
  ix: DataIndex,
  query: string
): District | null {
  const q = lc(query);
  if (!q) return null;
  // Direct id slug
  if (ix.districtsById.has(q)) return ix.districtsById.get(q)!;
  // Name match
  for (const [name, d] of ix.districtsByNameLower) {
    if (name === q || name === q + " parish") return d;
  }
  for (const [name, d] of ix.districtsByNameLower) {
    if (name.includes(q) || q.includes(name)) return d;
  }
  // Match by parish — return the parish school district
  const parish = matchParish(ix, q);
  if (parish) {
    const list = ix.districtsByParish.get(parish);
    if (list && list.length) {
      return (
        list.find((d) => d.name.toLowerCase().includes("parish")) || list[0]
      );
    }
  }
  return null;
}

/** Fuzzy school name match. Returns up to N best matches. */
export function matchSchools(
  ix: DataIndex,
  query: string,
  limit = 5
): PublicSchool[] {
  const q = lc(query);
  if (!q || q.length < 3) return [];
  const tokens = q.split(/\s+/).filter(Boolean);

  const scored: { s: PublicSchool; score: number }[] = [];
  for (const s of ix.allSchools) {
    const name = lc(s.name);
    let score = 0;
    if (name === q) score += 1000;
    if (name.includes(q)) score += 500;
    for (const t of tokens) {
      if (name.includes(t)) score += t.length;
    }
    if (score > 0) scored.push({ s, score });
  }
  // Fuse fallback: catches typos and word reorderings
  if (scored.length < limit) {
    const fuseHits = ix.schoolFuse.search(q, { limit: limit * 2 });
    for (const hit of fuseHits) {
      if (!scored.find((x) => x.s.id === hit.item.id)) {
        scored.push({ s: hit.item, score: 200 * (1 - (hit.score ?? 0.5)) });
      }
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.s);
}

// ── Barrier / subgroup / trend helpers ───────────────────────────────────────

type SubgroupKey =
  | "Economically Disadvantaged"
  | "Students with Disabilities"
  | "English Learner"
  | "Black or African American"
  | "Hispanic/Latino"
  | "Homeless";

const SUBGROUP_ALIASES: { keys: SubgroupKey[]; aliases: string[] }[] = [
  {
    keys: ["Economically Disadvantaged"],
    aliases: ["econ", "economic", "poverty", "poor", "low income", "low-income"],
  },
  {
    keys: ["Students with Disabilities"],
    aliases: ["sped", "special ed", "disabilit", "iep", "swd"],
  },
  {
    keys: ["English Learner"],
    aliases: ["english learner", "ell", "esl", "lep", "non-english"],
  },
  {
    keys: ["Black or African American"],
    aliases: ["black", "african american", "african-american"],
  },
  {
    keys: ["Hispanic/Latino"],
    aliases: ["hispanic", "latino", "latina", "latinx"],
  },
  {
    keys: ["Homeless"],
    aliases: ["homeless", "housing", "unhoused"],
  },
];

export function detectSubgroup(query: string): SubgroupKey | null {
  const q = lc(query);
  for (const row of SUBGROUP_ALIASES) {
    if (row.aliases.some((a) => q.includes(a))) return row.keys[0];
  }
  return null;
}

/** Districts ranked by their share of schools flagging a given subgroup. */
export function districtsBySubgroupShare(
  ix: DataIndex,
  subgroup: SubgroupKey,
  n = 10
): { district: District; count: number; pct: number }[] {
  const rows = ix.districts
    .filter((d) => d.barriers && d.barriers.schoolsTotal > 0)
    .map((d) => ({
      district: d,
      count: d.barriers!.subgroupFlagCounts[subgroup] ?? 0,
      pct:
        ((d.barriers!.subgroupFlagCounts[subgroup] ?? 0) /
          d.barriers!.schoolsTotal) *
        100,
    }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.pct - a.pct);
  return rows.slice(0, n);
}

/** Districts ranked by avg barrier index — highest barriers first. */
export function districtsByBarrierIndex(
  ix: DataIndex,
  n = 10
): { district: District; idx: number }[] {
  return ix.districts
    .filter((d) => d.barriers?.avgBarrierIndex != null)
    .map((d) => ({ district: d, idx: d.barriers!.avgBarrierIndex! }))
    .sort((a, b) => b.idx - a.idx)
    .slice(0, n);
}

/** Districts most/least likely to recover — based on ML improvement probability. */
export function districtsByImprovement(
  ix: DataIndex,
  direction: "best" | "worst",
  n = 10
): { district: District; prob: number }[] {
  const rows = ix.districts
    .filter((d) => d.ml?.avgImprovementProbability != null)
    .map((d) => ({ district: d, prob: d.ml!.avgImprovementProbability! }));
  rows.sort((a, b) =>
    direction === "best" ? b.prob - a.prob : a.prob - b.prob
  );
  return rows.slice(0, n);
}

export function topRecommendations(
  ix: DataIndex,
  n = 5,
  filterParish?: string | null
): Recommendation[] {
  const list = filterParish
    ? ix.recommendationsByParish.get(filterParish) || []
    : ix.recommendations;
  return list.slice(0, n);
}

/** Total CIR / URGENT counts statewide for headline stats. */
export function statewideStats(ix: DataIndex) {
  let cir = 0,
    uir = 0,
    uin = 0,
    schools = ix.allSchools.length,
    criticalSchools = 0,
    urgentSchools = 0,
    totalInvestment = 0,
    totalJobs = 0;
  for (const d of ix.districts) {
    cir += d.sini.cir;
    uir += d.sini.uir;
    uin += d.sini.uin;
    criticalSchools += d.intervention.critical;
    urgentSchools += d.intervention.urgent;
  }
  for (const inv of ix.investments) {
    totalInvestment += inv.investmentUsd ?? 0;
    totalJobs += inv.totalJobs ?? 0;
  }
  return {
    cir,
    uir,
    uin,
    schools,
    criticalSchools,
    urgentSchools,
    totalInvestment,
    totalJobs,
    districts: ix.districts.filter((d) => d.geoid).length,
    parishes: ix.parishNames.length,
    investments: ix.investments.length,
  };
}
