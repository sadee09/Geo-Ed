import type { FeatureCollection, Polygon, MultiPolygon } from "geojson";
import type { PublicSchool, SchoolsByGeoid } from "@/types/public-school";

export type DistrictFeatureProps = {
  geoid: string;
  name: string;
  lsad?: string;
  aland?: number;
};

export type DistrictGeoJson = FeatureCollection<
  Polygon | MultiPolygon,
  DistrictFeatureProps
>;

let geoCache: DistrictGeoJson | null = null;
let schoolsCache: SchoolsByGeoid | null = null;

export async function fetchSchoolDistrictGeo(): Promise<DistrictGeoJson> {
  if (geoCache) return geoCache;
  const res = await fetch("/geo/la-school-districts.geojson");
  if (!res.ok) throw new Error("Failed to fetch district geojson");
  geoCache = (await res.json()) as DistrictGeoJson;
  return geoCache;
}

export async function fetchPublicSchoolsByGeoid(): Promise<SchoolsByGeoid> {
  if (schoolsCache) return schoolsCache;
  const res = await fetch("/data/public-schools-by-geoid.json");
  if (!res.ok) throw new Error("Failed to fetch schools-by-geoid");
  schoolsCache = (await res.json()) as SchoolsByGeoid;
  return schoolsCache;
}

export function schoolsForDistrict(
  byGeoid: SchoolsByGeoid,
  geoid: string | null
): PublicSchool[] {
  if (!geoid) return [];
  return byGeoid[geoid] ?? [];
}
