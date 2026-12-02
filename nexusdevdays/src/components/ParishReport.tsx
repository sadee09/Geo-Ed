"use client";

import { useEffect, useState } from "react";
import type { Recommendation } from "@/types/recommendation";
import { fmtUsd } from "@/lib/format";

type Props = {
  rec: Recommendation;
  rank?: number;
  totalRanked?: number;
  generatedAt?: string;
};

// Rough seats-per-school used to estimate underserved students. Louisiana
// public schools average ~500 students; we label this as an estimate.
const AVG_SEATS_PER_SCHOOL = 500;

export default function ParishReport({
  rec,
  rank,
  totalRanked,
  generatedAt,
}: Props) {
  const parish = rec.parish ?? rec.districtName;
  const today = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const pc = rec.privateContext;
  const topSite = rec.gapZones[0] ?? null;
  const totalInvest =
    rec.led?.totalInvestmentUsd ||
    rec.topInvestments.reduce((a, b) => a + (b.investmentUsd ?? 0), 0);
  const totalJobs =
    rec.led?.totalJobs ||
    rec.topInvestments.reduce((a, b) => a + (b.totalJobs ?? 0), 0);

  // --- Computed insights (not in the raw data) ---------------------------
  // Students currently stuck in failing schools (estimate).
  const estUnderserved = rec.focusSchoolCount * AVG_SEATS_PER_SCHOOL;
  // Share of the parish's schools that are failing.
  const failingShare =
    rec.sini.cir + rec.sini.uir + rec.sini.uin > 0
      ? rec.sini.cir / (rec.sini.cir + rec.sini.uir + rec.sini.uin)
      : null;
  // How "alone" the public-reliant families are: private seats per failing school.
  const investPerFailing =
    rec.sini.cir > 0 ? totalInvest / rec.sini.cir : null;

  const url = useCurrentUrl();
  const mailtoHref = buildMailto(rec, parish, topSite, url);

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      {/* Toolbar — hidden when printing */}
      <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-6 py-3">
          <a
            href="/recommendations"
            onClick={(e) => {
              // If this tab has somewhere to go back to, prefer that.
              if (window.history.length > 1 && document.referrer) {
                e.preventDefault();
                window.history.back();
              }
            }}
            className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            ← Back to map
          </a>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (url) navigator.clipboard?.writeText(url);
              }}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title="Copy a shareable link to this report"
            >
              🔗 Copy link
            </button>
            <a
              href={mailtoHref}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              ✉ Email to investors
            </a>
            <button
              onClick={() => window.print()}
              className="rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              ⬇ Download PDF
            </button>
          </div>
        </div>
      </div>

      {/* The report sheet */}
      <article className="mx-auto my-6 max-w-4xl bg-white p-10 text-slate-800 shadow-sm print:my-0 print:max-w-none print:p-0 print:shadow-none">
        {/* Letterhead */}
        <header className="border-b-2 border-slate-900 pb-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-rose-600">
                New School Investment Brief
              </p>
              <h1 className="mt-1 text-3xl font-bold leading-tight text-slate-900">
                {parish} Parish, Louisiana
              </h1>
              <p className="mt-1 text-sm text-slate-600">{rec.headline}</p>
            </div>
            <div className="shrink-0 text-right">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white">
                {rec.priorityScore}
              </div>
              <p className="mt-1 text-[9px] uppercase tracking-wider text-slate-400">
                Priority score
              </p>
              {rank && totalRanked && (
                <p className="mt-0.5 text-[10px] font-semibold text-rose-600">
                  #{rank} of {totalRanked}
                </p>
              )}
            </div>
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            Prepared {today}
            {generatedAt
              ? ` · data as of ${new Date(generatedAt).toLocaleDateString()}`
              : ""}{" "}
            · GeoEd · for distribution to funders &amp; LDOE
          </p>
        </header>

        {/* Headline metric band */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricCard
            value={`${rec.sini.cir}`}
            label="Failing (CIR) schools"
            sub={
              failingShare != null
                ? `${(failingShare * 100).toFixed(0)}% of flagged schools`
                : undefined
            }
            tone="rose"
          />
          <MetricCard
            value={`~${estUnderserved.toLocaleString()}`}
            label="Students underserved"
            sub="estimate · 500/school"
            tone="amber"
          />
          <MetricCard
            value={totalInvest > 0 ? fmtUsd(totalInvest) : "—"}
            label="Incoming investment"
            sub={totalJobs > 0 ? `${totalJobs.toLocaleString()} jobs` : undefined}
            tone="emerald"
          />
          <MetricCard
            value={
              pc.parishPrivateSchools > 0 ? `${pc.parishPrivateSchools}` : "—"
            }
            label="Private schools"
            sub={
              pc.privateWhitePct != null
                ? `${pc.privateWhitePct.toFixed(0)}% white`
                : undefined
            }
            tone="cyan"
          />
        </div>

        {/* Recommended action */}
        {topSite && (
          <Section title="Recommendation">
            <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-3">
              <p className="text-[13px] text-slate-800">
                Establish a <b>{rec.recommendedType}</b> near{" "}
                <b>{topSite.name}</b> — {topSite.kmToNearestAdequateSchool} km
                from the nearest adequate school, serving{" "}
                {topSite.failingSchoolCount} failing school
                {topSite.failingSchoolCount === 1 ? "" : "s"}.
              </p>
            </div>
          </Section>
        )}

        {/* Need / Opportunity / Equity scorecard */}
        <Section title="Why this parish scores">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <ScoreBar label="Need" value={rec.scores.need} color="bg-rose-500" />
            <ScoreBar
              label="Opportunity"
              value={rec.scores.opportunity}
              color="bg-emerald-500"
            />
            <ScoreBar
              label="Equity"
              value={rec.scores.equity}
              color="bg-violet-500"
            />
            <ScoreBar
              label="Intersection"
              value={rec.scores.intersection}
              color="bg-slate-700"
            />
          </div>
        </Section>

        {/* Build sites */}
        {rec.gapZones.length > 0 && (
          <Section title="Where to build">
            <p className="mb-3 text-[11px] text-slate-500">
              Candidate sites ranked by suitability (coverage gap, need,
              poverty, private flight). Straight-line distances.
            </p>
            <div className="space-y-3">
              {rec.gapZones.map((z, i) => {
                const crit = [
                  ["Coverage gap", z.criteria.underserved],
                  ["Need", z.criteria.need],
                  ["Poverty", z.criteria.poverty],
                  ["Private flight", z.criteria.privateFlight],
                ] as const;
                const cmax = Math.max(...crit.map((c) => c[1]), 1);
                return (
                  <div
                    key={z.id}
                    className="break-inside-avoid rounded-lg border border-slate-200 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-semibold text-slate-900">
                        {i === 0 ? "★ " : `${i + 1}. `}
                        {z.name}
                      </p>
                      <span className="shrink-0 rounded bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700">
                        {z.suitability}/100
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11px]">
                      <Stat
                        label="To adequate school"
                        value={`${z.kmToNearestAdequateSchool} km`}
                      />
                      <Stat
                        label="Failing served"
                        value={`${z.failingSchoolCount}`}
                      />
                      <Stat
                        label="Private nearby"
                        value={`${z.privateSchoolsNear}`}
                      />
                    </div>
                    {/* criteria bars */}
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                      {crit.map(([label, val]) => (
                        <div key={label} className="flex items-center gap-1.5">
                          <span className="w-20 shrink-0 text-[9px] text-slate-500">
                            {label}
                          </span>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <span
                              className="block h-full rounded-full bg-violet-500"
                              style={{ width: `${(val / cmax) * 100}%` }}
                            />
                          </span>
                        </div>
                      ))}
                    </div>
                    {i === 0 && (
                      <p className="mt-2 text-[12px] leading-relaxed text-slate-700">
                        {z.rationale}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] text-slate-400">
                      {z.center.lat.toFixed(4)}, {z.center.lng.toFixed(4)} ·{" "}
                      {z.radiusKm} km catchment
                    </p>
                  </div>
                );
              })}
            </div>
          </Section>
        )}

        {/* Private-school gap */}
        {pc.parishPrivateSchools > 0 && (
          <Section title="The private-school gap">
            <div className="grid grid-cols-4 gap-3 text-center">
              <BigStat
                value={`${pc.parishPrivateSchools}`}
                label="private schools"
              />
              <BigStat
                value={pc.parishPrivateEnrollment.toLocaleString()}
                label="private students"
              />
              <BigStat
                value={
                  pc.childPovertyRate != null
                    ? `${pc.childPovertyRate.toFixed(0)}%`
                    : "—"
                }
                label="child poverty"
              />
              <BigStat
                value={
                  pc.privateWhitePct != null
                    ? `${pc.privateWhitePct.toFixed(0)}%`
                    : "—"
                }
                label="private % white"
                highlight={(pc.privateWhitePct ?? 0) >= 60}
              />
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-slate-700">
              Heavy private enrollment{" "}
              {pc.privateWhitePct != null
                ? `(${pc.privateWhitePct.toFixed(0)}% white) `
                : ""}
              amid high child poverty signals families who can afford it have
              opted out — leaving the public-reliant majority underserved.
            </p>
          </Section>
        )}

        {/* Incoming investment */}
        {rec.topInvestments.length > 0 && (
          <Section title="Incoming investment">
            {investPerFailing != null && investPerFailing > 0 && (
              <p className="mb-2 text-[12px] text-slate-600">
                ≈ <b>{fmtUsd(investPerFailing)}</b> per failing school — the
                workforce this capital depends on.
              </p>
            )}
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-slate-300 text-left text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-1.5 pr-2">Company</th>
                  <th className="py-1.5 pr-2">Sector</th>
                  <th className="py-1.5 pr-2 text-right">Investment</th>
                  <th className="py-1.5 pr-2 text-right">Jobs</th>
                  <th className="py-1.5">Source</th>
                </tr>
              </thead>
              <tbody>
                {rec.topInvestments.map((inv, i) => (
                  <tr key={i} className="border-b border-slate-100 align-top">
                    <td className="py-1.5 pr-2 font-medium text-slate-900">
                      {inv.company}
                      {inv.locationName ? (
                        <span className="block text-[10px] font-normal text-slate-400">
                          {inv.locationName}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-1.5 pr-2 text-slate-600">
                      {inv.sector ? inv.sector.replace(/_/g, " ") : "—"}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums text-slate-900">
                      {fmtUsd(inv.investmentUsd ?? 0)}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums text-slate-900">
                      {inv.totalJobs ? inv.totalJobs.toLocaleString() : "—"}
                    </td>
                    <td className="py-1.5 text-[10px]">
                      {inv.sourceUrl ? (
                        <a
                          href={inv.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 underline"
                        >
                          LED ↗
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold text-slate-900">
                  <td className="py-1.5 pr-2" colSpan={2}>
                    Total
                  </td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">
                    {fmtUsd(totalInvest)}
                  </td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">
                    {totalJobs.toLocaleString()}
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </Section>
        )}

        {/* Failing schools served */}
        {rec.focusSchools.length > 0 && (
          <Section title="Failing schools a new school would serve">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-slate-300 text-left text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-1.5 pr-2">School</th>
                  <th className="py-1.5 pr-2">Grades</th>
                  <th className="py-1.5 pr-2 text-right">SPS 2025</th>
                  <th className="py-1.5 pr-2 text-center">Grade</th>
                  <th className="py-1.5 pr-2 text-center">Status</th>
                  <th className="py-1.5 text-center">Urgency</th>
                </tr>
              </thead>
              <tbody>
                {rec.focusSchools.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100">
                    <td className="py-1.5 pr-2 font-medium text-slate-900">
                      {s.name}
                    </td>
                    <td className="py-1.5 pr-2 text-slate-600">
                      {s.gradeConfig ?? "—"}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {s.sps2025 ?? "—"}
                    </td>
                    <td className="py-1.5 pr-2 text-center font-bold text-slate-900">
                      {s.letterGrade ?? "—"}
                    </td>
                    <td className="py-1.5 pr-2 text-center text-slate-600">
                      {s.siniShort ?? "—"}
                    </td>
                    <td className="py-1.5 text-center">
                      {s.urgency ? (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                            s.urgency === "CRITICAL"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {s.urgency}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rec.focusSchoolCount > rec.focusSchools.length && (
              <p className="mt-1.5 text-[10px] text-slate-400">
                Showing {rec.focusSchools.length} of {rec.focusSchoolCount}{" "}
                failing schools in the parish.
              </p>
            )}
          </Section>
        )}

        {/* Footer / sources */}
        <footer className="mt-6 border-t border-slate-200 pt-4 text-[10px] leading-relaxed text-slate-400">
          <p>
            Sources: LDOE 2025 · U.S. Census / County Health Rankings · NCES
            PSS 2021-22 · Louisiana Economic Development. Build sites:
            GIS suitability + coverage-gap, straight-line distances.
            &ldquo;Underserved&rdquo; ≈ {AVG_SEATS_PER_SCHOOL}/failing school.
          </p>
          <p className="mt-2">Generated by GeoEd · {today}</p>
        </footer>
      </article>
    </div>
  );
}

function useCurrentUrl() {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(window.location.href), []);
  return url;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6 break-inside-avoid">
      <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-slate-900">
        {title}
      </h2>
      {children}
    </section>
  );
}

function MetricCard({
  value,
  label,
  sub,
  tone,
}: {
  value: string;
  label: string;
  sub?: string;
  tone: "rose" | "amber" | "emerald" | "cyan";
}) {
  const tones: Record<string, string> = {
    rose: "border-rose-200 bg-rose-50",
    amber: "border-amber-200 bg-amber-50",
    emerald: "border-emerald-200 bg-emerald-50",
    cyan: "border-cyan-200 bg-cyan-50",
  };
  return (
    <div className={`rounded-lg border p-3 ${tones[tone]}`}>
      <p className="text-2xl font-bold leading-none tabular-nums text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-slate-600">
        {label}
      </p>
      {sub && <p className="text-[10px] text-slate-500">{sub}</p>}
    </div>
  );
}

function ScoreBar({
  label,
  value,
  color,
}: {
  label: string;
  value: number | null;
  color: string;
}) {
  const v = value ?? 0;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
          {label}
        </span>
        <span className="text-[12px] font-bold tabular-nums text-slate-900">
          {v.toFixed(0)}
        </span>
      </div>
      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-slate-100">
        <span
          className={`block h-full rounded-full ${color}`}
          style={{ width: `${Math.min(Math.max(v, 0), 100)}%` }}
        />
      </span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded bg-slate-50 px-2 py-1">
      <p className="text-[9px] uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function BigStat({
  value,
  label,
  highlight,
}: {
  value: string;
  label: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-2 ${
        highlight ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"
      }`}
    >
      <p className="text-xl font-bold tabular-nums text-slate-900">{value}</p>
      <p className="text-[9px] uppercase tracking-wider text-slate-500">
        {label}
      </p>
    </div>
  );
}

function buildMailto(
  rec: Recommendation,
  parish: string,
  topSite: Recommendation["gapZones"][number] | null,
  url: string
): string {
  const subject = `New school investment opportunity — ${parish} Parish, LA`;
  const lines = [
    `Hi,`,
    ``,
    `Sharing a consolidated brief on a high-priority opportunity to seed a new public school in ${parish} Parish, Louisiana (priority score ${rec.priorityScore}/100).`,
    ``,
    `• ${rec.sini.cir} failing (CIR) schools in the parish`,
    rec.privateContext.parishPrivateSchools > 0
      ? `• ${rec.privateContext.parishPrivateSchools} private schools serving ${rec.privateContext.parishPrivateEnrollment.toLocaleString()} students${
          rec.privateContext.privateWhitePct != null
            ? ` (${rec.privateContext.privateWhitePct.toFixed(0)}% white)`
            : ""
        } — a public-school gap`
      : "",
    rec.led?.totalInvestmentUsd
      ? `• ${fmtUsd(rec.led.totalInvestmentUsd)} incoming investment, ${rec.led.totalJobs.toLocaleString()} projected jobs`
      : "",
    topSite
      ? `• Recommended site: ${topSite.name} (suitability ${topSite.suitability}/100, ${topSite.kmToNearestAdequateSchool} km from the nearest adequate school)`
      : "",
    ``,
    `Full report: ${url}`,
    ``,
    `Best,`,
  ].filter(Boolean);
  return `mailto:?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(lines.join("\n"))}`;
}
