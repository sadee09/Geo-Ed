/**
 * Rule-based question → answer engine over the local data index.
 *
 * No external API. Every answer is built from data the app already ships,
 * with citations to the underlying source URLs where applicable.
 */
import {
  detectSubgroup,
  districtsByBarrierIndex,
  districtsByImprovement,
  districtsBySubgroupShare,
  getDataIndex,
  matchDistrict,
  matchParish,
  matchParishes,
  matchSchools,
  statewideStats,
  topRecommendations,
  type DataIndex,
  type InvestmentRecord,
} from "@/lib/chatbot/dataIndex";
import type { District } from "@/types/district";
import type { PublicSchool } from "@/types/public-school";
import type { Recommendation } from "@/types/recommendation";

export type ChatCitation = {
  label: string;
  url: string;
};

export type ChatAction = {
  label: string;
  query: string;
};

export type ChatAnswer = {
  /** Markdown body — rendered by the UI. */
  body: string;
  /** Source URLs the user can click to verify. */
  citations: ChatCitation[];
  /** Suggested follow-up questions. */
  followups: ChatAction[];
};

// ── Intent detection ─────────────────────────────────────────────────────────

type Intent =
  | { type: "invest"; parish: string | null }
  | { type: "district"; district: District }
  | { type: "school"; matches: PublicSchool[]; query: string }
  | { type: "investments"; parish: string | null }
  | { type: "compareParish"; a: string; b: string }
  | { type: "compareMany"; parishes: string[] }
  | { type: "topCritical"; n: number }
  | { type: "stats" }
  | { type: "subgroup"; subgroup: string; parish: string | null }
  | { type: "barriers"; parish: string | null }
  | { type: "improvement"; direction: "best" | "worst" }
  | { type: "help" }
  | { type: "unknown"; query: string };

function detectIntent(q: string, ix: DataIndex): Intent {
  const text = q.toLowerCase().trim();
  if (!text) return { type: "help" };

  // Help / examples
  if (/^(help|what can you do|examples?|how do i)/.test(text)) {
    return { type: "help" };
  }

  // Statewide overview
  if (
    /(state\s*wide|overall|across\s*louisiana|whole\s*state|summary|overview)/.test(
      text
    )
  ) {
    return { type: "stats" };
  }

  // Comparisons: "compare X and Y" / "X vs Y" / "compare X, Y, and Z"
  if (/(?:compare|versus|vs\.?)/.test(text)) {
    const parishes = matchParishes(ix, text);
    if (parishes.length >= 3) return { type: "compareMany", parishes };
    if (parishes.length === 2)
      return { type: "compareParish", a: parishes[0], b: parishes[1] };
  }

  // Improvement / trend queries: "which districts are improving the most?"
  if (
    /(improving|getting better|recover|on[-\s]?track|turning around)/.test(
      text
    ) ||
    (/(declining|getting worse|losing ground|backsliding)/.test(text))
  ) {
    const direction =
      /(declining|worse|losing|backslid)/.test(text) ? "worst" : "best";
    return { type: "improvement", direction };
  }

  // Subgroup queries: "how are SpEd students in Orleans"
  const subgroup = detectSubgroup(text);
  if (subgroup) {
    return { type: "subgroup", subgroup, parish: matchParish(ix, text) };
  }

  // Barrier queries: "where are barriers highest", "biggest access gaps"
  if (
    /(barrier|access gap|hardest place|toughest|stacked against|disadvantage)/.test(
      text
    )
  ) {
    return { type: "barriers", parish: matchParish(ix, text) };
  }

  // Top critical
  const top = text.match(/top\s*(\d{1,2})?\s*(critical|failing|worst)/);
  if (top) {
    const n = top[1] ? Math.min(parseInt(top[1], 10), 15) : 5;
    return { type: "topCritical", n };
  }

  // "What investments / who's investing" in [parish]
  if (/(invest(ment)?s?|jobs|company|deal|projects?)/.test(text)) {
    if (
      /(where|which|recommend|build|new\s+school|open\s+school|expand)/.test(
        text
      ) ||
      /(should|priority|priorit)/.test(text)
    ) {
      const parish = matchParish(ix, text);
      return { type: "invest", parish };
    }
    if (/list|show|all|details?|what/.test(text)) {
      const parish = matchParish(ix, text);
      return { type: "investments", parish };
    }
  }

  // "where should we (build|open|invest|put)" implies recommendations
  if (
    /(where|should|recommend|priority|priorit)/.test(text) &&
    /(build|open|invest|put|new|expand|transform|fund)/.test(text)
  ) {
    return { type: "invest", parish: matchParish(ix, text) };
  }

  // School match — try names first if query is long enough
  const schoolMatches = matchSchools(ix, text, 5);
  if (
    schoolMatches.length > 0 &&
    (text.includes("school") || schoolMatches[0].name.toLowerCase().split(" ").some((w) => text.includes(w))) &&
    schoolMatches[0].name.toLowerCase().includes(text.split(" ").slice(-2).join(" ")) === false
      ? schoolMatches[0]
      : null
  ) {
    // soft fallthrough; we'll prefer district match below if the user typed a parish
  }

  // District / parish match
  const dist = matchDistrict(ix, text);
  if (dist) return { type: "district", district: dist };

  // Try schools again, more permissively
  if (schoolMatches.length > 0) {
    return { type: "school", matches: schoolMatches, query: text };
  }

  return { type: "unknown", query: text };
}

// ── Formatting helpers ───────────────────────────────────────────────────────

function fmtUsd(v: number | null | undefined): string {
  if (v == null || v === 0) return "—";
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${v.toLocaleString()}`;
}

function fmtJobs(v: number | null | undefined): string {
  if (v == null || v === 0) return "—";
  return v.toLocaleString();
}

function tierWord(t: string): string {
  return t === "critical"
    ? "🔴 Critical"
    : t === "high_need"
    ? "🟠 High need"
    : t === "watch"
    ? "🟡 Watch"
    : "🟢 Healthy";
}

/**
 * Inline ASCII bar used inside chatbot markdown. Renders as a fixed-width
 * filled block so it survives both the chatbot's custom renderer and any
 * future copy/paste. 20-char track keeps it visible on narrow phones.
 */
function inlineBar(value: number, max: number, width = 18): string {
  const pct = Math.max(0, Math.min(1, value / max));
  const filled = Math.round(pct * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

// ── Answer builders ──────────────────────────────────────────────────────────

function answerInvest(
  ix: DataIndex,
  parish: string | null
): ChatAnswer {
  const recs = topRecommendations(ix, 5, parish);
  if (recs.length === 0) {
    if (parish) {
      return {
        body: `I don't have any standing recommendations for **${parish} Parish** in the current dataset. That usually means none of its schools cross the CIR or URGENT thresholds, or the parish has no major LED-announced investment landing. You can still explore it on the [district map](/).`,
        citations: [],
        followups: [
          { label: "Show me top investments", query: "show me investments" },
          { label: "Statewide overview", query: "overall stats" },
        ],
      };
    }
    return {
      body: "I don't see any active recommendations in the data.",
      citations: [],
      followups: [{ label: "Help", query: "help" }],
    };
  }

  const lines: string[] = [];
  lines.push(
    parish
      ? `Here's where the data says to invest **in ${parish} Parish**:`
      : `Based on the data, the highest-priority places to invest in new or transformed schools are:`
  );
  lines.push("");

  recs.forEach((r, i) => {
    const investStr =
      r.led.totalInvestmentUsd > 0 ? fmtUsd(r.led.totalInvestmentUsd) : null;
    const jobsStr = r.led.totalJobs > 0 ? `${fmtJobs(r.led.totalJobs)} jobs` : null;
    lines.push(`### ${i + 1}. ${r.districtName} — priority **${r.priorityScore}**`);
    lines.push(`> ${r.headline}`);
    lines.push("");
    lines.push("**Why here:**");
    for (const w of r.why.slice(0, 4)) {
      lines.push(`- **${w.label}: ${w.value}** — ${w.evidence}`);
    }
    if (r.led.topCompany || investStr) {
      lines.push("");
      const company = r.led.topCompany ? `**${r.led.topCompany}**` : "Major investment";
      const piece = [company, investStr, jobsStr].filter(Boolean).join(" · ");
      lines.push(`**Investment context:** ${piece}`);
    }
    lines.push("");
    lines.push(`**What to build:** ${r.recommendedType}`);
    if (r.programHint) lines.push(`> ${r.programHint}`);
    lines.push("");
    lines.push(
      `_Centroid: ${r.centroid.lat.toFixed(3)}, ${r.centroid.lng.toFixed(3)} · ${
        r.focusSchoolCount
      } failing schools nearby._`
    );
    lines.push("");
  });

  const citations: ChatCitation[] = [];
  for (const r of recs.slice(0, 3)) {
    for (const inv of r.topInvestments) {
      if (inv.sourceUrl) {
        citations.push({
          label: `${inv.company} — LED press release`,
          url: inv.sourceUrl,
        });
      }
    }
  }
  const seen = new Set<string>();
  const dedupedCitations = citations.filter((c) =>
    seen.has(c.url) ? false : (seen.add(c.url), true)
  );

  return {
    body: lines.join("\n"),
    citations: dedupedCitations,
    followups: [
      { label: "Open the Build map", query: "__nav:/recommendations" },
      {
        label: `Tell me more about ${recs[0].districtName}`,
        query: `tell me about ${recs[0].districtName}`,
      },
      {
        label: "What investments are coming statewide?",
        query: "list all investments",
      },
    ],
  };
}

function answerDistrict(d: District, ix: DataIndex): ChatAnswer {
  const schools = d.geoid ? ix.schoolsByGeoid[d.geoid] ?? [] : [];
  const failingCount =
    schools.filter(
      (s) => s.letterGrade === "F" || s.letterGrade === "D"
    ).length;
  const lines: string[] = [];

  lines.push(`### ${d.name}`);
  lines.push(`${tierWord(d.healthTier)} · ${d.parish ?? "—"} Parish · ${d.schoolCount} schools`);
  lines.push("");

  lines.push("**Scores (0–100):**");
  lines.push(
    `- **Need ${d.scores.need?.toFixed(1) ?? "—"}** · ` +
      `**Opportunity ${d.scores.opportunity?.toFixed(1) ?? "—"}** · ` +
      `**Equity ${d.scores.equity?.toFixed(1) ?? "—"}** · ` +
      `**Intersection ${d.scores.intersection?.toFixed(1) ?? "—"}**`
  );
  if (d.scoreFactors?.intersection?.derivation) {
    lines.push(`  - _Intersection: ${d.scoreFactors.intersection.derivation}_`);
  }
  lines.push("");

  lines.push("**State intervention (2025 SINI):**");
  lines.push(
    `- ${d.sini.cir} CIR · ${d.sini.uir} UIR · ${d.sini.uin} UIN` +
      (d.intervention.onTrackExit
        ? ` · ${d.intervention.onTrackExit} on track to exit in 2026`
        : "")
  );
  lines.push(`- Letter grades: ${failingCount} schools rated D or F`);
  lines.push("");

  if (d.led.totalInvestmentUsd > 0) {
    lines.push("**Incoming investment:**");
    lines.push(
      `- ${fmtUsd(d.led.totalInvestmentUsd)} · ${fmtJobs(
        d.led.totalJobs
      )} projected jobs`
    );
    if (d.led.topCompany) {
      lines.push(
        `- Top project: **${d.led.topCompany}** (${fmtJobs(
          d.led.topCompanyJobs
        )} jobs)`
      );
    }
    if (d.led.sectors.length) {
      lines.push(`- Sectors: ${d.led.sectors.map((s) => s.replace(/_/g, " ")).join(", ")}`);
    }
  } else {
    lines.push("**Incoming investment:** None landing in this parish per LED records.");
  }

  if (d.bls.unempRate != null) {
    lines.push("");
    lines.push(
      `**Labor market:** Unemployment ${d.bls.unempRate.toFixed(1)}%${
        d.bls.unempYoyPct != null
          ? ` (${d.bls.unempYoyPct > 0 ? "+" : ""}${d.bls.unempYoyPct.toFixed(
              1
            )}% YoY)`
          : ""
      }`
    );
  }

  if (d.scoreFactors?.demographics) {
    const dem = d.scoreFactors.demographics;
    lines.push("");
    lines.push("**Parish context:**");
    if (dem.parishPopulation)
      lines.push(`- Population ${dem.parishPopulation.toLocaleString()}`);
    if (dem.medianHouseholdIncome)
      lines.push(`- Median income $${dem.medianHouseholdIncome.toLocaleString()}`);
    if (dem.povertyRate != null)
      lines.push(
        `- Poverty rate ${dem.povertyRate.toFixed(1)}%${
          dem.povertySource ? ` (${dem.povertySource})` : ""
        }`
      );
  }

  // Highlight worst schools for navigation hints
  const worst = schools
    .filter((s) => s.interventionUrgency === "CRITICAL")
    .slice(0, 3);
  if (worst.length) {
    lines.push("");
    lines.push("**Schools flagged CRITICAL here:**");
    for (const s of worst) {
      lines.push(
        `- ${s.name} — ${s.letterGrade ?? "—"} · SPS ${s.sps2025 ?? "—"} · ${
          s.sini_short ?? "—"
        }`
      );
    }
  }

  const rec = ix.recommendationsByDistrictId.get(d.id);
  const followups: ChatAction[] = [];
  if (rec) {
    followups.push({
      label: "Why open a new school here?",
      query: `where should we invest in ${d.parish}`,
    });
  }
  if (worst.length) {
    followups.push({
      label: `Why is ${worst[0].name} critical?`,
      query: worst[0].name,
    });
  }
  followups.push({
    label: "Open on the map",
    query: `__nav:/?district=${d.geoid ?? ""}`,
  });

  return {
    body: lines.join("\n"),
    citations: [],
    followups,
  };
}

function answerSchool(school: PublicSchool, ix: DataIndex): ChatAnswer {
  const lines: string[] = [];
  lines.push(`### ${school.name}`);
  lines.push(
    `${school.schoolSystem} · Grades ${school.gradeConfig ?? "—"}${
      school.address ? ` · ${school.address}` : ""
    }`
  );
  lines.push("");

  lines.push(
    `**${school.letterGrade ?? "—"} (SPS ${school.sps2025 ?? "—"})**` +
      (school.interventionUrgency
        ? ` · 🚨 ${school.sini_short ?? school.interventionUrgency}`
        : "")
  );

  if (school.spsTrend && Object.keys(school.spsTrend).length > 1) {
    const yrs = Object.keys(school.spsTrend).sort();
    const seq = yrs
      .map((y) => `${y}: ${school.spsTrend?.[y]?.toFixed(1)}`)
      .join(" → ");
    lines.push(`SPS trend: ${seq}`);
  }
  lines.push("");

  if (school.sini?.label) {
    lines.push(`**SINI label:** ${school.sini.label}`);
    if (school.sini.equity_subgroups) {
      lines.push(`Flagged subgroups: ${school.sini.equity_subgroups}`);
    }
    if (school.onTrackExit) {
      lines.push(`✅ On track to exit intervention in 2026.`);
    }
    lines.push("");
  }

  if (school.scoreFactors) {
    lines.push("**Why these scores?**");
    for (const k of ["need", "opportunity", "equity"] as const) {
      const b = school.scoreFactors[k];
      lines.push("");
      lines.push(
        `*${k[0].toUpperCase() + k.slice(1)} ${
          b.score?.toFixed(1) ?? "—"
        }* — ${b.formula}`
      );
      for (const f of b.factors) {
        const val =
          f.value != null
            ? f.unit === "%"
              ? `${f.value}%`
              : `${f.value}${f.unit ? " " + f.unit : ""}`
            : "—";
        lines.push(`- ${f.label}: **${val}** · ${f.context}`);
      }
      if (b.booster && b.booster.boost != null) {
        lines.push(
          `- _${b.booster.label}: ${b.booster.boost > 0 ? "+" : ""}${
            b.booster.boost
          } · ${b.booster.context}_`
        );
      }
    }
    if (school.scoreFactors.intersection?.derivation) {
      lines.push("");
      lines.push(
        `**Intersection:** ${school.scoreFactors.intersection.derivation}`
      );
    }
  }

  if (school.ledTopCompany) {
    lines.push("");
    lines.push(
      `**Parish-level investment context:** ${school.ledTopCompany}${
        school.ledTotalJobs ? ` · ${fmtJobs(school.ledTotalJobs)} jobs` : ""
      } landing in ${school.parish}. This is what drives the school's Opportunity score.`
    );
  }

  const followups: ChatAction[] = [
    {
      label: `Tell me about ${school.schoolSystem}`,
      query: school.schoolSystem,
    },
    {
      label: `Open ${school.name} on the map`,
      query: `__nav:/?focus=school:${encodeURIComponent(school.id)}`,
    },
  ];
  if (school.parish) {
    followups.push({
      label: `What investments are in ${school.parish}?`,
      query: `investments in ${school.parish}`,
    });
  }

  return { body: lines.join("\n"), citations: [], followups };
}

function answerInvestments(
  ix: DataIndex,
  parish: string | null
): ChatAnswer {
  const list = parish
    ? ix.investmentsByParish.get(parish) || []
    : ix.investments;
  if (list.length === 0) {
    return {
      body: parish
        ? `No LED-tracked investments landing in **${parish} Parish**.`
        : "No LED investments in the dataset.",
      citations: [],
      followups: [{ label: "Show all investments", query: "list all investments" }],
    };
  }

  const sorted = [...list].sort(
    (a, b) => (b.investmentUsd ?? 0) - (a.investmentUsd ?? 0)
  );

  const lines: string[] = [];
  lines.push(
    parish
      ? `**LED investments in ${parish} Parish:**`
      : `**Verified LED investments across Louisiana (${list.length}):**`
  );
  lines.push("");
  for (const inv of sorted.slice(0, parish ? 10 : 8)) {
    const headline = `**${inv.company}** — ${fmtUsd(inv.investmentUsd)}${
      inv.totalJobs ? ` · ${fmtJobs(inv.totalJobs)} jobs` : ""
    }`;
    lines.push(`- ${headline}`);
    const meta = [
      inv.parish ? `${inv.parish} Parish` : null,
      inv.sector ? inv.sector.replace(/_/g, " ") : null,
      inv.announcedDate,
      inv.avgSalary ? `avg salary $${inv.avgSalary.toLocaleString()}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    if (meta) lines.push(`  _${meta}_`);
    if (inv.notes) lines.push(`  > ${inv.notes}`);
  }

  let totalUsd = 0;
  let totalJobs = 0;
  for (const inv of list) {
    totalUsd += inv.investmentUsd ?? 0;
    totalJobs += inv.totalJobs ?? 0;
  }
  lines.push("");
  lines.push(
    `**Total${parish ? "" : " (statewide)"}:** ${fmtUsd(totalUsd)} · ${fmtJobs(totalJobs)} projected jobs`
  );

  const citations: ChatCitation[] = [];
  const seen = new Set<string>();
  for (const inv of list) {
    if (inv.sourceUrl && !seen.has(inv.sourceUrl)) {
      seen.add(inv.sourceUrl);
      citations.push({ label: `${inv.company} — LED press release`, url: inv.sourceUrl });
    }
    if (citations.length >= 6) break;
  }

  return {
    body: lines.join("\n"),
    citations,
    followups: [
      {
        label: "Where should we build new schools?",
        query: "where should we invest in schools",
      },
      ...(parish
        ? [
            {
              label: `How is ${parish} Parish doing?`,
              query: `tell me about ${parish}`,
            },
          ]
        : []),
    ],
  };
}

function answerCompare(a: string, b: string, ix: DataIndex): ChatAnswer {
  const da = ix.districtsByParish.get(a)?.[0];
  const db = ix.districtsByParish.get(b)?.[0];
  if (!da || !db) {
    return {
      body: `I couldn't find both parishes in the data (${a} vs ${b}).`,
      citations: [],
      followups: [],
    };
  }
  const lines: string[] = [];
  lines.push(`### ${da.parish} vs ${db.parish}`);
  lines.push("");
  lines.push(`| Metric | ${da.parish} | ${db.parish} |`);
  lines.push(`|---|---|---|`);
  lines.push(`| Health tier | ${tierWord(da.healthTier)} | ${tierWord(db.healthTier)} |`);
  lines.push(
    `| Need | ${da.scores.need?.toFixed(1) ?? "—"} | ${db.scores.need?.toFixed(1) ?? "—"} |`
  );
  lines.push(
    `| Opportunity | ${da.scores.opportunity?.toFixed(1) ?? "—"} | ${db.scores.opportunity?.toFixed(1) ?? "—"} |`
  );
  lines.push(
    `| Equity | ${da.scores.equity?.toFixed(1) ?? "—"} | ${db.scores.equity?.toFixed(1) ?? "—"} |`
  );
  lines.push(
    `| Intersection | **${da.scores.intersection?.toFixed(1) ?? "—"}** | **${
      db.scores.intersection?.toFixed(1) ?? "—"
    }** |`
  );
  lines.push(
    `| CIR / UIR / UIN | ${da.sini.cir}/${da.sini.uir}/${da.sini.uin} | ${db.sini.cir}/${db.sini.uir}/${db.sini.uin} |`
  );
  lines.push(
    `| LED investment | ${fmtUsd(da.led.totalInvestmentUsd)} | ${fmtUsd(
      db.led.totalInvestmentUsd
    )} |`
  );
  lines.push(`| Top employer | ${da.led.topCompany ?? "—"} | ${db.led.topCompany ?? "—"} |`);

  return {
    body: lines.join("\n"),
    citations: [],
    followups: [
      { label: `Details: ${da.parish}`, query: `tell me about ${da.parish}` },
      { label: `Details: ${db.parish}`, query: `tell me about ${db.parish}` },
    ],
  };
}

function answerTopCritical(ix: DataIndex, n: number): ChatAnswer {
  const list = ix.topCritical.slice(0, n);
  const lines: string[] = [];
  lines.push(`**Top ${list.length} critical schools** — failing AND in the path of major investment:`);
  lines.push("");
  list.forEach((s, i) => {
    lines.push(
      `${i + 1}. **${s.name}** (${s.schoolSystem}) — ${s.letterGrade ?? "—"} · SPS ${
        s.sps2025 ?? "—"
      } · intersection **${s.scores?.intersection?.toFixed(1) ?? "—"}**`
    );
    if (s.ledTopCompany) {
      lines.push(`   _Parish investment: ${s.ledTopCompany}_`);
    }
  });
  return {
    body: lines.join("\n"),
    citations: [],
    followups: [
      {
        label: "Where should we invest in new schools?",
        query: "where should we invest in schools",
      },
    ],
  };
}

function answerStats(ix: DataIndex): ChatAnswer {
  const s = statewideStats(ix);
  const lines: string[] = [];
  lines.push("### Louisiana — at a glance");
  lines.push(`- **${s.schools.toLocaleString()}** schools across **${s.districts}** mapped districts in **${s.parishes}** parishes`);
  lines.push(`- **${s.cir}** CIR, **${s.uir}** UIR, **${s.uin}** UIN schools in 2025 SINI`);
  lines.push(`- **${s.criticalSchools}** schools tagged CRITICAL · **${s.urgentSchools}** URGENT`);
  lines.push(
    `- **${fmtUsd(s.totalInvestment)}** in verified LED-announced investment · **${fmtJobs(
      s.totalJobs
    )}** projected jobs (${s.investments} projects)`
  );
  lines.push("");
  lines.push(
    "_All numbers from LDOE 2025 files, BLS LAUS, Census/CHR demographics, and live LED press releases._"
  );
  return {
    body: lines.join("\n"),
    citations: [],
    followups: [
      { label: "Where should we build new schools?", query: "where to invest" },
      { label: "Top 5 critical schools", query: "top 5 critical" },
      { label: "All investments", query: "list all investments" },
    ],
  };
}

function answerHelp(): ChatAnswer {
  return {
    body: [
      "I can answer questions about Louisiana schools and economic investment using only the data this app already ships. Try things like:",
      "",
      "- **Where should we invest in new schools?**",
      "- **Where to build in Caddo?**",
      "- **Tell me about Richland Parish**",
      "- **Where are student barriers highest?**",
      "- **How are SpEd students doing in Orleans?**",
      "- **Which districts are improving the most?**",
      "- **Compare Richland, Caddo, and Orleans**",
      "- **Rayville Elementary**",
      "- **List investments in Ascension**",
      "- **Top 10 critical schools**",
      "- **Statewide overview**",
      "",
      "Every answer comes from local JSON — no external API calls, no model hallucination.",
    ].join("\n"),
    citations: [],
    followups: [
      { label: "Where should we invest?", query: "where should we invest in schools" },
      { label: "Statewide overview", query: "statewide overview" },
      { label: "Top 5 critical", query: "top 5 critical" },
    ],
  };
}

function answerUnknown(q: string, ix: DataIndex): ChatAnswer {
  // Try to make this maximally useful: suggest the closest district / parish.
  const parish = matchParish(ix, q);
  const dist = matchDistrict(ix, q);
  const schools = matchSchools(ix, q, 5);
  const lines: string[] = [];
  lines.push("I couldn't pick a clear intent from that — but here's what looks closest:");
  lines.push("");
  if (dist) lines.push(`- District: **${dist.name}** → ask "tell me about ${dist.name}"`);
  if (parish && !dist)
    lines.push(`- Parish: **${parish}** → ask "tell me about ${parish}"`);
  if (schools.length) {
    lines.push("- Schools that matched your text:");
    for (const s of schools.slice(0, 3))
      lines.push(`  - ${s.name} (${s.schoolSystem})`);
  }
  lines.push("");
  lines.push(`_Type "help" for example questions._`);
  return {
    body: lines.join("\n"),
    citations: [],
    followups: [
      { label: "Help", query: "help" },
      { label: "Where to invest?", query: "where should we invest" },
    ],
  };
}

// ── New: subgroup / barriers / improvement / 3-way compare ───────────────────

function answerSubgroup(
  ix: DataIndex,
  subgroup: string,
  parish: string | null
): ChatAnswer {
  const sub = subgroup as keyof NonNullable<District["barriers"]>["subgroupFlagCounts"];
  if (parish) {
    const d = ix.districtsByParish.get(parish)?.[0];
    if (!d || !d.barriers) {
      return {
        body: `I don't have subgroup data for **${parish}**.`,
        citations: [],
        followups: [{ label: "Statewide overview", query: "statewide" }],
      };
    }
    const count = d.barriers.subgroupFlagCounts[sub] ?? 0;
    const total = d.barriers.schoolsTotal;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    const lines = [
      `### ${subgroup} in ${parish} Parish`,
      "",
      `**${count} of ${total} schools** (${pct}%) separately flag ${subgroup} on the LDOE SINI report.`,
      "",
      "`" + inlineBar(pct, 100) + "`  " + pct + "%",
      "",
      "_Flagged means: this student group is performing badly enough that LDOE calls it out on its own, even if the school overall isn't failing._",
    ];
    return {
      body: lines.join("\n"),
      citations: [],
      followups: [
        {
          label: `Where is ${subgroup} flagged most?`,
          query: `which districts have the most ${subgroup}`,
        },
        { label: `Tell me about ${parish}`, query: `tell me about ${parish}` },
      ],
    };
  }

  // Statewide rollup
  const ranked = districtsBySubgroupShare(ix, sub, 8);
  if (ranked.length === 0) {
    return {
      body: `No districts flag ${subgroup} in the SINI data.`,
      citations: [],
      followups: [],
    };
  }
  const lines = [
    `**Districts where ${subgroup} is most flagged** (share of schools where this subgroup is failing on its own):`,
    "",
  ];
  const max = ranked[0].pct;
  for (const r of ranked) {
    const bar = inlineBar(r.pct, Math.max(max, 1));
    lines.push(
      `- **${r.district.name}** — ${r.count}/${r.district.barriers!.schoolsTotal} schools (${Math.round(
        r.pct
      )}%)  \`${bar}\``
    );
  }
  return {
    body: lines.join("\n"),
    citations: [],
    followups: [
      { label: "Where are barriers worst?", query: "where are barriers highest" },
      { label: "Statewide overview", query: "statewide" },
    ],
  };
}

function answerBarriers(ix: DataIndex, parish: string | null): ChatAnswer {
  if (parish) {
    const d = ix.districtsByParish.get(parish)?.[0];
    if (!d || !d.barriers) {
      return {
        body: `No barrier data for **${parish}**.`,
        citations: [],
        followups: [],
      };
    }
    const counts = d.barriers.subgroupFlagCounts;
    const total = d.barriers.schoolsTotal;
    const lines = [
      `### Student barriers in ${parish} Parish`,
      "",
      `**Avg Barrier Index: ${d.barriers.avgBarrierIndex?.toFixed(0) ?? "—"} / 100**`,
      d.ml?.dominantCluster
        ? `Dominant ML archetype: _${d.ml.dominantCluster}_`
        : "",
      "",
      "**Subgroup access gaps (share of schools flagging each):**",
    ];
    const rows = Object.entries(counts)
      .map(([k, v]) => ({
        key: k,
        count: v,
        pct: total > 0 ? Math.round((v / total) * 100) : 0,
      }))
      .sort((a, b) => b.pct - a.pct);
    const max = rows[0]?.pct || 1;
    for (const r of rows) {
      if (r.count === 0) continue;
      lines.push(
        `- **${r.key}**: ${r.count} school${r.count === 1 ? "" : "s"} (${r.pct}%) \`${inlineBar(
          r.pct,
          Math.max(max, 1),
          14
        )}\``
      );
    }
    return {
      body: lines.join("\n"),
      citations: [],
      followups: [
        { label: `Tell me about ${parish}`, query: `tell me about ${parish}` },
        { label: "Where are barriers worst statewide?", query: "where are barriers highest" },
      ],
    };
  }

  const ranked = districtsByBarrierIndex(ix, 10);
  const lines = [
    "**Districts with the most stacked student barriers** (poverty + subgroup flags + housing instability):",
    "",
  ];
  const max = ranked[0]?.idx || 1;
  for (const r of ranked) {
    lines.push(
      `- **${r.district.name}** — ${r.idx.toFixed(0)}/100  \`${inlineBar(
        r.idx,
        Math.max(max, 1)
      )}\``
    );
  }
  lines.push("");
  lines.push(
    "_Index is a transparent formula: 0.30·poverty + 0.25·subgroup count + 0.15·Econ-Disadv + 0.10·SpEd + 0.10·ELL + 0.10·Homeless. Higher = more barriers._"
  );
  return {
    body: lines.join("\n"),
    citations: [],
    followups: [
      {
        label: "Open the Barriers map",
        query: "__nav:/?view=barriers",
      },
      { label: "Where should we build?", query: "where should we invest" },
    ],
  };
}

function answerImprovement(
  ix: DataIndex,
  direction: "best" | "worst"
): ChatAnswer {
  const ranked = districtsByImprovement(ix, direction, 8);
  if (ranked.length === 0) {
    return {
      body: "No improvement-probability data available.",
      citations: [],
      followups: [],
    };
  }
  const lines = [
    direction === "best"
      ? "**Districts most likely to recover** (ML logistic-regression probability across SINI schools):"
      : "**Districts least likely to recover on their own**:",
    "",
  ];
  for (const r of ranked) {
    lines.push(
      `- **${r.district.name}** — ${r.prob.toFixed(0)}% \`${inlineBar(r.prob, 100)}\``
    );
  }
  lines.push("");
  lines.push(
    "_Trained on LDOE-labeled on-track-to-exit schools. Features: SPS, trend, intervention severity, parish poverty, subgroup flags. No LLM._"
  );
  return {
    body: lines.join("\n"),
    citations: [],
    followups: [
      {
        label: direction === "best" ? "Who is at most risk?" : "Who is most likely to recover?",
        query:
          direction === "best"
            ? "which districts are declining the most"
            : "which districts are improving the most",
      },
    ],
  };
}

function answerCompareMany(parishes: string[], ix: DataIndex): ChatAnswer {
  const ds = parishes
    .map((p) => ix.districtsByParish.get(p)?.[0])
    .filter((d): d is District => !!d);
  if (ds.length < 2) {
    return {
      body: `I couldn't resolve all of: ${parishes.join(", ")}.`,
      citations: [],
      followups: [],
    };
  }
  const lines = [`### Comparing ${ds.map((d) => d.parish).join(" · ")}`, ""];
  // Header row
  lines.push(`| Metric | ${ds.map((d) => d.parish).join(" | ")} |`);
  lines.push(`|${"---|".repeat(ds.length + 1)}`);
  const row = (label: string, vals: (string | number | null | undefined)[]) =>
    `| ${label} | ${vals.map((v) => v ?? "—").join(" | ")} |`;
  lines.push(row("Health tier", ds.map((d) => tierWord(d.healthTier))));
  lines.push(row("Need", ds.map((d) => d.scores.need?.toFixed(1))));
  lines.push(row("Opportunity", ds.map((d) => d.scores.opportunity?.toFixed(1))));
  lines.push(row("Equity", ds.map((d) => d.scores.equity?.toFixed(1))));
  lines.push(
    row("Intersection", ds.map((d) => `**${d.scores.intersection?.toFixed(1) ?? "—"}**`))
  );
  lines.push(
    row(
      "CIR/UIR/UIN",
      ds.map((d) => `${d.sini.cir}/${d.sini.uir}/${d.sini.uin}`)
    )
  );
  lines.push(
    row(
      "Barrier Index",
      ds.map((d) => d.barriers?.avgBarrierIndex?.toFixed(0))
    )
  );
  lines.push(
    row(
      "Improvement %",
      ds.map((d) =>
        d.ml?.avgImprovementProbability != null
          ? `${d.ml.avgImprovementProbability.toFixed(0)}%`
          : "—"
      )
    )
  );
  lines.push(row("LED total", ds.map((d) => fmtUsd(d.led.totalInvestmentUsd))));
  return {
    body: lines.join("\n"),
    citations: [],
    followups: ds.slice(0, 4).map((d) => ({
      label: `Details: ${d.parish}`,
      query: `tell me about ${d.parish}`,
    })),
  };
}

// ── Public entry point ───────────────────────────────────────────────────────

export async function answer(question: string): Promise<ChatAnswer> {
  const ix = await getDataIndex();
  const intent = detectIntent(question, ix);
  switch (intent.type) {
    case "invest":
      return answerInvest(ix, intent.parish);
    case "district":
      return answerDistrict(intent.district, ix);
    case "school":
      // If only one school matched well, give the full school answer
      if (intent.matches.length === 1) return answerSchool(intent.matches[0], ix);
      // Multiple matches — disambiguate
      return {
        body: [
          `I found a few schools that match "${intent.query}":`,
          "",
          ...intent.matches.map(
            (s, i) => `${i + 1}. **${s.name}** (${s.schoolSystem})`
          ),
          "",
          "_Reply with the full school name to drill in._",
        ].join("\n"),
        citations: [],
        followups: intent.matches.slice(0, 4).map((s) => ({
          label: s.name,
          query: s.name,
        })),
      };
    case "investments":
      return answerInvestments(ix, intent.parish);
    case "compareParish":
      return answerCompare(intent.a, intent.b, ix);
    case "compareMany":
      return answerCompareMany(intent.parishes, ix);
    case "subgroup":
      return answerSubgroup(ix, intent.subgroup, intent.parish);
    case "barriers":
      return answerBarriers(ix, intent.parish);
    case "improvement":
      return answerImprovement(ix, intent.direction);
    case "topCritical":
      return answerTopCritical(ix, intent.n);
    case "stats":
      return answerStats(ix);
    case "help":
      return answerHelp();
    default:
      return answerUnknown(intent.query, ix);
  }
}

// Preload index on import (fire & forget) for faster first answer.
if (typeof window !== "undefined") {
  void getDataIndex().catch(() => {});
}
