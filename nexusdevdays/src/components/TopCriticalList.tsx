"use client";

import type { PublicSchool } from "@/types/public-school";
import { urgencyColor } from "@/lib/health-colors";

type TopSchool = PublicSchool & {
  districtGeoid: string | null;
  districtId: string | null;
};

type Props = {
  schools: TopSchool[];
  onSelectGeoid: (geoid: string | null) => void;
};

export default function TopCriticalList({ schools, onSelectGeoid }: Props) {
  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-slate-200 px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-600">
          Critical — Top 15
        </p>
        <h3 className="text-sm font-semibold text-slate-900">
          Failing schools in the path of investment
        </h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
          CIR-rated schools whose parish has major LED investment landing.
          These kids are at the highest risk of being bypassed.
        </p>
      </header>
      <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
        {schools.map((s, i) => {
          const color = urgencyColor(s.interventionUrgency || "CRITICAL");
          return (
            <li
              key={s.id}
              className="cursor-pointer px-4 py-3 transition hover:bg-rose-50/40"
              onClick={() => onSelectGeoid(s.districtGeoid)}
              role="button"
            >
              <div className="flex items-start gap-3">
                <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-100 text-[10px] font-bold text-rose-700">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {s.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {s.schoolSystem}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {s.letterGrade && (
                      <span
                        className={`inline-flex h-4 items-center rounded px-1 text-[10px] font-bold ${
                          s.letterGrade === "F" || s.letterGrade === "D"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {s.letterGrade}
                      </span>
                    )}
                    {s.sini_short && (
                      <span
                        className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                        style={{ background: color + "22", color }}
                      >
                        {s.sini_short}
                      </span>
                    )}
                    {s.ledTopCompany && (
                      <span className="truncate text-[10px] text-slate-500">
                        · {s.ledTopCompany}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right text-[11px]">
                  <p className="font-semibold text-rose-700">
                    {s.scores?.intersection?.toFixed(1) ?? "—"}
                  </p>
                  <p className="text-[10px] text-slate-500">intersection</p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
