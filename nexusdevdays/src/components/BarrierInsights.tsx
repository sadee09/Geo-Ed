"use client";

/**
 * District-level "lived realities" panel.
 *
 * Shows the ML-derived signals together so a stakeholder gets a fast read
 * on (a) what archetype of school dominates this district, (b) how likely
 * the failing schools are to recover on their own, and (c) how stacked the
 * student-side barriers are overall.
 *
 * All three signals come from `build_ml_features.py` — k-means + logistic
 * regression + a hand-formula barrier index. No LLM in the loop.
 */

import type { District } from "@/types/district";
import InfoTip from "@/components/InfoTip";
import { barrierColor, BARRIER_TIER_LABEL } from "@/lib/health-colors";

const BARRIER_INDEX_HELP =
  "Poverty + subgroup-flag stack. Higher = more barriers.";

const RECOVERY_HELP =
  "Avg logistic-regression probability across SINI schools.";

const ML_METHOD_HELP =
  "K-means archetypes + logistic-regression recovery probability — trained on LDOE-labeled on-track-to-exit schools. No LLM.";

type Props = { district: District };

export default function BarrierInsights({ district }: Props) {
  const ml = district.ml;
  const barriers = district.barriers;
  if (!ml && !barriers) return null;

  const barrierIdx = barriers?.avgBarrierIndex ?? null;
  const barrierBg = barrierColor(barrierIdx);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <header className="flex items-baseline justify-between">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Student-barrier read
          </h3>
          <InfoTip
            label="About Student-barrier read"
            text={ML_METHOD_HELP}
            align="start"
          />
        </div>
        <span className="text-[10px] uppercase tracking-wider text-slate-400">
          ML-derived
        </span>
      </header>

      <div className="mt-3 grid grid-cols-2 gap-3">
        {/* Barrier Index */}
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="flex items-center gap-1">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Barrier Index
            </p>
            <InfoTip
              label="About Barrier Index"
              text={BARRIER_INDEX_HELP}
              align="start"
            />
          </div>
          <p className="mt-1 flex items-baseline gap-1">
            <span
              className="text-2xl font-semibold"
              style={{ color: barrierBg }}
            >
              {barrierIdx != null ? barrierIdx.toFixed(0) : "—"}
            </span>
            <span className="text-[10px] text-slate-500">/ 100</span>
          </p>
        </div>

        {/* Improvement probability */}
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="flex items-center gap-1">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Likely to recover
            </p>
            <InfoTip
              label="About Likely to recover"
              text={RECOVERY_HELP}
              align="end"
            />
          </div>
          <p className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-semibold text-slate-900">
              {ml?.avgImprovementProbability != null
                ? `${ml.avgImprovementProbability.toFixed(0)}%`
                : "—"}
            </span>
          </p>
        </div>
      </div>

      {/* Cluster breakdown */}
      {ml?.dominantCluster && (
        <div className="mt-3 rounded-lg bg-slate-50 p-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">
            Dominant school archetype
          </p>
          <p className="mt-1 text-sm font-medium text-slate-800">
            {ml.dominantCluster}
          </p>
          {Object.keys(ml.clusterDistribution).length > 1 && (
            <ul className="mt-2 space-y-1">
              {Object.entries(ml.clusterDistribution)
                .sort((a, b) => b[1] - a[1])
                .map(([label, n]) => (
                  <li
                    key={label}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <span className="text-slate-600">{label}</span>
                    <span className="font-semibold text-slate-800">{n}</span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export function BarrierLegendChip({ value }: { value: number | null }) {
  if (value == null) return null;
  const tier = BARRIER_TIER_LABEL.find((t) => value >= t.from);
  if (!tier) return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
      style={{ background: tier.color + "22", color: tier.color }}
    >
      <span
        className="inline-block h-1.5 w-1.5 rounded-full"
        style={{ background: tier.color }}
      />
      Barrier {value.toFixed(0)}
    </span>
  );
}
