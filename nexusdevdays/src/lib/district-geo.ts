import type { District } from "@/types/district";

export function normalizeGeoid(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // 7-digit Census unified school district GEOID
  return s.padStart(7, "0");
}

export function buildDistrictByGeoid(
  districts: District[]
): Map<string, District> {
  const m = new Map<string, District>();
  for (const d of districts) {
    if (!d.geoid) continue;
    m.set(normalizeGeoid(d.geoid)!, d);
  }
  return m;
}
