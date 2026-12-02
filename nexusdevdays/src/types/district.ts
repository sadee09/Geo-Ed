export type HealthTier = "critical" | "high_need" | "watch" | "healthy";

export type Bucket =
  | "BUILD_TRANSFORM"
  | "IMPROVE_EXISTING"
  | "EXPAND_ADAPT"
  | "MAINTAIN";

export interface DistrictScores {
  need: number | null;
  opportunity: number | null;
  equity: number | null;
  intersection: number | null;
}

export interface DistrictIntervention {
  critical: number;
  urgent: number;
  watch: number;
  onTrackExit: number;
}

export interface DistrictSini {
  cir: number;
  uir: number;
  uin: number;
}

export interface DistrictLed {
  totalInvestmentUsd: number;
  totalJobs: number;
  topCompany: string | null;
  topCompanyJobs: number;
  sectors: string[];
}

export interface DistrictBls {
  unempRate: number | null;
  unempYoyPct: number | null;
}

export interface ScoreFactor {
  label: string;
  value: number | null;
  unit: string | null;
  weight: number;
  context: string;
}

export interface ScoreBooster {
  label: string;
  boost: number | null;
  context: string;
}

export interface ScoreBreakdown {
  score: number | null;
  formula: string;
  factors: ScoreFactor[];
  booster?: ScoreBooster;
  grades?: Record<string, number>;
  failingCount?: number;
}

export interface IntersectionBreakdown {
  score: number | null;
  formula: string;
  derivation: string | null;
  context: string;
}

export interface ScoreFactors {
  need: ScoreBreakdown;
  opportunity: ScoreBreakdown;
  equity: ScoreBreakdown;
  intersection: IntersectionBreakdown;
  demographics: {
    parishPopulation: number | null;
    medianHouseholdIncome: number | null;
    povertyRate: number | null;
    povertySource: string | null;
  };
}

export interface DistrictBarriers {
  /** Equal-weighted 0–100 index of poverty + subgroup stack-up. Higher = more barriers. */
  avgBarrierIndex: number | null;
  /** Count of schools in the district flagged for each equity subgroup. */
  subgroupFlagCounts: {
    "Economically Disadvantaged": number;
    "Students with Disabilities": number;
    "English Learner": number;
    "Black or African American": number;
    "Hispanic/Latino": number;
    Homeless: number;
  };
  /** Schools with at least one equity-subgroup flag. */
  schoolsWithAnyFlag: number;
  schoolsTotal: number;
}

export interface DistrictMl {
  /** Most common K-means cluster label across schools in the district. */
  dominantCluster: string | null;
  /** All clusters represented in the district → count. */
  clusterDistribution: Record<string, number>;
  /** Average logistic-regression improvement probability (0–100) across SINI schools. */
  avgImprovementProbability: number | null;
}

export interface District {
  id: string;
  geoid: string | null;
  censusName: string | null;
  name: string;
  parish: string | null;
  isStatewide: boolean;
  schoolCount: number;
  healthScore: number;
  healthTier: HealthTier;
  bucket: Bucket | null;
  scores: DistrictScores;
  intervention: DistrictIntervention;
  sini: DistrictSini;
  led: DistrictLed;
  bls: DistrictBls;
  barriers?: DistrictBarriers;
  ml?: DistrictMl;
  aiSummary: string | null;
  aiRecommendations: string[] | null;
  scoreFactors?: ScoreFactors;
}

export interface DistrictsPayload {
  meta?: {
    generatedAt?: string;
    sources?: Record<string, string>;
    counts?: Record<string, number>;
    scoringNotes?: Record<string, string>;
  };
  districts: District[];
}
