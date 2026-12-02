"use client";

import {
  SPS_STOPS,
  GRADE_STOPS,
  URGENCY_COLOR,
  URGENCY_LABEL,
} from "@/lib/health-colors";

/**
 * Legend for our urgency rating — the four categories a school pin can be,
 * using the same vocabulary and colors as the district map (Critical / High
 * Need / Watch / Healthy). Shown on the "our analysis" side.
 */
export function UrgencyLegend() {
  const order = ["CRITICAL", "URGENT", "WATCH", "NONE"] as const;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {order.map((u) => (
        <span key={u} className="flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ background: URGENCY_COLOR[u] }}
          />
          <span className="text-[10px] text-slate-600">{URGENCY_LABEL[u]}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * Legend for the SPS performance scale (blue→teal). Lives directly UNDER the
 * SPS-trend chart so it reads as "this is what the bar colors mean" — and is
 * visually distinct from the red→green urgency pin colors on the map.
 */
export function SpsLegend() {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
        SPS color scale (School Performance Score, 0–150)
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        {SPS_STOPS.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: s.color }}
            />
            <span className="text-[10px] text-slate-600">{s.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Letter-grade legend — what the official LDOE A–F grades mean, with the SPS
 * cutoffs the state uses.
 */
export function GradeLegend() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
        Letter grade
      </p>
      <ul className="mt-1.5 space-y-1">
        {GRADE_STOPS.map((g) => (
          <li key={g.grade} className="flex items-center gap-2">
            <span
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9px] font-bold text-white"
              style={{ background: g.color }}
            >
              {g.grade}
            </span>
            <span className="text-[10px] text-slate-600">
              {g.meaning}
              <span className="text-slate-400"> · {g.range}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
