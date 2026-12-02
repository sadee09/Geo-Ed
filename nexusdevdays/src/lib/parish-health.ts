import type { ParishShape } from "@/lib/la-silhouette";
import type { District, HealthTier } from "@/types/district";

const TIER_RANK: Record<HealthTier, number> = {
  critical: 0,
  high_need: 1,
  watch: 2,
  healthy: 3,
};

/** District JSON parish labels that differ from silhouette names. */
const PARISH_ALIASES: Record<string, string> = {
  "St. John The Baptist": "St. John the Baptist",
  Desoto: "De Soto",
  Lasalle: "LaSalle",
};

export function normalizeParishName(name: string): string {
  return PARISH_ALIASES[name] ?? name;
}

/** Worst health tier among districts sharing a parish. */
export function buildParishHealthMap(
  districts: District[]
): Map<string, HealthTier> {
  const map = new Map<string, HealthTier>();
  for (const d of districts) {
    if (!d.parish || d.parish === "Statewide" || d.parish === "Unknown") continue;
    const key = normalizeParishName(d.parish);
    const cur = map.get(key);
    if (!cur || TIER_RANK[d.healthTier] < TIER_RANK[cur]) {
      map.set(key, d.healthTier);
    }
  }
  return map;
}

/** Southwest → northeast in projected SVG space (low cx − cy first). */
export function parishesSouthwestToNortheast(
  parishes: ParishShape[]
): ParishShape[] {
  return [...parishes].sort(
    (a, b) => a.cx - a.cy - (b.cx - b.cy)
  );
}
