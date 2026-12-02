"use client";

/**
 * Renders a horizontal bar chart of subgroup access gaps for a district.
 *
 * Each row = an equity subgroup. The bar width = % of schools in the
 * district where this subgroup is flagged in the LDOE SINI report (i.e.
 * where that group is failing badly enough that LDOE separately calls it out).
 *
 * The visual answer to the reviewer feedback "incorporate student barriers
 * and access gaps" — turns the raw subgroup flag text into a comparable
 * picture of WHO is being failed where.
 */

import type { DistrictBarriers } from "@/types/district";
import InfoTip from "@/components/InfoTip";

type Props = {
  barriers?: DistrictBarriers;
};

const CHART_HELP =
  "Each bar = share of schools in the district where this student group is separately failing on the LDOE SINI report.";

const SUBGROUPS: { key: keyof DistrictBarriers["subgroupFlagCounts"]; label: string; color: string }[] = [
  { key: "Economically Disadvantaged", label: "Economically Disadvantaged", color: "#dc2626" },
  { key: "Students with Disabilities", label: "Students with Disabilities", color: "#7c3aed" },
  { key: "English Learner", label: "English Learners", color: "#2563eb" },
  { key: "Black or African American", label: "Black or African American", color: "#0891b2" },
  { key: "Hispanic/Latino", label: "Hispanic / Latino", color: "#16a34a" },
  { key: "Homeless", label: "Homelessness-affected", color: "#ea580c" },
];

export default function AccessGapChart({ barriers }: Props) {
  if (!barriers || barriers.schoolsTotal === 0) return null;
  const total = barriers.schoolsTotal;
  const counts = barriers.subgroupFlagCounts;

  // Sort descending by count
  const rows = SUBGROUPS.map((g) => ({
    ...g,
    count: counts[g.key] ?? 0,
    pct: total > 0 ? Math.round(((counts[g.key] ?? 0) / total) * 100) : 0,
  })).sort((a, b) => b.count - a.count);

  const anyFlag = rows.some((r) => r.count > 0);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <header>
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Who is being failed here?
          </h3>
          <InfoTip label="How to read this chart" text={CHART_HELP} />
        </div>
        <p className="mt-1 text-[10px] text-slate-400">
          {barriers.schoolsWithAnyFlag} / {total} schools flag ≥1 subgroup
        </p>
      </header>

      {!anyFlag ? (
        <p className="mt-3 text-xs italic text-slate-500">
          No equity subgroups flagged in this district. Schools work for all
          measured groups.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((r) => (
            <li key={r.key}>
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-slate-700">{r.label}</span>
                <span className="font-semibold text-slate-900">
                  {r.count} school{r.count === 1 ? "" : "s"}
                  <span className="ml-1 text-slate-500">({r.pct}%)</span>
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(r.pct, r.count > 0 ? 4 : 0)}%`,
                    background: r.color,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
