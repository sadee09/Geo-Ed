"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { LA_PARISHES, LA_VIEWBOX, LA_WIDTH, LA_HEIGHT } from "@/lib/la-silhouette";
import {
  buildParishHealthMap,
  parishesSouthwestToNortheast,
} from "@/lib/parish-health";
import { NO_DATA_COLOR, TIER_COLOR } from "@/lib/health-colors";
import type { LandingStats } from "@/components/LandingGate";
import type { District, HealthTier } from "@/types/district";

type Props = {
  onEnter: () => void;
  stats: LandingStats;
  districts: District[];
};

const fmtUsd = (n: number) =>
  n >= 1e9
    ? `$${(n / 1e9).toFixed(0)}B`
    : n >= 1e6
      ? `$${(n / 1e6).toFixed(0)}M`
      : `$${n.toLocaleString()}`;

const fmtNum = (n: number) => n.toLocaleString("en-US");

export default function LandingHero({ onEnter, stats, districts }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const parishHealth = useMemo(
    () => buildParishHealthMap(districts),
    [districts]
  );

  return (
    <div
      ref={scrollRef}
      className="h-full w-full overflow-y-auto overflow-x-hidden bg-white text-slate-900 [scrollbar-width:thin]"
    >
      {/* Fixed wordmark */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-4 sm:px-8">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-slate-200/70 bg-white/60 px-2.5 py-1.5 backdrop-blur">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-[10px] font-bold tracking-tight text-white shadow-[0_6px_18px_-6px_rgba(15,23,42,0.55)]">
            LA
          </span>
          <span className="text-sm font-semibold tracking-tight text-slate-900">
            Geo&#8209;Ed K&#8209;12
          </span>
        </div>
        <div className="pointer-events-auto hidden items-center gap-1.5 rounded-full border border-slate-200/70 bg-white/60 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500 backdrop-blur sm:inline-flex">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          Live · 2025 data
        </div>
      </div>

      {/* White at hero → soft slate → cool slate at final CTA.
          Matches the slate-900 wordmark + buttons and stays neutral enough
          for the parish-health silhouette to read on top. */}
      <div className="relative bg-[linear-gradient(180deg,#ffffff_0%,#ffffff_28%,#f8fafc_38%,#f1f5f9_56%,#e2e8f0_78%,#cbd5e1_100%)]">
      {/* ===== Hero: light Louisiana wireframe behind the headline ===== */}
      <section className="relative flex h-screen items-center justify-center overflow-hidden px-6">
        {/* Subtle dot-grid + radial glow adds depth without competing with the silhouette */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_75%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.10),transparent_70%)] blur-2xl"
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <Silhouette mode="hero" parishHealth={parishHealth} />
        </div>
        <div className="relative flex flex-col items-center text-center">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/70 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.02)] backdrop-blur">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
            Decision intelligence for Louisiana K&#8209;12
          </p>
          <h1 className="max-w-4xl text-balance bg-gradient-to-b from-slate-900 via-slate-900 to-slate-700 bg-clip-text text-5xl font-semibold leading-[1.04] tracking-tight text-transparent sm:text-7xl">
            Where need, opportunity
            <br className="hidden sm:block" /> and equity intersect.
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-slate-700 sm:text-lg">
            All 64 parishes, every school, color-coded by where Louisiana&rsquo;s
            need and opportunity collide. Click any polygon. Ask the data anything.
          </p>
          <button
            onClick={onEnter}
            className="group relative mt-9 inline-flex items-center gap-2.5 overflow-hidden rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_45px_-15px_rgba(15,23,42,0.55)] transition hover:bg-slate-800"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 -left-16 w-16 translate-x-0 rotate-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[280%]"
            />
            <span className="relative">Open the live GeoEd map</span>
            <span className="relative transition-transform group-hover:translate-x-0.5">
              &rarr;
            </span>
          </button>
          <div className="mt-12 flex flex-col items-center gap-2 text-slate-500">
            <span className="text-[11px] uppercase tracking-[0.2em]">Scroll</span>
            <svg
              width="12"
              height="18"
              viewBox="0 0 12 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-bounce [animation-duration:1.8s]"
              aria-hidden
            >
              <path d="M1 8l5 5 5-5" />
              <path d="M1 3l5 5 5-5" opacity="0.4" />
            </svg>
          </div>
        </div>
      </section>

      {/* ===== Stat band ===== */}
      <section className="relative border-y border-slate-200/70 bg-white">
        <SectionRule />
        <div className="mx-auto max-w-6xl overflow-hidden">
          <div className="grid grid-cols-2 divide-slate-100 md:grid-cols-4 md:divide-x">
            {[
              { v: fmtNum(stats.schools), l: "schools mapped", dot: "#dc2626" },
              { v: fmtUsd(stats.investment), l: "announced investments", dot: "#f59e0b" },
              { v: `${stats.parishes}`, l: "parishes", dot: "#16a34a" },
              { v: "7", l: "metrics", dot: "#0f172a" },
            ].map((s) => (
              <Reveal
                key={s.l}
                rootRef={scrollRef}
                className="bg-white px-6 py-10 text-center"
              >
                <div className="text-4xl font-semibold tracking-tight tabular-nums text-slate-900 sm:text-5xl">
                  {s.v}
                </div>
                <div className="mt-3 flex items-center justify-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{ background: s.dot }}
                  />
                  {s.l}
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal
            rootRef={scrollRef}
            className="mt-px border-t border-slate-100 bg-white px-6 py-10 text-center"
          >
            <div className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
              1 VIEW
            </div>
            <div className="mt-3 text-xs font-medium uppercase tracking-[0.2em] text-slate-500">
              For One Louisiana
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===== The problem ===== */}
      <section className="relative mx-auto max-w-5xl px-6 py-28 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-16 top-8 h-72 w-72 rounded-full bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.10),transparent_70%)] blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 bottom-8 h-72 w-72 rounded-full bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.10),transparent_70%)] blur-3xl"
        />
        <Reveal rootRef={scrollRef}>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">
            <span className="h-1 w-4 rounded-full bg-slate-900" />
            The problem
          </p>
          <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            The Problem
          </h2>

          {/* Wider prose block; text-pretty avoids awkward last-line orphans without
              forcing short balanced lines like text-balance does. */}
          <p className="mx-auto mt-10 max-w-4xl text-pretty text-xl font-medium leading-relaxed text-slate-700 sm:text-2xl sm:leading-[1.45]">
            Every year, the state publishes school scores. The federal government
            publishes poverty data. Louisiana announces billions in new investment.
            Student barriers and community needs are buried in separate datasets.{" "}
            But no one has ever put them in the same room.
          </p>

          <p className="mx-auto mt-8 max-w-4xl text-balance text-xl font-medium leading-snug text-slate-700 sm:text-2xl">
            The opportunity exists. The connection doesn&rsquo;t.
          </p>

          <p className="mt-10 text-balance text-xl font-medium tracking-tight text-slate-900 sm:text-2xl">
            We fix it.
          </p>
        </Reveal>
      </section>

      {/* ===== Three key insights ===== */}
      <section className="mx-auto max-w-6xl px-6 pb-8">
        <Reveal rootRef={scrollRef} className="mx-auto max-w-2xl text-center">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">
            <span className="h-1 w-4 rounded-full bg-slate-900" />
            What you get
          </p>
          <h2 className="text-balance text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Three key insights GeoEd provides
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            {
              category: "People",
              title: "Who is being failed by the system",
              body: "See which equity subgroups are flagged school by school — from economically disadvantaged students to homelessness-affected youth — even inside districts that look fine on average.",
              tag: "6 equity subgroups tracked",
              accent: "#dc2626",
            },
            {
              category: "Prospects",
              title: "Where do chronic failures collide with incoming jobs",
              body: "Channel turnaround dollars and align Career & Technical Education with the industries actually landing in each parish, so local students fill the new jobs.",
              tag: `${fmtNum(stats.cir)} CIR schools · ${fmtNum(stats.jobs)} projected jobs`,
              accent: "#f59e0b",
            },
            {
              category: "Places",
              title: "Where to improve schools and where to build",
              body: "Gain insights on every parish based on the intersection of school performance, child poverty, and investment.",
              tag: "34 build candidates scored",
              accent: "#16a34a",
            },
          ].map((c, i) => (
            <Reveal
              key={c.category}
              rootRef={scrollRef}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-7 transition hover:border-slate-300 hover:shadow-[0_24px_60px_-30px_rgba(15,23,42,0.25)]"
            >
              {/* thin top rule tinted by the category accent — reads as a subtle brand ribbon */}
              <span
                aria-hidden
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{
                  background: `linear-gradient(90deg, transparent, ${c.accent}, transparent)`,
                }}
              />
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold tracking-[0.2em] text-slate-500">
                  {c.category}
                </span>
                <span className="font-serif text-3xl leading-none text-slate-200 transition group-hover:text-slate-300">
                  0{i + 1}
                </span>
              </div>
              <h3 className="mt-4 text-lg font-semibold tracking-tight text-slate-900">
                {c.title}
              </h3>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-500">
                {c.body}
              </p>
              <span
                className="mt-5 inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium"
                style={{
                  background: c.accent + "12",
                  color: c.accent,
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: c.accent }}
                />
                {c.tag}
              </span>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ===== Final CTA — routes to the "Where to build" recommendations map ===== */}
      <section className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 text-center">
        <div className="absolute inset-0 flex items-center justify-center opacity-60">
          <Silhouette mode="muted" parishHealth={parishHealth} />
        </div>
        {/* Warm glow behind the headline so the final section feels like an arrival */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(15,23,42,0.08),transparent_65%)] blur-3xl"
        />
        <div className="relative">
          <Reveal rootRef={scrollRef}>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 backdrop-blur">
              <span className="h-1 w-4 rounded-full bg-slate-900" />
              Next step
            </p>
            <h2 className="text-balance bg-gradient-to-b from-slate-900 via-slate-900 to-slate-700 bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-6xl">
              Where to build next.
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-pretty text-base text-slate-700 sm:text-lg">
              34 ranked build candidates &mdash; the spots where failing schools
              sit in the path of major investment. Every pin cites its data.
            </p>
            <a
              href="/recommendations"
              className="group relative mt-10 inline-flex items-center gap-2.5 overflow-hidden rounded-full bg-slate-900 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_20px_50px_-15px_rgba(15,23,42,0.6)] transition hover:bg-slate-800"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 -left-16 w-16 -translate-x-0 rotate-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[280%]"
              />
              <span className="relative">See where to build</span>
              <span className="relative transition-transform group-hover:translate-x-0.5">
                &rarr;
              </span>
            </a>
          </Reveal>
        </div>
      </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The light Louisiana silhouette                                      */
/* ------------------------------------------------------------------ */

function Silhouette({
  mode,
  parishHealth,
}: {
  mode: "hero" | "muted";
  parishHealth: Map<string, HealthTier>;
}) {
  const ordered = useMemo(() => parishesSouthwestToNortheast(LA_PARISHES), []);
  const litOrder = useMemo(() => {
    const m = new Map<string, number>();
    ordered.forEach((p, i) => m.set(p.name, i));
    return m;
  }, [ordered]);

  const full = ordered.length;
  const [healthLit, setHealthLit] = useState(0);
  const [greenLit, setGreenLit] = useState(0);

  useEffect(() => {
    if (mode !== "hero") return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setHealthLit(full);
      setGreenLit(full);
      return;
    }

    setHealthLit(0);
    setGreenLit(0);
    let cancelled = false;
    const parishMs = 45;
    const pauseMs = 50;

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    (async () => {
      for (let i = 1; i <= full; i++) {
        if (cancelled) return;
        setHealthLit(i);
        await sleep(parishMs);
      }
      if (cancelled) return;
      await sleep(pauseMs);
      for (let i = 1; i <= full; i++) {
        if (cancelled) return;
        setGreenLit(i);
        await sleep(parishMs);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, full]);

  const parishIdx = (name: string) => litOrder.get(name) ?? 0;

  const isLit = (name: string) => healthLit > parishIdx(name);

  const parishColor = (name: string) => {
    const idx = parishIdx(name);
    if (greenLit > idx) return TIER_COLOR.healthy;
    if (healthLit > idx) {
      const tier = parishHealth.get(name);
      return tier ? TIER_COLOR[tier] : NO_DATA_COLOR;
    }
    return "#0f172a";
  };

  // Sparse "data network" between nearby parish centroids, built once.
  const links = useMemo(() => {
    const pts = LA_PARISHES.map((d) => ({ x: d.cx, y: d.cy }));
    const out: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < pts.length; i++) {
      const near = pts
        .map((q, j) => ({ j, d: (q.x - pts[i].x) ** 2 + (q.y - pts[i].y) ** 2 }))
        .filter((q) => q.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      for (const { j } of near) {
        if (j > i)
          out.push({ x1: pts[i].x, y1: pts[i].y, x2: pts[j].x, y2: pts[j].y });
      }
    }
    return out;
  }, []);

  const heroStyle = {
    stroke: 0.32,
    fill: 0.05,
    net: 0.08,
    node: 0.42,
    r: 1.4,
    litFill: 0.62,
    litStroke: 0.95,
  };
  const mutedStyle = { stroke: 0.16, fill: 0.3, net: 0.04, node: 0.16, r: 1.1 };
  const s = mode === "hero" ? heroStyle : mutedStyle;
  const wireframe = mode === "muted";

  return (
    <svg
      viewBox={LA_VIEWBOX}
      className="h-[min(82vh,660px)] w-auto max-w-[94vw]"
      aria-hidden="true"
    >
      <g stroke="#0f172a" strokeWidth={0.6} fill="none" strokeOpacity={s.net}>
        {links.map((l, i) => (
          <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
      </g>

      <g>
        {LA_PARISHES.map((d) => {
          if (wireframe) {
            return (
              <path
                key={d.name}
                d={d.d}
                fill="#0f172a"
                fillOpacity={s.fill}
                stroke="#94a3b8"
                strokeOpacity={s.stroke}
                strokeWidth={0.7}
                strokeLinejoin="round"
              />
            );
          }
          const lit = isLit(d.name);
          const color = parishColor(d.name);
          return (
            <path
              key={d.name}
              d={d.d}
              fill={lit ? color : "#0f172a"}
              fillOpacity={lit ? heroStyle.litFill : s.fill}
              stroke={lit ? color : "#94a3b8"}
              strokeOpacity={lit ? heroStyle.litStroke : s.stroke}
              strokeWidth={0.7}
              strokeLinejoin="round"
              style={{
                transition:
                  "fill 0.4s ease, fill-opacity 0.4s ease, stroke 0.4s ease, stroke-opacity 0.4s ease",
              }}
            />
          );
        })}
      </g>

      <g>
        {LA_PARISHES.map((d) => {
          if (wireframe) {
            return (
              <circle
                key={d.name}
                cx={d.cx}
                cy={d.cy}
                r={s.r}
                fill="#0f172a"
                fillOpacity={s.node}
              />
            );
          }
          const lit = isLit(d.name);
          const color = parishColor(d.name);
          return (
            <circle
              key={d.name}
              cx={d.cx}
              cy={d.cy}
              r={s.r}
              fill={lit ? color : "#0f172a"}
              fillOpacity={lit ? 0.9 : s.node}
              style={{ transition: "fill 0.4s ease, fill-opacity 0.4s ease" }}
            />
          );
        })}
      </g>

      <rect width={LA_WIDTH} height={LA_HEIGHT} fill="transparent" />
    </svg>
  );
}

/* Thin decorative rule with a centered brand dot — used at section joins */
function SectionRule() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 -top-3 flex items-center justify-center"
    >
      <span className="h-px w-24 bg-gradient-to-r from-transparent via-slate-300 to-transparent" />
      <span className="mx-2 inline-block h-1.5 w-1.5 rounded-full bg-slate-300" />
      <span className="h-px w-24 bg-gradient-to-l from-transparent via-slate-300 to-transparent" />
    </div>
  );
}

/* IntersectionObserver-based reveal, scoped to the landing scroll container */
function Reveal({
  children,
  rootRef,
  className = "",
}: {
  children: ReactNode;
  rootRef: React.RefObject<HTMLDivElement | null>;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || shown) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setShown(true);
            io.disconnect();
          }
        }
      },
      { root: rootRef.current ?? null, rootMargin: "0px 0px -12% 0px", threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [rootRef, shown]);

  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        shown ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}
