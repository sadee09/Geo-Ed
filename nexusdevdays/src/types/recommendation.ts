export type RecommendationWhy = {
  label: string;
  value: string;
  weight: "primary" | "secondary" | "tertiary";
  evidence: string;
};

export type RecommendationFocusSchool = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  letterGrade: string | null;
  sps2025: number | null;
  urgency: string | null;
  siniShort: string | null;
  gradeConfig: string | null;
};

export type RecommendationInvestment = {
  company: string;
  investmentUsd: number | null;
  totalJobs: number | null;
  sector: string | null;
  sourceUrl: string | null;
  announcedDate: string | null;
  /** Precise site location from LED press releases (null if not geocoded). */
  lat: number | null;
  lng: number | null;
  locationName: string | null;
  geoPrecision: "address" | "site" | "city" | "parish" | "approximate" | null;
};

export type GapZoneSchool = {
  name: string;
  lat: number;
  lng: number;
  /** Straight-line km from the build site to this failing school. */
  distanceKm?: number;
  sps2025: number | null;
  letterGrade: string | null;
  siniShort: string | null;
};

export type GapZone = {
  id: string;
  /** Human-readable area, e.g. "Istrouma gap, East Baton Rouge". */
  name: string;
  /** The chosen build SITE (a coverage gap, not an existing school). */
  center: { lat: number; lng: number };
  /** Catchment service radius drawn around the site. */
  radiusKm: number;
  /** 0-100 suitability, normalized to the best site in the parish. */
  suitability: number;
  /** Per-criterion contributions from the weighted overlay. */
  criteria: {
    underserved: number;
    need: number;
    poverty: number;
    privateFlight: number;
  };
  /** Distance to the nearest adequate (SPS≥65) public school. */
  kmToNearestAdequateSchool: number;
  /** Distance to the nearest existing school of any kind. */
  kmToNearestSchool: number;
  failingSchoolCount: number;
  failingSchools: GapZoneSchool[];
  privateSchoolsNear: number;
  privateEnrollmentNear: number;
  /** Enrollment-weighted % white across nearby private schools (NCES PSS). */
  privateWhitePct: number | null;
  povertyRate: number | null;
  medianIncome: number | null;
  rationale: string;
};

export type PrivateContext = {
  parishPrivateSchools: number;
  parishPrivateEnrollment: number;
  privateWhitePct: number | null;
  privateNonwhitePct: number | null;
  childPovertyRate: number | null;
  medianIncome: number | null;
};

export type Recommendation = {
  id: string;
  districtId: string;
  districtName: string;
  districtGeoid: string | null;
  parish: string | null;
  centroid: { lat: number; lng: number };
  priorityScore: number;
  bucket: string | null;
  healthTier: string;
  headline: string;
  why: RecommendationWhy[];
  focusSchools: RecommendationFocusSchool[];
  focusSchoolCount: number;
  topInvestments: RecommendationInvestment[];
  recommendedType: string;
  programHint: string | null;
  scores: {
    need: number | null;
    opportunity: number | null;
    equity: number | null;
    intersection: number | null;
  };
  sini: { cir: number; uir: number; uin: number };
  led: { totalInvestmentUsd: number; totalJobs: number; topCompany: string | null };
  gapZones: GapZone[];
  privateContext: PrivateContext;
};

export interface RecommendationsPayload {
  meta?: {
    generatedAt?: string;
    methodology?: string;
    dataSources?: Record<string, string>;
  };
  recommendations: Recommendation[];
}
