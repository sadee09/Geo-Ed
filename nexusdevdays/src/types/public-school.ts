export type InterventionUrgency = "CRITICAL" | "URGENT" | "WATCH" | null;

export interface SchoolSini {
  label?: string | null;
  short?: string | null;
  worst_short?: string | null;
  subgroup_count?: number | null;
  equity_subgroups?: string | null;
  on_track_exit?: boolean | null;
}

export interface SchoolScores {
  need: number | null;
  opportunity: number | null;
  equity: number | null;
  intersection: number | null;
}

import type { ScoreFactors } from "@/types/district";

export interface PublicSchool {
  id: string;
  name: string;
  lat: number;
  lng: number;
  parish?: string | null;
  schoolSystem: string;
  sps2025: number | null;
  letterGrade: string | null;
  spsTrend?: Record<string, number>;
  interventionUrgency: InterventionUrgency;
  sini: SchoolSini | null;
  scores: SchoolScores | null;
  bucket: string | null;
  address: string | null;
  gradeConfig: string | null;
  sini_short?: string | null;
  onTrackExit?: boolean;
  ledTopCompany?: string | null;
  ledTotalJobs?: number;
  frlPct?: number | null;
  spedPct?: number | null;
  scoreFactors?: ScoreFactors;
  districtGeoid?: string | null;
  districtId?: string | null;
  /** ML K-means cluster index (0–4). */
  clusterId?: number | null;
  /** Human-readable cluster label (e.g. "High-poverty · Black-majority-flagged"). */
  clusterLabel?: string | null;
  /** 0–100 barrier index — higher means more barriers stacking against students. */
  barrierIndex?: number | null;
  /** 0–100 logistic-regression probability of being on-track-to-exit intervention. */
  improvementProbability?: number | null;
}

export type SchoolsByGeoid = Record<string, PublicSchool[]>;
