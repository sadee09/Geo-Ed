import type { HealthTier } from "@/types/district";

export const TIER_COLOR: Record<HealthTier, string> = {
  critical: "#dc2626",
  high_need: "#ea580c",
  watch: "#f59e0b",
  healthy: "#16a34a",
};

export const TIER_BG: Record<HealthTier, string> = {
  critical: "rgba(220, 38, 38, 0.18)",
  high_need: "rgba(234, 88, 12, 0.16)",
  watch: "rgba(245, 158, 11, 0.16)",
  healthy: "rgba(22, 163, 74, 0.16)",
};

export const TIER_LABEL: Record<HealthTier, string> = {
  critical: "Critical",
  high_need: "High Need",
  watch: "Watch",
  healthy: "Healthy",
};

export const NO_DATA_COLOR = "#9ca3af";
export const NO_DATA_FILL = "rgba(156, 163, 175, 0.12)";

/**
 * UNIFIED performance scale — one red→green ramp used everywhere a value
 * means "worse ⟶ better" (SPS, need/equity/intersection scores, letter grades,
 * urgency). Standardizing on this kills the old confusion where SPS bars,
 * urgency pins, and grade badges each used their own thresholds.
 *
 * Input: a 0–100 "goodness" value (100 = best). Output: hex color.
 */
export const PERF_STOPS = [
  { from: 80, color: "#16a34a", label: "Strong" },
  { from: 60, color: "#22c55e", label: "Good" },
  { from: 45, color: "#f59e0b", label: "Watch" },
  { from: 30, color: "#ea580c", label: "At risk" },
  { from: 0, color: "#dc2626", label: "Critical" },
] as const;

export function performanceColor(goodness0to100: number | null | undefined): string {
  if (goodness0to100 == null || Number.isNaN(goodness0to100)) return NO_DATA_COLOR;
  for (const s of PERF_STOPS) if (goodness0to100 >= s.from) return s.color;
  return PERF_STOPS[PERF_STOPS.length - 1].color;
}

/**
 * SPS scale — the original red→green ramp (now explained by the legend). SPS is
 * the raw LDOE 0–150 School Performance Score; higher = better.
 */
export const SPS_STOPS = [
  { from: 90, color: "#16a34a", label: "Strong (90+)" },
  { from: 75, color: "#22c55e", label: "Good (75–90)" },
  { from: 60, color: "#f59e0b", label: "Watch (60–75)" },
  { from: 45, color: "#ea580c", label: "At risk (45–60)" },
  { from: 0, color: "#dc2626", label: "Critical (<45)" },
] as const;

export function spsColor(sps: number | null | undefined): string {
  if (sps == null) return NO_DATA_COLOR;
  for (const s of SPS_STOPS) if (sps >= s.from) return s.color;
  return SPS_STOPS[SPS_STOPS.length - 1].color;
}

/**
 * Letter-grade legend — the official LDOE meaning of A–F, with the SPS cutoffs
 * the state uses to assign each grade. Original red→green badge colors.
 */
export const GRADE_STOPS = [
  { grade: "A", color: "#16a34a", range: "SPS 90+", meaning: "Excellent" },
  { grade: "B", color: "#22c55e", range: "SPS 75–89", meaning: "Good" },
  { grade: "C", color: "#f59e0b", range: "SPS 60–74", meaning: "Fair" },
  { grade: "D", color: "#ea580c", range: "SPS 50–59", meaning: "Below standard" },
  { grade: "F", color: "#dc2626", range: "SPS < 50", meaning: "Failing" },
] as const;

/** Letter grade → color (matches the SPS/grade legend). */
export function gradeColor(grade: string | null | undefined): string {
  const g = GRADE_STOPS.find((s) => s.grade === (grade || "").toUpperCase());
  return g ? g.color : NO_DATA_COLOR;
}

export const URGENCY_COLOR: Record<string, string> = {
  CRITICAL: "#dc2626",
  URGENT: "#ea580c",
  WATCH: "#f59e0b",
  NONE: "#10b981",
};

export function urgencyColor(u: string | null | undefined): string {
  return URGENCY_COLOR[u || "NONE"] || URGENCY_COLOR.NONE;
}

/**
 * Display label for a school's urgency — uses the SAME vocabulary as the
 * district tiers (Critical / High Need / Watch / Healthy) so the school pins
 * and the district map speak one consistent language. The underlying data
 * values stay CRITICAL/URGENT/WATCH/NONE; only the shown text changes.
 */
export const URGENCY_LABEL: Record<string, string> = {
  CRITICAL: "Critical",
  URGENT: "High Need",
  WATCH: "Watch",
  NONE: "Healthy",
};

export function urgencyLabel(u: string | null | undefined): string {
  return URGENCY_LABEL[u || "NONE"] || URGENCY_LABEL.NONE;
}

/**
 * Barrier-index → color ramp. Higher index = darker red.
 * Used by the "Barriers" map view to show *where students face the most
 * stacked disadvantages*, independent of school performance.
 */
export function barrierColor(idx: number | null | undefined): string {
  if (idx == null) return NO_DATA_COLOR;
  // Five-stop ramp tuned against the observed distribution (median ≈21, max ≈90)
  if (idx >= 55) return "#7f1d1d"; // very high
  if (idx >= 40) return "#b91c1c"; // high
  if (idx >= 28) return "#ea580c"; // moderate
  if (idx >= 18) return "#f59e0b"; // low-mod
  return "#fde68a"; // low
}

export const BARRIER_TIER_LABEL: { color: string; label: string; from: number }[] = [
  { color: "#7f1d1d", label: "Very high (55+)", from: 55 },
  { color: "#b91c1c", label: "High (40–55)", from: 40 },
  { color: "#ea580c", label: "Moderate (28–40)", from: 28 },
  { color: "#f59e0b", label: "Low-mod (18–28)", from: 18 },
  { color: "#fde68a", label: "Low (<18)", from: 0 },
];
