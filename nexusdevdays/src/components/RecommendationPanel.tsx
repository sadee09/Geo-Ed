"use client";

import { useEffect, useState } from "react";

import type { Recommendation } from "@/types/recommendation";
import { fmtUsd } from "@/lib/format";

type Props = {
  rec: Recommendation | null;
  onClose: () => void;
  /** Build site currently emphasized on the map. */
  activeZoneId?: string | null;
  /** Point at (hover/focus) a build site so the map highlights it. */
  onZoneHover?: (id: string | null) => void;
};

const WEIGHT_BADGE = {
  primary: "bg-rose-100 text-rose-700",
  secondary: "bg-amber-100 text-amber-700",
  tertiary: "bg-slate-100 text-slate-600",
};

const scoreColor = (score: number) =>
  score >= 60 ? "#dc2626" : score >= 40 ? "#ea580c" : score >= 25 ? "#f59e0b" : "#0ea5e9";

type TabKey = "where" | "signal" | "evidence";

export default function RecommendationPanel({
  rec,
  onClose,
  activeZoneId,
  onZoneHover,
}: Props) {
  const [tab, setTab] = useState<TabKey>("where");

  // Reset to the first tab whenever a new recommendation is opened so the
  // investor always lands on the headline "where to build" answer.
  useEffect(() => {
    setTab("where");
  }, [rec?.id]);

  if (!rec) {
    return (
      <div className="hidden h-full flex-col gap-4 overflow-y-auto p-6 text-slate-600 lg:flex">
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6">
          <p className="text-sm font-medium text-slate-700">
            Select a recommendation
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Each numbered pin is a candidate location for a new or transformed
            school. Click it to see the data behind the recommendation.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-800">Methodology</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Parishes are ranked by{" "}
            <b>0.5 · intersection + 10 · CIR schools + 0.005 · projected jobs</b>.
            Then, inside each parish, a <b>GIS suitability grid</b> scores
            candidate sites by coverage gap (distance to an adequate school),
            need, child poverty, and private-school flight — penalizing sites on
            top of existing schools — to pinpoint <em>where</em> a new public
            school is most needed, not just which parish.
          </p>
          <ul className="mt-3 space-y-1.5 text-xs">
            {[
              { c: "bg-rose-600", l: "Priority 60+" },
              { c: "bg-orange-600", l: "Priority 40–59" },
              { c: "bg-amber-500", l: "Priority 25–39" },
              { c: "bg-sky-500", l: "Priority < 25" },
            ].map((r) => (
              <li key={r.l} className="flex items-center gap-2">
                <span className={`inline-block h-3 w-3 rounded-full ${r.c}`} />
                {r.l}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  const bestZone = rec.gapZones[0] ?? null;
  const hasSignal =
    !!rec.privateContext && rec.privateContext.parishPrivateSchools > 0;

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "where", label: "Where to build", count: rec.gapZones.length || undefined },
    ...(hasSignal ? [{ key: "signal" as const, label: "The signal" }] : []),
    { key: "evidence", label: "Evidence" },
  ];

  // Guard against pointing at a hidden tab (e.g. signal tab absent).
  const activeTab = tabs.some((t) => t.key === tab) ? tab : "where";

  return (
    <div className="flex h-full flex-col bg-white">
      {/* ===== Always-visible summary — the answer at a glance ===== */}
      <header className="border-b border-slate-200 px-5 pb-4 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="inline-flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl text-sm font-bold text-white"
              style={{ background: scoreColor(rec.priorityScore) }}
            >
              {rec.priorityScore}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Priority score
              </p>
              <h2 className="truncate text-base font-semibold leading-tight text-slate-900">
                {rec.districtName}
              </h2>
              <p className="truncate text-xs text-slate-500">
                {rec.parish ?? "—"} Parish
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-full border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
          >
            ✕
          </button>
        </div>

        {/* Recommended action + best site — the two things an investor needs first */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Recommended
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
              {rec.recommendedType}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Best build site
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
              {bestZone ? bestZone.name.split(",")[0] : "—"}
            </p>
          </div>
        </div>

        <a
          href={`/report/${rec.id}`}
          target="_blank"
          rel="noreferrer"
          className="mt-3 flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-700"
        >
          📄 Open consolidated report · preview &amp; download PDF ↗
        </a>
      </header>

      {/* ===== Tab bar ===== */}
      <div className="flex shrink-0 gap-1 border-b border-slate-200 px-3 pt-2">
        {tabs.map((t) => {
          const on = t.key === activeTab;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`relative flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-semibold transition ${
                on
                  ? "text-slate-900"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              {t.label}
              {t.count != null && (
                <span
                  className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold ${
                    on ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {t.count}
                </span>
              )}
              {on && (
                <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-slate-900" />
              )}
            </button>
          );
        })}
      </div>

      {/* ===== Tab body — only the active tab scrolls ===== */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {activeTab === "where" && (
          <WhereTab
            rec={rec}
            activeZoneId={activeZoneId}
            onZoneHover={onZoneHover}
          />
        )}
        {activeTab === "signal" && hasSignal && <SignalTab rec={rec} />}
        {activeTab === "evidence" && <EvidenceTab rec={rec} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tab: Where to build — the gap zones inside the parish               */
/* ------------------------------------------------------------------ */

function WhereTab({
  rec,
  activeZoneId,
  onZoneHover,
}: {
  rec: Recommendation;
  activeZoneId?: string | null;
  onZoneHover?: (id: string | null) => void;
}) {
  if (rec.gapZones.length === 0) {
    return (
      <p className="text-xs leading-relaxed text-slate-500">
        No individual build sites were scored for this parish. See the Evidence
        tab for the parish-level case.
      </p>
    );
  }

  // The rationale prose is templated and its poverty/income line is identical
  // for every zone in a parish — so surface that shared fact once here, and
  // reduce each zone to its distinct facts as scannable points.
  const povertyRate = rec.privateContext?.childPovertyRate ?? null;
  const medianIncome = rec.privateContext?.medianIncome ?? null;

  return (
    <div className="space-y-4">
      {rec.programHint && (
        <p className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[12px] leading-relaxed text-slate-700">
          {rec.programHint}
        </p>
      )}
      <p className="text-[11px] leading-relaxed text-slate-500">
        Best build sites inside the parish, ranked by suitability.
        {povertyRate != null && (
          <>
            {" "}
            Parish-wide child poverty is <b>{povertyRate.toFixed(0)}%</b>
            {medianIncome != null && (
              <> (median income ${medianIncome.toLocaleString()})</>
            )}
            {" "}— most families can&rsquo;t pay private tuition to escape a weak
            public option.
          </>
        )}
      </p>

      <ul className="space-y-2.5">
        {rec.gapZones.map((z, i) => {
          const crit = [
            { label: "Coverage gap", value: z.criteria.underserved, color: "bg-violet-500" },
            { label: "Need", value: z.criteria.need, color: "bg-rose-500" },
            { label: "Poverty", value: z.criteria.poverty, color: "bg-amber-500" },
            { label: "Private flight", value: z.criteria.privateFlight, color: "bg-cyan-500" },
          ];
          const critMax = Math.max(...crit.map((c) => c.value), 1);
          const isActive = activeZoneId === z.id;
          const weakest = z.failingSchools[0] ?? null;
          // Distinct, per-zone facts as points — no repeated prose.
          const points = [
            `${z.kmToNearestAdequateSchool} km from the nearest adequate school (SPS ≥ 65)`,
            `Serves ${z.failingSchoolCount} failing school${z.failingSchoolCount === 1 ? "" : "s"}${
              weakest ? ` · weakest ${weakest.name}${weakest.sps2025 != null ? ` (SPS ${weakest.sps2025})` : ""}` : ""
            }`,
            z.privateSchoolsNear > 0
              ? `${z.privateSchoolsNear} private school${z.privateSchoolsNear === 1 ? "" : "s"} nearby${
                  z.privateWhitePct != null ? ` · ${z.privateWhitePct.toFixed(0)}% white` : ""
                }`
              : null,
          ].filter(Boolean) as string[];
          return (
            <li
              key={z.id}
              onMouseEnter={() => onZoneHover?.(z.id)}
              onMouseLeave={() => onZoneHover?.(null)}
              onFocus={() => onZoneHover?.(z.id)}
              onBlur={() => onZoneHover?.(null)}
              onClick={() => onZoneHover?.(z.id)}
              tabIndex={0}
              className={`cursor-pointer rounded-xl border bg-white p-3 transition ${
                isActive
                  ? "border-violet-500 ring-2 ring-violet-300"
                  : i === 0
                  ? "border-violet-300 ring-1 ring-violet-200"
                  : "border-slate-200 hover:border-violet-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-900">
                  {i === 0 && (
                    <span className="rounded bg-violet-600 px-1 text-[9px] font-bold uppercase tracking-wide text-white">
                      Best
                    </span>
                  )}
                  🏗️ {z.name}
                </p>
                <div className="shrink-0 text-right">
                  <p className="text-base font-bold tabular-nums text-violet-700">
                    {z.suitability}
                  </p>
                  <p className="text-[8px] uppercase tracking-wider text-slate-400">
                    suitability
                  </p>
                </div>
              </div>

              {/* Distinct facts as points */}
              <ul className="mt-2 space-y-1">
                {points.map((p, j) => (
                  <li key={j} className="flex gap-1.5 text-[11px] leading-snug text-slate-600">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-violet-400" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>

              {/* Per-criterion contribution bars — why this spot scored */}
              <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1">
                {crit.map((c) => (
                  <div key={c.label} className="flex items-center gap-1.5">
                    <span className="w-20 shrink-0 text-[9px] text-slate-500">
                      {c.label}
                    </span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <span
                        className={`block h-full rounded-full ${c.color}`}
                        style={{ width: `${(c.value / critMax) * 100}%` }}
                      />
                    </span>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      <p className="text-[10px] leading-relaxed text-slate-400">
        Method: GIS weighted-suitability overlay + coverage-gap logic (MCLP).
        Distances are straight-line. Build sites are candidate cells, not
        existing campuses.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tab: The signal — private-school flight context                     */
/* ------------------------------------------------------------------ */

function SignalTab({ rec }: { rec: Recommendation }) {
  const pc = rec.privateContext;
  const stats = [
    { v: pc.parishPrivateSchools.toLocaleString(), l: "private schools", warn: false },
    { v: pc.parishPrivateEnrollment.toLocaleString(), l: "private students", warn: false },
    {
      v: pc.childPovertyRate != null ? `${pc.childPovertyRate.toFixed(0)}%` : "—",
      l: "child poverty",
      warn: false,
    },
    {
      v: pc.privateWhitePct != null ? `${pc.privateWhitePct.toFixed(0)}%` : "—",
      l: "private % white",
      warn: (pc.privateWhitePct ?? 0) >= 60,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {stats.map((s) => (
          <div
            key={s.l}
            className={`rounded-xl border p-3 text-center ${
              s.warn
                ? "border-amber-200 bg-amber-50"
                : "border-slate-200 bg-slate-50/70"
            }`}
          >
            <p className="text-xl font-bold tabular-nums text-slate-900">
              {s.v}
            </p>
            <p className="mt-0.5 text-[9px] uppercase tracking-wider text-slate-500">
              {s.l}
            </p>
          </div>
        ))}
      </div>

      <p className="text-[12px] leading-relaxed text-slate-600">
        When private enrollment is high alongside high child poverty — and the
        private schools skew heavily white — it signals families who{" "}
        <em>can</em> afford it have already opted out, leaving the
        public-reliant, lower-income, and minority majority without a strong
        seat. That is precisely where a new public school changes the most lives.
      </p>

      <p className="text-[10px] leading-relaxed text-slate-400">
        Private schools &amp; demographics: NCES Private School Survey 2021-22
        (same source as ProPublica) · Poverty: Census / County Health Rankings
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tab: Evidence — why here + investment + failing schools             */
/* ------------------------------------------------------------------ */

function EvidenceTab({ rec }: { rec: Recommendation }) {
  return (
    <div className="space-y-6">
      {/* Why here */}
      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Why this location?
        </h3>
        <ul className="mt-2 space-y-2">
          {rec.why.map((w, i) => (
            <li
              key={i}
              className="rounded-xl border border-slate-200 bg-white p-3"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-slate-900">
                  {w.label}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tabular-nums text-slate-900">
                    {w.value}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${
                      WEIGHT_BADGE[w.weight]
                    }`}
                  >
                    {w.weight}
                  </span>
                </div>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                {w.evidence}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {/* Investment context */}
      {rec.topInvestments.length > 0 && (
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Verified incoming investment
          </h3>
          <ul className="mt-2 space-y-2">
            {rec.topInvestments.map((inv, i) => (
              <li
                key={i}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {inv.company}
                  </span>
                  <span className="text-sm font-bold tabular-nums text-slate-900">
                    {fmtUsd(inv.investmentUsd ?? 0)}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                  {inv.totalJobs ? (
                    <span>{inv.totalJobs.toLocaleString()} jobs</span>
                  ) : null}
                  {inv.sector && <span>· {inv.sector.replace(/_/g, " ")}</span>}
                  {inv.announcedDate && <span>· {inv.announcedDate}</span>}
                </div>
                {inv.sourceUrl && (
                  <a
                    href={inv.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-[11px] font-medium text-indigo-600 hover:underline"
                  >
                    LED source ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Focus schools */}
      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Failing schools to serve
        </h3>
        <p className="mt-0.5 text-[11px] text-slate-500">
          The recommendation pin sits at the centroid of these schools (
          {rec.focusSchoolCount} total
          {rec.focusSchoolCount > rec.focusSchools.length
            ? `; showing top ${rec.focusSchools.length}`
            : ""}
          ).
        </p>
        <ul className="mt-2 space-y-1.5">
          {rec.focusSchools.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {s.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {s.gradeConfig ?? "—"} · SPS {s.sps2025 ?? "—"}
                </p>
              </div>
              <div className="ml-2 flex items-center gap-1.5">
                {s.letterGrade && (
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${
                      s.letterGrade === "F" || s.letterGrade === "D"
                        ? "bg-rose-100 text-rose-700"
                        : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {s.letterGrade}
                  </span>
                )}
                {s.siniShort && (
                  <span className="inline-flex items-center rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                    {s.siniShort}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
