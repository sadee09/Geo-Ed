"use client";

import { useEffect, useState } from "react";

import type { District } from "@/types/district";
import type { PublicSchool } from "@/types/public-school";
import HomeExperience from "@/components/HomeExperience";
import LandingHero from "@/components/LandingHero";

type TopSchool = PublicSchool & {
  districtGeoid: string | null;
  districtId: string | null;
};

type Props = {
  districts: District[];
  topCritical: TopSchool[];
  counts?: Record<string, number>;
  generatedAt?: string;
};

/**
 * Renders the live map experience always-mounted underneath, with the landing
 * narrative layered on top. Scrolling/entering the landing dissolves it away to
 * reveal the interactive map already centered on Louisiana — one continuous
 * transition from silhouette to live data.
 */
export default function LandingGate(props: Props) {
  // "intro" → landing visible, "closing" → fading out, "app" → fully revealed
  const [phase, setPhase] = useState<"intro" | "closing" | "app">("intro");

  // Arriving via a "District health map" link (/#map) skips the intro and goes
  // straight to the live map instead of re-showing the landing hero.
  useEffect(() => {
    if (window.location.hash === "#map") {
      setPhase("app");
    }
  }, []);

  const enter = () => {
    if (phase !== "intro") return;
    setPhase("closing");
    // Unmount the overlay after the dissolve so the map regains the scroll.
    window.setTimeout(() => setPhase("app"), 900);
  };

  const goHome = () => setPhase("intro");

  return (
    <div className="relative">
      {/* Live app — mounted from the start so the map is warm for the reveal */}
      <HomeExperience {...props} onHome={goHome} />

      {phase !== "app" && (
        <div
          className={`fixed inset-0 z-[1100] transition-[opacity,transform,filter] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            phase === "closing"
              ? "pointer-events-none scale-[1.04] opacity-0 blur-[2px]"
              : "opacity-100"
          }`}
          style={
            phase === "intro"
              ? { animation: "landingIn 500ms cubic-bezier(0.22,1,0.36,1) both" }
              : undefined
          }
        >
          <LandingHero
            onEnter={enter}
            stats={deriveStats(props)}
            districts={props.districts}
          />
        </div>
      )}
    </div>
  );
}

function deriveStats(props: Props) {
  const { districts, counts } = props;
  let cir = 0;
  let urgent = 0;
  let investment = 0;
  let jobs = 0;
  const tier: Record<string, number> = {};
  for (const d of districts) {
    cir += d.sini?.cir ?? 0;
    urgent += d.intervention?.urgent ?? 0;
    investment += d.led?.totalInvestmentUsd ?? 0;
    jobs += d.led?.totalJobs ?? 0;
    tier[d.healthTier] = (tier[d.healthTier] ?? 0) + 1;
  }
  return {
    schools: counts?.schools ?? districts.reduce((s, d) => s + (d.schoolCount ?? 0), 0),
    parishes: 64,
    districts: counts?.matched ?? districts.filter((d) => d.geoid).length,
    cir,
    urgent,
    investment,
    jobs,
    critical: tier.critical ?? 0,
    highNeed: tier.high_need ?? 0,
  };
}

export type LandingStats = ReturnType<typeof deriveStats>;
