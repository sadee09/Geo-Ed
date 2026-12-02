"use client";

import { useMemo } from "react";

import type { Bucket, District } from "@/types/district";
import type { PublicSchool } from "@/types/public-school";
import { TIER_BG, TIER_COLOR, TIER_LABEL, urgencyColor, urgencyLabel } from "@/lib/health-colors";
import { fmtJobs, fmtNum, fmtPct, fmtUsd } from "@/lib/format";
import ScoreReasoning from "@/components/ScoreReasoning";
import AccessGapChart from "@/components/AccessGapChart";
import BarrierInsights from "@/components/BarrierInsights";
import InfoTip from "@/components/InfoTip";

type Props = {
  district: District | null;
  schools: PublicSchool[];
  onClose: () => void;
  onSelectSchool?: (school: PublicSchool) => void;
};

/** Matches `OPP_THRESHOLD` in backend/scripts/build_master_school_dataset.py */
const OPP_THRESHOLD = 35;

const BUCKET_TITLE: Record<Bucket, string> = {
  BUILD_TRANSFORM: "Build / Transform",
  IMPROVE_EXISTING: "Improve Existing",
  EXPAND_ADAPT: "Expand / Adapt",
  MAINTAIN: "Maintain",
};

function bucketSubtitle(bucket: Bucket, opportunity: number | null): string {
  const showOpportunity = opportunity != null && opportunity >= OPP_THRESHOLD;

  switch (bucket) {
    case "BUILD_TRANSFORM":
      return showOpportunity
        ? "High need × high opportunity — new school or major redesign."
        : "High need — new school or major redesign.";
    case "IMPROVE_EXISTING":
      return "High need — urgent help for current schools.";
    case "EXPAND_ADAPT":
      return showOpportunity
        ? "Good schools, incoming jobs — add aligned programs."
        : "Good schools — strengthen current programs.";
    case "MAINTAIN":
      return "Healthy. Monitor annually.";
  }
}

function bucketLabel(district: District): { title: string; subtitle: string } | null {
  if (!district.bucket) return null;
  return {
    title: BUCKET_TITLE[district.bucket],
    subtitle: bucketSubtitle(district.bucket, district.scores.opportunity),
  };
}

export default function DistrictPanel({ district, schools, onClose, onSelectSchool }: Props) {
  if (!district) {
    return (
      <div className="hidden h-full flex-col gap-4 overflow-y-auto p-6 text-slate-600 lg:flex">
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6">
          <p className="text-sm font-medium text-slate-700">
            Select a district to explore.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Click any polygon on the map. The panel will show health metrics,
            intervention status, incoming investment, and the schools inside.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-800">Legend</h3>
          <ul className="mt-3 space-y-2 text-xs">
            {(
              ["critical", "high_need", "watch", "healthy"] as const
            ).map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-sm"
                  style={{ background: TIER_COLOR[t] }}
                />
                <span className="text-slate-700">{TIER_LABEL[t]}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Tiers are derived from CIR / UIR counts plus economic intersection
            score. Critical districts have failing schools AND major investment
            landing nearby.
          </p>
        </div>
      </div>
    );
  }

  const tierColor = TIER_COLOR[district.healthTier];
  const tierBg = TIER_BG[district.healthTier];
  const bucket = bucketLabel(district);

  const criticalSchools = useMemo(
    () => schools.filter((s) => s.interventionUrgency === "CRITICAL"),
    [schools]
  );
  const urgentSchools = useMemo(
    () => schools.filter((s) => s.interventionUrgency === "URGENT"),
    [schools]
  );
  const watchSchools = useMemo(
    () => schools.filter((s) => s.interventionUrgency === "WATCH"),
    [schools]
  );
  const otherSchools = useMemo(
    () => schools.filter((s) => !s.interventionUrgency),
    [schools]
  );

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-white">
      <header
        className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{ background: tierBg, color: tierColor }}
            >
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ background: tierColor }}
              />
              {TIER_LABEL[district.healthTier]}
            </div>
            <h2 className="mt-1.5 text-lg font-semibold text-slate-900">
              {district.name}
            </h2>
            <p className="text-xs text-slate-500">
              {district.parish ?? "Statewide"} ·{" "}
              {district.schoolCount}{" "}
              {district.schoolCount === 1 ? "school" : "schools"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
            aria-label="Close panel"
          >
            ✕
          </button>
        </div>
      </header>

      <div className="space-y-5 px-5 py-5">
        {/* AI summary if present */}
        {district.aiSummary && (
          <section className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
              AI Summary
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-800">
              {district.aiSummary}
            </p>
          </section>
        )}

        {/* Bucket call-out */}
        {bucket && (
          <section
            className="rounded-xl border p-4"
            style={{ background: tierBg, borderColor: tierColor + "40" }}
          >
            <p
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: tierColor }}
            >
              {bucket.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {bucket.subtitle}
            </p>
          </section>
        )}

        {/* Student barriers + ML insights — leads with "who is being failed" */}
        <AccessGapChart barriers={district.barriers} />
        <BarrierInsights district={district} />

        {/* Scores with reasoning */}
        {district.scoreFactors ? (
          <ScoreReasoning factors={district.scoreFactors} />
        ) : (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Scores (0–100)
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <ScoreCard label="Need" value={district.scores.need} />
              <ScoreCard label="Opportunity" value={district.scores.opportunity} />
              <ScoreCard label="Equity" value={district.scores.equity} />
              <ScoreCard
                label="Intersection"
                value={district.scores.intersection}
                accent
              />
            </div>
          </section>
        )}

        {/* Demographics context */}
        {district.scoreFactors?.demographics && (
          <section className="rounded-xl border border-slate-200 bg-white p-3">
            <h4 className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Parish context
            </h4>
            <div className="mt-1.5 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10px] text-slate-500">Population</p>
                <p className="text-sm font-semibold text-slate-900">
                  {district.scoreFactors.demographics.parishPopulation
                    ? district.scoreFactors.demographics.parishPopulation.toLocaleString()
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Median Income</p>
                <p className="text-sm font-semibold text-slate-900">
                  {district.scoreFactors.demographics.medianHouseholdIncome
                    ? "$" +
                      district.scoreFactors.demographics.medianHouseholdIncome.toLocaleString()
                    : "—"}
                </p>
              </div>
              <div>
                <div className="flex items-center justify-center gap-1">
                  <p className="text-[10px] text-slate-500">Poverty</p>
                  {district.scoreFactors.demographics.povertySource && (
                    <InfoTip
                      label="Poverty data source"
                      text={`Poverty: ${district.scoreFactors.demographics.povertySource}`}
                      align="end"
                    />
                  )}
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {fmtPct(district.scoreFactors.demographics.povertyRate, 1)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Intervention */}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            2025 Intervention Status
          </h3>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Stat
              label="CIR"
              value={district.sini.cir}
              tone="critical"
              hint="Comprehensive"
            />
            <Stat
              label="UIR"
              value={district.sini.uir}
              tone="high_need"
              hint="Urgent"
            />
            <Stat
              label="UIN"
              value={district.sini.uin}
              tone="watch"
              hint="Needed"
            />
          </div>
          {district.intervention.onTrackExit > 0 && (
            <p className="mt-2 text-[11px] text-emerald-700">
              {district.intervention.onTrackExit} on track to exit intervention in 2026.
            </p>
          )}
        </section>

        {/* LED */}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Incoming Economic Investment
          </h3>
          {district.led.totalInvestmentUsd > 0 ? (
            <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="text-2xl font-semibold text-slate-900">
                    {fmtUsd(district.led.totalInvestmentUsd)}
                  </p>
                  <p className="text-xs text-slate-600">
                    {fmtJobs(district.led.totalJobs)} projected jobs
                  </p>
                </div>
                {district.led.topCompany && (
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      Top project
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-slate-800">
                      {district.led.topCompany}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {fmtJobs(district.led.topCompanyJobs)} jobs
                    </p>
                  </div>
                )}
              </div>
              {district.led.sectors.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {district.led.sectors.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200"
                    >
                      {s.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              No major LED-announced investment landing in this parish yet.
            </p>
          )}
        </section>

        {/* BLS context */}
        {district.bls.unempRate != null && (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Labor Market (MSA)
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Stat
                label="Unemployment"
                value={fmtPct(district.bls.unempRate, 1)}
              />
              <Stat
                label="YoY change"
                value={
                  district.bls.unempYoyPct != null
                    ? `${district.bls.unempYoyPct > 0 ? "+" : ""}${fmtNum(
                        district.bls.unempYoyPct,
                        1
                      )}%`
                    : "—"
                }
                tone={
                  (district.bls.unempYoyPct ?? 0) <= 0 ? "healthy" : "high_need"
                }
              />
            </div>
          </section>
        )}

        {/* AI recommendations */}
        {district.aiRecommendations && district.aiRecommendations.length > 0 && (
          <section className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
              AI Recommendations
            </p>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-slate-800">
              {district.aiRecommendations.map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Schools list */}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Schools in this district
          </h3>
          <p className="mt-1 text-[11px] text-slate-500">
            {schools.length} with map locations. Sorted by intervention urgency.
          </p>
          <div className="mt-3 space-y-1.5">
            {[criticalSchools, urgentSchools, watchSchools, otherSchools]
              .flat()
              .map((s) => (
                <SchoolRow key={s.id} school={s} onClick={onSelectSchool ? () => onSelectSchool(s) : undefined} />
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function ScoreCard({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: number | null;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-3 ${
        accent
          ? "border-slate-300 bg-slate-50"
          : "border-slate-200 bg-white"
      }`}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className="mt-0.5 text-xl font-semibold text-slate-900">
        {value != null ? value.toFixed(1) : "—"}
      </p>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number | string;
  hint?: string;
  tone?: "critical" | "high_need" | "watch" | "healthy";
}) {
  const colorMap = {
    critical: "text-rose-600",
    high_need: "text-orange-600",
    watch: "text-amber-600",
    healthy: "text-emerald-600",
  } as const;
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p
        className={`mt-0.5 text-xl font-semibold ${
          tone ? colorMap[tone] : "text-slate-900"
        }`}
      >
        {value}
      </p>
      {hint && (
        <p className="text-[10px] text-slate-500">{hint}</p>
      )}
    </div>
  );
}

function SchoolRow({ school, onClick }: { school: PublicSchool; onClick?: () => void }) {
  const color = urgencyColor(school.interventionUrgency || "NONE");
  const grade = school.letterGrade;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`flex w-full items-start justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50${onClick ? " cursor-pointer" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">
          {school.name}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          {school.gradeConfig ?? "—"}
          {school.address ? ` · ${school.address}` : ""}
        </p>
      </div>
      <div className="ml-3 flex shrink-0 items-center gap-2">
        {grade && (
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded text-[11px] font-bold ${
              grade === "F" || grade === "D"
                ? "bg-rose-100 text-rose-700"
                : grade === "C"
                ? "bg-amber-100 text-amber-700"
                : "bg-emerald-100 text-emerald-700"
            }`}
            title={`Letter grade ${grade}`}
          >
            {grade}
          </span>
        )}
        {school.interventionUrgency && (
          <span
            className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
            style={{
              background: color + "22",
              color,
            }}
            title={school.sini?.label ?? urgencyLabel(school.interventionUrgency)}
          >
            {school.sini_short ?? urgencyLabel(school.interventionUrgency)}
          </span>
        )}
      </div>
    </Tag>
  );
}
