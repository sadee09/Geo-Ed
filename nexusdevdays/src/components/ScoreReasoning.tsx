"use client";

import { useState } from "react";

import type {
  IntersectionBreakdown,
  ScoreBreakdown,
  ScoreFactors,
} from "@/types/district";
import InfoTip from "@/components/InfoTip";

type Props = {
  factors: ScoreFactors;
};

const SCORE_ORDER: Array<{
  key: "need" | "opportunity" | "equity";
  label: string;
  color: string;
  description: string;
}> = [
  {
    key: "need",
    label: "Need",
    color: "#dc2626",
    description:
      "How badly the area needs intervention. Higher = worse academic performance and more poverty.",
  },
  {
    key: "opportunity",
    label: "Opportunity",
    color: "#0ea5e9",
    description:
      "How much economic demand is landing here. Higher = more new jobs and a strengthening labor market.",
  },
  {
    key: "equity",
    label: "Equity",
    color: "#7c3aed",
    description:
      "How underserved local students are. Higher = greater concentration of underserved populations.",
  },
];

export default function ScoreReasoning({ factors }: Props) {
  const [open, setOpen] = useState<string | null>("need");

  return (
    <section>
      <header className="mb-2 flex items-baseline justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Why these scores?
        </h3>
        <p className="text-[10px] text-slate-400">click to expand</p>
      </header>

      <div className="space-y-2">
        {SCORE_ORDER.map((s) => {
          const breakdown = factors[s.key];
          const isOpen = open === s.key;
          return (
            <ScoreCard
              key={s.key}
              label={s.label}
              color={s.color}
              description={s.description}
              breakdown={breakdown}
              isOpen={isOpen}
              onToggle={() => setOpen(isOpen ? null : s.key)}
            />
          );
        })}
        <IntersectionCard
          breakdown={factors.intersection}
          isOpen={open === "intersection"}
          onToggle={() =>
            setOpen(open === "intersection" ? null : "intersection")
          }
        />
      </div>
    </section>
  );
}

function ScoreCard({
  label,
  color,
  description,
  breakdown,
  isOpen,
  onToggle,
}: {
  label: string;
  color: string;
  description: string;
  breakdown: ScoreBreakdown;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const total = breakdown.factors.reduce(
    (sum, f) => sum + (f.value != null ? f.weight : 0),
    0
  );

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-slate-50"
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">{label}</span>
          <InfoTip
            label={`${label} score formula`}
            text={`Formula: ${breakdown.formula}`}
            align="start"
          />
          <span
            className="text-base font-bold tabular-nums"
            style={{ color }}
          >
            {breakdown.score != null ? breakdown.score.toFixed(1) : "—"}
          </span>
        </div>
        <span
          className={`text-xs text-slate-400 transition ${
            isOpen ? "rotate-90" : ""
          }`}
        >
          ▸
        </span>
      </div>

      {isOpen && (
        <div className="space-y-3 border-t border-slate-100 bg-slate-50/50 px-3.5 py-3">
          <p className="text-[11px] leading-relaxed text-slate-600">
            {description}
          </p>

          <ul className="space-y-2">
            {breakdown.factors.map((f, i) => (
              <FactorRow key={i} factor={f} color={color} />
            ))}
          </ul>

          {breakdown.booster && breakdown.booster.boost != null && (
            <div
              className="rounded-lg border px-3 py-2"
              style={{
                background: color + "12",
                borderColor: color + "30",
              }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700">
                  {breakdown.booster.label}
                </span>
                <span
                  className="text-sm font-bold tabular-nums"
                  style={{ color: breakdown.booster.boost >= 0 ? color : "#16a34a" }}
                >
                  {breakdown.booster.boost > 0 ? "+" : ""}
                  {breakdown.booster.boost}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-600">
                {breakdown.booster.context}
              </p>
            </div>
          )}

          {breakdown.grades && Object.keys(breakdown.grades).length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-600">
                Grade mix:
              </span>
              {(["A", "B", "C", "D", "F", "T"] as const).map((g) => {
                const n = breakdown.grades?.[g];
                if (!n) return null;
                const bgFor: Record<string, string> = {
                  A: "bg-emerald-100 text-emerald-700",
                  B: "bg-green-100 text-green-700",
                  C: "bg-amber-100 text-amber-700",
                  D: "bg-orange-100 text-orange-700",
                  F: "bg-rose-100 text-rose-700",
                  T: "bg-slate-200 text-slate-700",
                };
                return (
                  <span
                    key={g}
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${bgFor[g]}`}
                  >
                    {g} <span className="opacity-70">{n}</span>
                  </span>
                );
              })}
            </div>
          )}

          {total < 1 && (
            <p className="text-[10px] italic text-slate-400">
              Some factor inputs were missing — defaults applied to keep the score
              comparable.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function FactorRow({
  factor,
  color,
}: {
  factor: import("@/types/district").ScoreFactor;
  color: string;
}) {
  const hasValue = factor.value != null;
  const display =
    hasValue && factor.unit
      ? `${factor.value!.toFixed(1).replace(/\.0$/, "")}${
          factor.unit === "%" ? "%" : ` ${factor.unit}`
        }`
      : hasValue
      ? String(factor.value)
      : "—";

  return (
    <li className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-700">
          {factor.label}
        </span>
        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span
            className={`text-sm font-semibold ${
              hasValue ? "text-slate-900" : "text-slate-400"
            }`}
          >
            {display}
          </span>
          <span className="text-[10px] text-slate-500">
            · {Math.round(factor.weight * 100)}%
          </span>
        </div>
      </div>
      <div className="flex h-1 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full"
          style={{
            width: `${Math.round(factor.weight * 100)}%`,
            background: color,
            opacity: hasValue ? 0.85 : 0.3,
          }}
        />
      </div>
      <p className="text-[10px] leading-relaxed text-slate-500">
        {factor.context}
      </p>
    </li>
  );
}

function IntersectionCard({
  breakdown,
  isOpen,
  onToggle,
}: {
  breakdown: IntersectionBreakdown;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border-2 border-slate-300 bg-slate-50">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-slate-100"
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">
            Intersection
          </span>
          <span className="text-base font-bold tabular-nums text-slate-900">
            {breakdown.score != null ? breakdown.score.toFixed(1) : "—"}
          </span>
        </div>
        <span
          className={`text-xs text-slate-400 transition ${
            isOpen ? "rotate-90" : ""
          }`}
        >
          ▸
        </span>
      </button>

      {isOpen && (
        <div className="space-y-2 border-t border-slate-200 px-3.5 py-3">
          <p className="text-[11px] text-slate-600">
            <span className="font-medium">Formula:</span> {breakdown.formula}
          </p>
          {breakdown.derivation && (
            <p className="rounded-md bg-white px-3 py-2 text-center font-mono text-[12px] text-slate-800 ring-1 ring-slate-200">
              {breakdown.derivation}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-slate-500">
            {breakdown.context}
          </p>
        </div>
      )}
    </div>
  );
}
