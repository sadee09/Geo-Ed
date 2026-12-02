"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import type { Recommendation } from "@/types/recommendation";
import RecommendationPanel from "@/components/RecommendationPanel";

const RecommendationsMap = dynamic(
  () => import("@/components/RecommendationsMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading map…
      </div>
    ),
  }
);

type Props = {
  recommendations: Recommendation[];
  methodology?: string;
  generatedAt?: string;
};

export default function RecommendationsExperience({
  recommendations,
  methodology,
  generatedAt,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The build site (gap zone) the user is pointing at in the panel — the map
  // emphasizes its marker + opens its tooltip so it's clear which one it is.
  const [activeZoneId, setActiveZoneId] = useState<string | null>(null);

  const selected = recommendations.find((r) => r.id === selectedId) || null;

  return (
    <div className="grid h-screen grid-cols-1 grid-rows-[auto_1fr] gap-0 bg-white lg:grid-cols-[340px_1fr_400px]">
      <header className="col-span-full border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3">
            <a
              href="/#map"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800"
              title="Back to district map"
            >
              ←
            </a>
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Where to Build New Schools
              </h1>
              <p className="text-[11px] leading-tight text-slate-500">
                Data-backed candidates for new or transformed schools
                {generatedAt
                  ? ` · ${new Date(generatedAt).toLocaleDateString()}`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/#map"
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              District health map
            </a>
            <a
              href="/recommendations"
              className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
              aria-current="page"
            >
              Build map
            </a>
          </div>
        </div>
      </header>

      <aside className="hidden h-full overflow-hidden border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <div className="border-b border-slate-200 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-600">
            Ranked candidates · {recommendations.length}
          </p>
          <h3 className="text-sm font-semibold text-slate-900">
            Top spots for new capacity
          </h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            Districts where failing schools meet incoming investment. Click any
            row or pin for the full reasoning.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-600" />
              Priority district
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-orange-500 ring-1 ring-slate-900" />
              Failing school
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block rounded bg-emerald-800 px-1 text-[8px] font-bold text-white">
                💼
              </span>
              Company / investment
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-violet-600 bg-violet-200" />
              Build site + catchment (suitability-scored)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full border border-white bg-amber-700 ring-1 ring-slate-300" />
              Private school (amber = mostly white)
            </span>
          </div>
        </div>
        <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {recommendations.map((rec, i) => {
            const isSelected = rec.id === selectedId;
            const color =
              rec.priorityScore >= 60
                ? "#dc2626"
                : rec.priorityScore >= 40
                ? "#ea580c"
                : rec.priorityScore >= 25
                ? "#f59e0b"
                : "#0ea5e9";
            return (
              <li key={rec.id}>
                <button
                  onClick={() => setSelectedId(rec.id)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${
                    isSelected ? "bg-slate-100" : "hover:bg-slate-50"
                  }`}
                >
                  <span
                    className="mt-0.5 inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white"
                    style={{ background: color }}
                  >
                    {rec.priorityScore}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-slate-500">#{i + 1}</p>
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {rec.districtName}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-600">
                      {rec.headline}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                      <span>{rec.focusSchoolCount} failing schools</span>
                      {rec.led.totalJobs > 0 && (
                        <span>· {rec.led.totalJobs.toLocaleString()} jobs</span>
                      )}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        {methodology && (
          <footer className="border-t border-slate-200 bg-slate-50/60 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Methodology
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-600">
              {methodology}
            </p>
          </footer>
        )}
      </aside>

      <main className="relative h-full min-h-0 overflow-hidden">
        <RecommendationsMap
          recommendations={recommendations}
          selectedId={selectedId}
          activeZoneId={activeZoneId}
          onSelect={(rec) => setSelectedId(rec?.id ?? null)}
        />
      </main>

      <aside className="hidden h-full overflow-hidden border-l border-slate-200 lg:block">
        <RecommendationPanel
          rec={selected}
          onClose={() => setSelectedId(null)}
          activeZoneId={activeZoneId}
          onZoneHover={setActiveZoneId}
        />
      </aside>
    </div>
  );
}
