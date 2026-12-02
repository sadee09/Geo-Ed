# A Decision-Ready Intelligence Layer for Louisiana Schools

**Proposal — DevDays EdTech Data Challenge**

---

## The problem

Louisiana has a **data problem, not a data shortage.** Every fact needed to make smart education decisions is already public:

- **LDOE** publishes school performance scores every year
- **Census / CHR** publishes poverty, income, and population by parish
- **BLS** publishes employment and wages by metro area
- **LED** announces every major investment in the state

None of it talks to each other. A school board in Richland Parish has no way to see, in a single view, that Meta just announced **$10B and 5,000 jobs** in their backyard, that **30% of children in the parish live in poverty**, and that **8 of their 12 schools are officially failing** — at the same time.

**That's the gap we close.**

---

## What we built

An interactive web app + data chatbot that surfaces the "magic intersection" — where school need, incoming economic investment, and student equity overlap.

### Three things stakeholders can actually do

| Action | How |
|---|---|
| **See where the urgency is** | Color-coded map of all 69 Louisiana unified school districts by health tier (Critical → Healthy) |
| **Understand why each score is what it is** | Click any district or school for a transparent factor breakdown — every number traces to a published source |
| **Decide where to build next** | A separate "Where to Build" map ranks 34 candidate locations by data-backed priority, with the failing schools and incoming investments that drive each pick |

### And a fourth: ask anything

A floating data assistant (⌘K) answers questions in plain English using **only the local dataset** — no API keys, no model hallucination. Every answer cites its sources.

> *"Where should we invest in new schools?"*
> *"How is Richland doing?"*
> *"Compare Caddo and Orleans"*

---

## The Four-Quadrant Decision Model

Every parish lands in one of four buckets along two axes — **how badly schools need help** and **how much economic demand is landing nearby**:

```
                  HIGH OPPORTUNITY (big jobs coming)
                                │
   BUILD / TRANSFORM            │            EXPAND / ADAPT
   (Richland — Meta + failing   │            (Ascension — good schools,
    schools; Caddo — AWS +      │             needs new programs for
    24 failing schools)         │             Hyundai Steel pipeline)
                                │
   ─────────────────────────────┼─────────────────────────────
                                │
   IMPROVE EXISTING             │            MAINTAIN
   (most of Louisiana —         │            (watch, don't intervene yet)
    schools urgently            │
    need help, no big           │
    new jobs yet)               │
                                │
                  LOW OPPORTUNITY
```

---

## Three scores, transparently sourced

For every parish, district, and individual school we compute:

### **Need** (0–100)
> How badly does this area need intervention?

- 50% × School Performance Score (LDOE 2025)
- 30% × Poverty rate (Census / CHR)
- 20% × 4-year SPS trend
- + State intervention boost: **CIR +15 · UIR +8 · UIN +4**, on-track-to-exit −5

### **Opportunity** (0–100)
> How much economic demand is landing here?

- 60% × Projected jobs from LED-announced projects in the parish
- 40% × MSA unemployment trend (BLS LAUS)

### **Equity** (0–100)
> Will local kids actually benefit, or will jobs go to outsiders?

- 50% × Free/Reduced Lunch %
- 30% × Parish poverty rate
- 20% × Special Education %
- + Equity subgroup boost (max +15)

### **Intersection** = Need × Opportunity ÷ 100
> **The magic number.** Only high when failing schools sit in the path of major investment. **Richland leads the state at 42.3.**

---

## What the data backs up

After cleaning and joining six public sources:

- **1,262 schools** with full grade, score, intervention status, and lat/lon
- **123 districts** rolled up from those schools (city districts + charters + RSD separated correctly)
- **13 verified LED investments** spanning **$67B in capital** and **23,000+ projected jobs** — every record cites a live LED press-release URL
- **646 schools** on LDOE's 2025 SINI list, parsed for severity and equity subgroups
- **34 ranked recommendations** for where to build new or transformed schools

### The headline finding

> **Richland Parish is Louisiana's most acute Build/Transform candidate.**
> 8 CIR schools, 30.5% child poverty, $10B Meta AI data center landing — intersection score 42.3, the only district that crosses our CRITICAL threshold.
> **Ascension** ($5.8B Hyundai + $4B CF Industries) and **Caddo** ($6B AWS share, 24 failing schools) follow.

---

## Glossary & rationale — every term, every weight, why

### LDOE intervention labels (the CIR / UIR / UIN system)

Louisiana Department of Education classifies struggling schools under federal ESSA rules. These aren't our labels — they're the state's official designations, which is why we trust them as inputs.

- **CIR — Comprehensive Intervention Required.** The most severe tier. Bottom 5% of Title I schools statewide, or any high school graduating <68%. **Weight: +15 to Need.** A CIR school is in active state-mandated turnaround — it is, by definition, failing.
- **UIR — Urgent Intervention Required (subgroup).** A specific student group (e.g. economically disadvantaged, SpEd, Black, Hispanic) is performing at CIR-level even if the school overall isn't. **Weight: +8.** Less severe than CIR but signals equity failure — the school works for some kids, not others.
- **UIN — Urgent Intervention Needed (academics).** A subgroup is chronically low-performing in a specific subject. **Weight: +4.** Earliest warning tier.
- **On-track-to-exit: −5.** A school previously labeled but now improving — we *reduce* need because intervention is already working. Rewarding momentum prevents us from over-prioritizing places that are already fixing themselves.

**Why these weights?** They mirror the state's own severity ordering (CIR > UIR > UIN) at roughly 4:2:1, which matches how LDOE itself allocates turnaround dollars. We didn't invent the hierarchy; we encoded it.

### Why poverty matters — and why it's weighted the way it is

Poverty is the single strongest external predictor of school performance in every published education study (Coleman 1966 onward). It shows up in **two** of our three scores, deliberately:

- **In Need (30%)** — child poverty rate (Census SAIPE / CHR). High-poverty areas need more resources to reach the same outcomes. Without this, Need would just mirror test scores and miss the *why*.
- **In Equity (30% parish poverty + 50% Free/Reduced Lunch + 20% SpEd)** — captures whether the *kids who live here* are the ones who'd benefit from new investment. A parish can have failing schools full of middle-class kids (rare) or failing schools full of kids in poverty (the urgent case). Equity separates them.

**Why FRL is the biggest Equity input (50%):** FRL % is the cleanest school-level proxy for student economic status that LDOE publishes for every school. Parish poverty is a coarser geographic measure; FRL is per-school and self-reported through federal lunch programs — much more granular.

### Why the three scores, and why this specific math

We needed to answer three different questions, and one number can't answer all three:

| Score | Question it answers | Why it exists |
|---|---|---|
| **Need** | "Where are kids being failed *right now*?" | Pure problem signal. Combines outcomes (SPS 50%), context (poverty 30%), and direction (trend 20%) so a school that's bad-and-getting-worse outranks one that's bad-but-improving. |
| **Opportunity** | "Where is the economy about to change?" | Forward-looking. LED jobs (60%) is the leading indicator — a $10B announcement reshapes a parish years before BLS unemployment (40%) catches up. |
| **Equity** | "Will local kids actually get the jobs?" | Without this, you'd recommend building schools next to data centers staffed by out-of-state engineers. Equity forces the question: is the local student body positioned to benefit? |
| **Intersection = Need × Opportunity ÷ 100** | "Where does urgency collide with possibility?" | **Multiplicative on purpose.** If Need is high but Opportunity is zero, building won't change outcomes (no jobs to train for). If Opportunity is high but Need is zero, existing schools are already serving the workforce. Only when *both* are high does new investment compound. Addition would let one mask the other; multiplication forces both to matter. |

### Why SPS gets 50% of Need, trend gets 20%

SPS (School Performance Score) is LDOE's own A–F composite — assessments, growth, graduation, ACT, dropout. It's already a weighted blend of everything that matters academically, so it deserves the largest single slice. But a static score is a snapshot; the **4-year trend** tells us whether the snapshot is the floor or the ceiling. A school at SPS 55 falling is a crisis; a school at SPS 55 rising is a success story we shouldn't interrupt.

### Why we came up with this

The honest origin: a school board member in a rural parish can't read a 400-page LDOE report, cross-reference Census tables, watch LED press releases, and pull BLS data in time to vote on a bond issue. **The information exists; the synthesis doesn't.**

Every existing "education dashboard" we found did one of two things wrong:
1. Showed only school data (ignoring that a $10B Meta announcement next door changes everything), or
2. Showed only economic data (ignoring that jobs without prepared students = jobs leaving the parish).

The intersection of those two datasets is where real decisions live — and nobody was computing it. So we did.

---

## What makes this defensible

Most "education dashboards" are decorative. This one is auditable.

1. **No fabricated data.** When the LED press release didn't state a jobs number, we store `null` instead of inventing one. The pipeline was rewritten mid-project after we caught three fabricated investment entries with fake URLs — those are now removed and the data policy is enforced in code.
2. **Honest labels.** When the Census API key wasn't available, we fell back to County Health Rankings. The poverty field is explicitly labeled `child_poverty_rate` (SAIPE), not the misleading "poverty_rate" it would have been.
3. **Every number is traceable.** Click any LED tooltip → opens the original press release. Open any score card → see the underlying inputs (SPS, poverty, trend, CIR count) with weights.
4. **The chatbot doesn't hallucinate.** It runs entirely against the shipped JSON. If the data doesn't say it, the chatbot won't either. Zero API keys, zero LLM calls, zero rate limits.

---

## Who this is for

| Audience | What they get |
|---|---|
| **School boards** | Quantified case for new capacity in their parish, ranked against the state |
| **Charter operators** | Map of underserved zones where incoming jobs justify aligned programs |
| **Funders** (e.g. New Schools for Louisiana) | Side-by-side parish comparison and ROI-aligned priority ranking |
| **LDOE** | Statewide rollup of where 2025 intervention status meets economic transformation |
| **Local journalists / community** | Verified, citable evidence — every number with its source URL |

---

## The stack (short version)

- **Backend** — Python pipeline that fetches and joins LDOE, Census/CHR, BLS, and LED. One artifact: `frontend_dataset.json`.
- **Frontend** — Next.js 16 + React 19 + Leaflet + TypeScript. Static site, Vercel-deployable in 3 minutes.
- **Chatbot** — local intent parser + indexed lookups. No API keys. Cites sources on every answer.
- **Cost to run** — $0. Data refreshes are a single `./start.sh build`.

---

## What's still left to build

| Idea | Effort |
|---|---|
| AI-generated per-district narratives (offline batch using a real LLM) — slots already wired in the data model (`ai_summary`, `ai_recommendations`) | half a day |
| Census API integration to replace CHR fallback (free key) | 1 hour |
| NCES EDGE join for the ~14% of schools missing coordinates | 2 hours |
| Per-parish demographic deep-dive page | half a day |
| Public-facing /api endpoints for partner orgs to consume the dataset | 1 day |

---

## To run it

```bash
./start.sh           # http://localhost:3000
```

That's it. Click any polygon, click any school marker, press ⌘K to ask the data anything.

To deploy to Vercel: see `nexusdevdays/README.md` and `STRUCTURE.md` in this repo.

---

*All data: LDOE Data & Reports · Census Bureau ACS / TIGER · BLS Public Data API v2 · County Health Rankings 2024 · Louisiana Economic Development press releases. Every record carries its source URL.*
