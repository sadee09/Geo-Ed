"use client";

import type { PublicSchool } from "@/types/public-school";
import {
  barrierColor,
  gradeColor,
  performanceColor,
  spsColor,
  urgencyColor,
  urgencyLabel,
} from "@/lib/health-colors";
import ScoreReasoning from "@/components/ScoreReasoning";
import { SpsLegend, GradeLegend } from "@/components/SchoolLegend";
import { fmtPct } from "@/lib/format";

type Props = {
  school: PublicSchool;
  onClose: () => void;
  onBack?: () => void;
};

/* ───────────────────────── Shared header ───────────────────────── */

function SchoolHeader({
  school,
  side,
  onClose,
  onBack,
}: {
  school: PublicSchool;
  side: "gov" | "ours";
  onClose?: () => void;
  onBack?: () => void;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {side === "gov" ? "Official record · LDOE" : "Our analysis"}
          </span>
          <div className="mt-1 flex items-center gap-2">
            {/* Letter grade is government data — show it only on the gov side. */}
            {side === "gov" && school.letterGrade && (
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded text-xs font-bold text-white"
                style={{ background: gradeColor(school.letterGrade) }}
              >
                {school.letterGrade}
              </span>
            )}
            {/* On our side, lead with OUR rating — always shown, even when the
                school is Healthy (no intervention flag), mirroring the grade
                badge on the government side. */}
            {side === "ours" && (
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
                style={{ background: urgencyColor(school.interventionUrgency) }}
              >
                {urgencyLabel(school.interventionUrgency)}
              </span>
            )}
            {side === "gov" && school.sini_short && (
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
                style={{ background: urgencyColor(school.interventionUrgency) }}
              >
                {school.sini_short}
              </span>
            )}
          </div>
          <h2 className="mt-2 truncate text-base font-semibold text-slate-900">
            {school.name}
          </h2>
          <p className="truncate text-xs text-slate-500">{school.schoolSystem}</p>
        </div>
        {(onClose || onBack) && (
          <div className="flex shrink-0 items-center gap-1.5">
            {onBack && (
              <button
                onClick={onBack}
                className="rounded-full border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
                aria-label="Back to district"
              >
                ← District
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="rounded-full border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
                aria-label="Close"
              >
                ✕
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

/* ───────────── LEFT: Government record (LDOE / state / federal) ───────────── */

export function GovernmentRecordPanel({ school, onClose, onBack }: Props) {
  const trendYears = school.spsTrend ? Object.keys(school.spsTrend).sort() : [];

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-white">
      <SchoolHeader school={school} side="gov" onClose={onClose} onBack={onBack} />

      <div className="space-y-4 px-5 py-5">
        {/* Official scores */}
        <section className="grid grid-cols-3 gap-2">
          <Stat
            label="SPS 2025"
            value={school.sps2025 != null ? school.sps2025.toFixed(1) : "—"}
            valueColor={spsColor(school.sps2025)}
            sub="of 150"
          />
          <Stat
            label="Letter grade"
            value={school.letterGrade ?? "—"}
            valueColor={gradeColor(school.letterGrade)}
          />
          <Stat label="Grades" value={school.gradeConfig ?? "—"} small />
        </section>

        {/* SPS trend mini-chart — now on the unified ramp */}
        {trendYears.length >= 2 && (
          <section className="rounded-xl border border-slate-200 bg-white p-3">
            <h4 className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              SPS trend (state-reported)
            </h4>
            <div className="mt-2 flex items-end gap-2">
              {trendYears.map((y) => {
                const v = school.spsTrend?.[y];
                if (v == null) return null;
                const h = Math.max(8, Math.min(60, (v / 120) * 60));
                const isLatest = y === trendYears[trendYears.length - 1];
                return (
                  <div key={y} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] font-semibold tabular-nums text-slate-700">
                      {v.toFixed(1)}
                    </span>
                    <div
                      className="w-full rounded-t"
                      style={{
                        height: `${h}px`,
                        background: spsColor(v),
                        opacity: isLatest ? 1 : 0.55,
                      }}
                    />
                    <span className="text-[10px] text-slate-500">{y}</span>
                  </div>
                );
              })}
            </div>
            {/* SPS color key, then letter-grade legend, under the chart */}
            <div className="mt-3 space-y-2">
              <SpsLegend />
              <GradeLegend />
            </div>
          </section>
        )}

        {/* SINI / Intervention block (federal/state designation) */}
        {school.sini?.label && (
          <section
            className="rounded-xl border p-4"
            style={{
              background: urgencyColor(school.interventionUrgency) + "12",
              borderColor: urgencyColor(school.interventionUrgency) + "30",
            }}
          >
            <p
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: urgencyColor(school.interventionUrgency) }}
            >
              {school.sini.short ?? "Intervention"} · state designation
            </p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {school.sini.label}
            </p>
            {school.sini.equity_subgroups && (
              <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                <span className="font-medium">Flagged subgroups:</span>{" "}
                {school.sini.equity_subgroups}
              </p>
            )}
            {school.onTrackExit && (
              <p className="mt-1 text-[11px] font-medium text-emerald-700">
                On track to exit intervention in 2026.
              </p>
            )}
          </section>
        )}

        {/* Reported equity inputs */}
        {(school.frlPct != null || school.spedPct != null) && (
          <section className="rounded-xl border border-slate-200 bg-white p-3">
            <h4 className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Reported equity inputs (LDOE)
            </h4>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <div>
                <p className="text-[10px] text-slate-500">Free/Reduced Lunch</p>
                <p className="text-sm font-semibold text-slate-900">
                  {fmtPct(school.frlPct, 1)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Special Education</p>
                <p className="text-sm font-semibold text-slate-900">
                  {fmtPct(school.spedPct, 1)}
                </p>
              </div>
            </div>
          </section>
        )}

        {school.address && (
          <p className="text-[11px] text-slate-400">📍 {school.address}</p>
        )}
      </div>
    </div>
  );
}

/* ───────────── RIGHT: Our analysis (computed by this app) ───────────── */

export function OurAnalysisPanel({ school, onClose }: Props) {
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-white">
      <SchoolHeader school={school} side="ours" onClose={onClose} />

      <div className="space-y-5 px-5 py-5">
        {/* Scoring with reasoning */}
        {school.scoreFactors ? (
          <ScoreReasoning factors={school.scoreFactors} />
        ) : (
          school.scores && (
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Scores
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["need", "opportunity", "equity", "intersection"] as const).map(
                  (k) => (
                    <Stat
                      key={k}
                      label={k}
                      value={school.scores?.[k]?.toFixed(1) ?? "—"}
                      valueColor={
                        // need/equity/intersection: higher = worse, so invert
                        k === "opportunity"
                          ? performanceColor(school.scores?.[k] ?? null)
                          : performanceColor(
                              school.scores?.[k] != null
                                ? 100 - (school.scores[k] as number)
                                : null
                            )
                      }
                    />
                  )
                )}
              </div>
            </section>
          )
        )}

        {/* Barrier + ML insights */}
        {(school.barrierIndex != null ||
          school.improvementProbability != null ||
          school.clusterLabel) && (
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <header className="flex items-baseline justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Student-barrier read
              </h3>
              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                ML-derived
              </span>
            </header>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {school.barrierIndex != null && (
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">
                    Barrier Index
                  </p>
                  <p
                    className="mt-1 text-xl font-semibold"
                    style={{ color: barrierColor(school.barrierIndex) }}
                  >
                    {school.barrierIndex.toFixed(0)}
                    <span className="text-[10px] font-normal text-slate-500">
                      {" "}
                      / 100
                    </span>
                  </p>
                </div>
              )}
              {school.improvementProbability != null && (
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">
                    Likely to improve
                  </p>
                  <p
                    className="mt-1 text-xl font-semibold"
                    style={{
                      color: performanceColor(school.improvementProbability),
                    }}
                  >
                    {school.improvementProbability.toFixed(0)}%
                  </p>
                </div>
              )}
            </div>
            {school.clusterLabel && (
              <div className="mt-3 rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">
                  Archetype (K-means cluster)
                </p>
                <p className="mt-0.5 text-sm font-medium text-slate-800">
                  {school.clusterLabel}
                </p>
              </div>
            )}
            <p className="mt-2 text-[10px] italic leading-snug text-slate-400">
              Logistic regression trained on LDOE on-track-to-exit labels.
            </p>
          </section>
        )}

        {/* LED context */}
        {school.ledTopCompany && (
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Investment landing in this parish
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {school.ledTopCompany}
            </p>
            {(school.ledTotalJobs ?? 0) > 0 && (
              <p className="text-[11px] text-slate-600">
                {school.ledTotalJobs?.toLocaleString()} projected jobs in the
                parish
              </p>
            )}
            <p className="mt-1 text-[10px] italic text-slate-400">
              The parish-level economic signal feeds the school&apos;s
              Opportunity score directly.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}

/* Default: combined panel (back-compat for any single-column caller). */
export default function SchoolDetailPanel({ school, onClose, onBack }: Props) {
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <GovernmentRecordPanel school={school} onClose={onClose} onBack={onBack} />
      <OurAnalysisPanel school={school} onClose={onClose} />
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  small,
  valueColor,
}: {
  label: string;
  value: string;
  sub?: string;
  small?: boolean;
  valueColor?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p
        className={`mt-0.5 font-semibold ${small ? "text-xs" : "text-base"}`}
        style={{ color: valueColor ?? "#0f172a" }}
      >
        {value}
      </p>
      {sub && <p className="text-[10px] text-slate-500">{sub}</p>}
    </div>
  );
}
