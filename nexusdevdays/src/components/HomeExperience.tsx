"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import type { District } from "@/types/district";
import type { PublicSchool, SchoolsByGeoid } from "@/types/public-school";
import { fetchPublicSchoolsByGeoid, schoolsForDistrict } from "@/lib/school-district-geo";
import { TIER_COLOR, TIER_LABEL } from "@/lib/health-colors";
import DistrictPanel from "@/components/DistrictPanel";
import {
  GovernmentRecordPanel,
  OurAnalysisPanel,
} from "@/components/SchoolDetailPanel";
import StreetMapOverlaySwitch from "@/components/StreetMapOverlaySwitch";
import TopCriticalList from "@/components/TopCriticalList";

const LouisianaMap = dynamic(() => import("@/components/LouisianaMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-slate-50 text-sm text-slate-500">
      Loading map…
    </div>
  ),
});

type TopSchool = PublicSchool & {
  districtGeoid: string | null;
  districtId: string | null;
};

type Props = {
  districts: District[];
  topCritical: TopSchool[];
  counts?: Record<string, number>;
  generatedAt?: string;
  /** Return to the landing/intro screen. */
  onHome?: () => void;
};

const TIERS = ["critical", "high_need", "watch", "healthy"] as const;

export default function HomeExperience({
  districts,
  topCritical,
  counts,
  generatedAt,
  onHome,
}: Props) {
  const [streetMap, setStreetMap] = useState(false);
  const [selectedGeoid, setSelectedGeoid] = useState<string | null>(null);
  const [selectedSchool, setSelectedSchool] = useState<PublicSchool | null>(null);
  const [schoolsByGeoid, setSchoolsByGeoid] = useState<SchoolsByGeoid>({});

  useEffect(() => {
    fetchPublicSchoolsByGeoid().then(setSchoolsByGeoid).catch(console.error);
  }, []);

  const districtByGeoid = useMemo(
    () =>
      new Map(
        districts.filter((d) => d.geoid).map((d) => [d.geoid as string, d])
      ),
    [districts]
  );

  const selectedDistrict = selectedGeoid
    ? districtByGeoid.get(selectedGeoid) ?? null
    : null;

  const schoolsForSelected = useMemo(
    () => schoolsForDistrict(schoolsByGeoid, selectedGeoid),
    [schoolsByGeoid, selectedGeoid]
  );

  const tierCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const d of districts) {
      if (!d.geoid) continue;
      out[d.healthTier] = (out[d.healthTier] || 0) + 1;
    }
    return out;
  }, [districts]);

  const handleSelectGeoid = (geoid: string | null) => {
    setSelectedGeoid(geoid);
  };

  return (
    <div className="grid h-screen grid-cols-1 grid-rows-[auto_1fr] gap-0 bg-white lg:grid-cols-[340px_1fr_400px]">
      <header className="col-span-full border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3">
            {onHome ? (
              <button
                onClick={onHome}
                title="Back to intro"
                aria-label="Back to intro"
                className="group flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white transition hover:bg-slate-700"
              >
                <span className="group-hover:hidden">LA</span>
                <span className="hidden group-hover:inline">&larr;</span>
              </button>
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white">
                LA
              </div>
            )}
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Louisiana School District Health
              </h1>
              <p className="text-[11px] leading-tight text-slate-500">
                Where need, opportunity, and equity intersect
                {generatedAt
                  ? ` · data ${new Date(generatedAt).toLocaleDateString()}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden items-center gap-1.5 text-[11px] md:flex">
              {TIERS.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1 text-slate-600"
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: TIER_COLOR[t] }}
                  />
                  {TIER_LABEL[t]}{" "}
                  <span className="font-semibold text-slate-900">
                    {tierCounts[t] ?? 0}
                  </span>
                </span>
              ))}
            </div>
            {onHome && (
              <button
                onClick={onHome}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                ← Intro
              </button>
            )}
            <a
              href="/#map"
              className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
              aria-current="page"
            >
              District health map
            </a>
            <a
              href="/recommendations"
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Where to build →
            </a>
            <StreetMapOverlaySwitch value={streetMap} onChange={setStreetMap} />
          </div>
        </div>
      </header>

      <aside className="hidden h-full overflow-hidden border-r border-slate-200 bg-white lg:flex lg:flex-col">
        {selectedSchool ? (
          <GovernmentRecordPanel
            school={selectedSchool}
            onClose={() => {
              setSelectedSchool(null);
              setSelectedGeoid(null);
            }}
            onBack={selectedGeoid ? () => setSelectedSchool(null) : undefined}
          />
        ) : (
          <>
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
            Top 15 Critical
          </h2>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Schools failing where major investment is landing.
          </p>
        </div>
        <div className="flex-1 overflow-hidden">
          <TopCriticalList
            schools={topCritical}
            onSelectGeoid={handleSelectGeoid}
          />
        </div>
        {counts && (
          <footer className="border-t border-slate-200 px-4 py-2 text-[10px] text-slate-500">
            <span className="font-semibold text-slate-700">
              {counts.matched ?? 0}
            </span>{" "}
            mapped districts · {counts.schools ?? 0} schools
          </footer>
        )}
          </>
        )}
      </aside>

      <main className="relative h-full min-h-0 overflow-hidden">
        <LouisianaMap
          districts={districts}
          selectedGeoid={selectedGeoid}
          onSelectDistrict={(d) => {
            setSelectedSchool(null);
            handleSelectGeoid(d?.geoid ?? null);
          }}
          streetMap={streetMap}
          schools={schoolsForSelected}
          onSelectSchool={setSelectedSchool}
          selectedSchool={selectedSchool}
        />
      </main>

      <aside className="hidden h-full overflow-hidden border-l border-slate-200 lg:block">
        {selectedSchool ? (
          <OurAnalysisPanel
            school={selectedSchool}
            onClose={() => { setSelectedSchool(null); setSelectedGeoid(null); }}
          />
        ) : (
          <DistrictPanel
            district={selectedDistrict}
            schools={schoolsForSelected}
            onClose={() => setSelectedGeoid(null)}
            onSelectSchool={setSelectedSchool}
          />
        )}
      </aside>
    </div>
  );
}
