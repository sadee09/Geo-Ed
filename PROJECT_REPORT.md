# GeoEd: Louisiana School District Intelligence Platform
### A Decision-Ready, Transparent, Data-Backed Tool for Education Investment

---

## Executive Summary

GeoEd is an interactive web application that answers one question that no existing tool answers today:

> **Where in Louisiana should we build, transform, or invest in schools — and why, backed by verifiable data?**

It does this by joining six public datasets — school performance, poverty, unemployment, economic investment, intervention status, and student equity — into a single, transparent intelligence layer. Every number traces to a published source. Every score can be decomposed into its inputs. Every recommendation is auditable.

The result is not another dashboard. It is a **decision tool** — built for school boards, charter operators, funders, and policymakers who need to act, not just observe.

---

## The Problem We Solve

Louisiana has a data abundance problem. The following facts are all publicly available:

- **LDOE** publishes School Performance Scores (SPS) every year for every school
- **Census / County Health Rankings** publish poverty, income, and population by parish
- **Bureau of Labor Statistics** publishes employment and wage trends by metro area
- **Louisiana Economic Development (LED)** announces every major economic investment in the state

None of it talks to each other. A school board in Richland Parish has no way to see — in a single view — that Meta just announced **$10 billion and 5,000 jobs** in their backyard, that **30.5% of children in the parish live in poverty**, and that **8 of their 12 schools are on the state's failing schools list** — simultaneously.

That is the gap GeoEd closes.

---

## What GeoEd Provides

### 1. Interactive District Health Map

A full-state choropleth map of all **123 Louisiana school districts**, color-coded by health tier. Click any district polygon to instantly see:

- Health tier and composite score
- All four dimension scores (Need, Opportunity, Equity, Intersection)
- Full transparent score breakdown — every factor, weight, and source
- 2025 intervention status (CIR / UIR / UIN counts)
- Incoming economic investment and projected jobs
- Labor market data (unemployment rate and year-over-year trend)
- Parish demographics (population, median income, poverty rate)
- AI-generated summary and recommendations (where available)
- A list of every school in the district, sorted by intervention urgency

### 2. School-Level Pin Map

When a district is selected, **1,048 individual schools** appear as color-coded pins on the map. Click any pin to see:

- School name, letter grade (A–F), and 2025 SPS score
- 4-year SPS trend chart (2022–2025)
- LDOE intervention label (Comprehensive Intervention Required, Urgent Intervention Required, etc.)
- Flagged equity subgroups (e.g., Black or African American, Economically Disadvantaged, Students with Disabilities)
- Whether the school is on track to exit intervention in 2026
- Free/Reduced Lunch % and Special Education % (where available)
- Full score reasoning cards — Need, Opportunity, Equity, and Intersection — with every input exposed
- Parish-level economic investment context

### 3. Where to Build — Ranked Recommendations

A separate view ranks **34 candidate locations** across Louisiana by data-backed investment priority. Each recommendation includes:

- Priority score and investment bucket (Build/Transform, Improve Existing, Expand/Adapt, Maintain)
- The headline finding in plain English
- The specific failing schools driving the recommendation
- The economic investments landing nearby
- Recommended school type and program focus

### 4. Top 15 Critical Schools Sidebar

A persistent list of the 15 most urgent individual schools in the state, ranked by intersection of failing performance and incoming economic demand. This gives any visitor an immediate entry point — no map navigation required.

### 5. Transparent Score Reasoning

Every single score — at district and school level — is fully decomposable. Click "Why these scores?" on any entity and see:

- The exact formula used
- Each factor with its raw value, weight, and unit
- Booster adjustments (intervention status bonuses)
- Grade mix breakdown for Need scores
- Derivation formula for Intersection

No black boxes. Every number has a source.

---

## The Four-Score Model

### Score 1: Need (0–100)
*How badly does this school or district need intervention?*

| Factor | Weight | Source |
|--------|--------|--------|
| School Performance Score (inverted: 120 − SPS) | 50% | LDOE 2025 |
| Parish poverty rate | 30% | Census SAIPE / CHR 2024 |
| 4-year SPS trend (2022–2025) | 20% | LDOE historical |

**Boosters applied on top of base score:**
- Comprehensive Intervention Required (CIR, all students): **+15 points**
- Urgent Intervention Required (UIR): **+8 points**
- Underperforming in Need (UIN): **+4 points**
- On track to exit intervention in 2026: **−5 points**

*Why this formula:* Raw SPS alone misses two critical signals — a school can have an improving SPS but still sit in deep poverty, and a school can be at 60 SPS but officially designated for comprehensive intervention. The booster system captures the LDOE's own judgment.

---

### Score 2: Opportunity (0–100)
*How much economic demand is landing in this area?*

| Factor | Weight | Source |
|--------|--------|--------|
| Projected jobs from LED-announced investments | 60% | LED press releases (verified URLs) |
| MSA unemployment trend (year-over-year change) | 40% | BLS LAUS API |

*Why this formula:* A school in a parish receiving $10B in new investment operates in a fundamentally different future than one in a parish with no inbound capital. The unemployment trend captures whether the local labor market is tightening (good) or softening (bad). Together they answer: will there be jobs for graduates here in 5–10 years?

---

### Score 3: Equity (0–100)
*Will the students who need it most actually benefit?*

| Factor | Weight | Source |
|--------|--------|--------|
| Free/Reduced Lunch percentage | 50% | LDOE school directory |
| Parish poverty rate | 30% | Census SAIPE / CHR 2024 |
| Special Education percentage | 20% | LDOE school directory |

**Booster:** +3 points per flagged equity subgroup (max +15). Subgroups are drawn from the LDOE SINI designation and include: Black or African American, Economically Disadvantaged, Hispanic/Latino, English Learners, Students with Disabilities.

*Why this score:* Economic investment landing near schools means nothing if the students are too underserved to access it. A high Equity score flags where underserved populations are concentrated — ensuring recommendations prioritize schools where intervention will have the greatest distributive impact.

---

### Score 4: Intersection (0–100) — The Core Signal
*The "magic number": where urgent need meets real incoming opportunity.*

```
Intersection = (Need × Opportunity) ÷ 100
```

This is deliberately strict. A school with Need = 90 but Opportunity = 5 scores 4.5 — not a priority for new investment because there's nowhere for graduates to go. A school with Opportunity = 80 but Need = 20 scores 16 — the area is thriving and doesn't need emergency intervention.

**Only a genuinely failing school in the direct path of major economic investment produces a high Intersection score.**

**Top Intersection scores in Louisiana (2025):**
| District | Score | Why |
|----------|-------|-----|
| Richland Parish | **42.3** | 8 CIR schools + $10B Meta AI data center |
| Madison Parish | 22.4 | Severe need + regional investment |
| Special School District | 22.6 | High need + statewide opportunity signal |

Richland Parish is the only district to cross the **CRITICAL threshold** — it is the clearest Build/Transform candidate in the state.

---

## The Four Investment Buckets

Every school and district is classified into one of four action categories:

| Bucket | Condition | What it means |
|--------|-----------|---------------|
| **Build / Transform** | High Need + High Opportunity | New school or major redesign. Jobs are coming; the community cannot afford to wait on incremental fixes. |
| **Improve Existing** | High Need + Low Opportunity | No major investment inbound yet, but schools are failing now. Urgent support for current buildings and staff. |
| **Expand / Adapt** | Low Need + High Opportunity | Good schools, but incoming jobs demand new aligned programs (e.g., manufacturing pipelines, data center technicians). |
| **Maintain** | Low Need + Low Opportunity | Healthy. Monitor annually. No immediate action required. |

---

## Health Tiers — The Color System

The map uses a four-tier color system for districts and a parallel urgency system for individual schools.

### District Health Tiers

| Tier | Color | Hex | Meaning |
|------|-------|-----|---------|
| **Critical** | Red | `#dc2626` | Highest CIR/UIR counts AND high intersection score. Requires immediate, large-scale intervention. **1 district** (Richland). |
| **High Need** | Deep Orange | `#ea580c` | Significant intervention burden. Multiple failing schools, elevated poverty. Action required. **33 districts.** |
| **Watch** | Amber | `#f59e0b` | Moderate concerns. Trending toward need if unchecked. Monitor closely. **40 districts.** |
| **Healthy** | Green | `#16a34a` | Performance and equity metrics within acceptable range. Maintain current trajectory. **49 districts.** |

### School Pin Urgency Colors

Individual school pins use the LDOE's own intervention classification:

| Urgency | Color | Hex | LDOE Status |
|---------|-------|-----|-------------|
| **CRITICAL** | Red | `#dc2626` | CIR — Comprehensive Intervention Required (all students failing) |
| **URGENT** | Orange | `#ea580c` | UIR — Urgent Intervention Required (multiple subgroups) |
| **WATCH** | Amber | `#f59e0b` | UIN — Underperforming in Need (one subgroup) |
| **NONE** | Green | `#10b981` | No active intervention designation |

Pin size also encodes urgency: **CRITICAL pins are larger** (radius 7 vs 5) so they are immediately visible at any zoom level.

When you click a school pin, it **highlights with a white ring and grows** so you always know which school's data is showing in the panel.

---

### Why a Green Pin Does Not Mean a Good School — Understanding the Two Color Systems

This is one of the most important things to understand when reading the map.

**The pin color and the trend bar colors inside the detail panel measure two completely different things.** They will often disagree — and that disagreement is meaningful, not a bug.

#### What "Intervention" Actually Means

Every year, Louisiana's Department of Education (LDOE) reviews every school and asks: *is this school failing its students badly enough that the state needs to step in?* Schools that meet certain failure thresholds get placed on the **Schools in Need of Intervention (SINI)** list. There are three levels:

- **CIR (Comprehensive Intervention Required)** — the school is failing students overall, across all groups. The most severe designation. The state can take over the school.
- **UIR (Urgent Intervention Required)** — the school is failing specific student subgroups (e.g., Black students, economically disadvantaged students) at an urgent level.
- **UIN (Underperforming in Need)** — the school is underperforming for at least one student subgroup. A warning level.

If a school is on none of these lists, its LDOE intervention status is **NONE** — and its pin is **green**.

#### The C-Grade / Green Pin Situation Explained in Plain English

Imagine a school that scores a C on its report card. It is not a great school — it is average, or slightly below average. But it has not yet crossed the specific failure thresholds that LDOE uses to trigger official intervention. LDOE has not flagged it.

On the GeoEd map, that school shows a **green pin** — because green means "not on the intervention list," not "performing well."

But when you click that school and look at its **SPS trend bars** inside the detail panel, the bars will be **yellow or amber** — because the bar colors reflect the actual SPS score (60–74 range = amber), which honestly shows the school is a C performer.

**So you will see: green pin + yellow/amber bars. Both are correct.**

| What you see | What it means |
|---|---|
| **Green pin** | LDOE has not placed this school on the official intervention watch list |
| **Yellow/amber trend bars** | The school's actual performance score is in the C range (SPS 60–74) |
| **Both together** | A school that is mediocre but not yet officially flagged — a school to watch |

#### The SPS Trend Bar Color Scale

The bars in the detail panel are colored by the raw SPS score on this independent scale:

| SPS Range | Bar Color | Letter Grade Equivalent |
|-----------|-----------|------------------------|
| 90–120 | Green | A |
| 75–89 | Light green | B |
| 60–74 | Amber/Yellow | C |
| 45–59 | Orange | D |
| 0–44 | Red | F |

#### Why This Design Choice Is Intentional

These two systems serve different purposes and should not be collapsed into one:

1. **The pin color tells you what the state has officially decided to do** — it reflects LDOE's formal intervention classification, which has legal and funding consequences. A red pin means the state may take over the school. A green pin means the state has not yet acted.

2. **The trend bars tell you how the school is actually performing** — they are a direct, honest read of the SPS number with no bureaucratic threshold applied.

The gap between them — a C-grade school with a green pin — is itself an insight. It identifies schools that are performing poorly enough to show amber bars, but have not yet crossed the LDOE's intervention trigger. These are **early warning schools**: not yet in crisis, but trending in the wrong direction. Without a tool like GeoEd, these schools are invisible — they don't show up on the intervention list, so they receive no special attention, even as their performance quietly erodes.

---

## The Data Behind It

GeoEd joins six public data sources into one coherent dataset:

| Source | What it provides | Record count |
|--------|-----------------|-------------|
| **LDOE 2025 SPS** | School Performance Scores, letter grades, grade configuration | 1,048 schools |
| **LDOE 2025 SINI** | Schools in Need of Intervention — type, severity, equity subgroups | 528 schools flagged |
| **LDOE School Directory** | Lat/lng coordinates, addresses, FRL%, SPED% | 1,048 locations |
| **Census SAIPE / CHR 2024** | Parish poverty rate, median household income, population | 64 parishes |
| **BLS LAUS API** | MSA unemployment rate and year-over-year change | All Louisiana MSAs |
| **LED Press Releases** | Verified investment announcements — company, capital, projected jobs | 13 investments, $153B total |

**Key numbers:**
- **1,048 schools** with full grade, score, and location data
- **528 schools** on the 2025 intervention list (215 CIR, 79 UIR, 234 UIN)
- **123 districts** (1 Critical, 33 High Need, 40 Watch, 49 Healthy)
- **13 LED investments** across **18 parishes**, totaling **$153 billion** in announced capital and **34,810 projected jobs**
- **34 ranked recommendations** for where to build or transform schools

### Data Integrity Standards

This project enforces strict data honesty:

1. **No fabricated data.** When a LED press release didn't state a jobs number, the field is `null` — not estimated or interpolated. The pipeline was rewritten mid-project after three fabricated investment entries with fake URLs were caught and removed.
2. **Honest fallbacks.** When the Census API was unavailable, County Health Rankings was used and explicitly labeled as the source.
3. **Every LED record cites a live URL.** Open any investment tooltip — the original press release is linked.
4. **Booster adjustments are visible.** If a school gets +15 for CIR status, the score card shows it explicitly.

---

## Map Interaction Design

### Why Leaflet + Static JSON (No API Server)

The entire application runs as a static site. All data is pre-processed by the Python backend into a single `frontend_dataset.json` artifact, then split into optimized static JSON files served as flat assets. This means:

- **Zero server costs** — deployable to Vercel, Netlify, or any CDN for free
- **Zero latency on interactions** — all filtering and lookups are in-memory
- **Zero API rate limits** — no external calls at runtime
- **Reproducible** — the data pipeline is a single `./start.sh build` command

### Why Color-Coded Polygons

District polygons carry the health tier color so the statewide picture is immediate — a viewer can see in under 3 seconds that the state has one critical district, a band of high-need districts concentrated in the northwest and northeast, and a healthier cluster in the southeast suburbs.

### Why Per-School Pins

Aggregating to district level hides the real story. A district can have a "Watch" health tier but contain 3 CRITICAL schools — those schools are invisible in a district-only view. Pins bring individual school reality back to the surface.

### Why the Right Sidebar Panel

The sidebar provides depth without leaving the map. Clicking a district or school opens a full detail panel — with score reasoning, trend charts, intervention details, and investment context — while the map remains visible. This lets users maintain spatial context while reading the data.

---

## The "Where to Build" Page

The recommendations page ranks 34 locations across Louisiana by priority score, combining all four dimensions. Each card shows:

- **Headline** — a plain-English summary of why this location ranks here
- **Why** — the specific data points driving the recommendation
- **Focus schools** — the individual failing schools the investment would serve
- **Top investments** — the LED projects creating the economic opportunity
- **Recommended type** — new build, transformation, program expansion, or maintenance
- **Program hint** — the sector alignment suggested by incoming investment (e.g., data center technicians for Richland, manufacturing pipeline for Ascension)

---

## Every Field Explained — School Detail Panel

When you click any school pin on the map, a detail panel opens on the right. Here is every element it contains, what it means, and why it was included.

---

### Header — Letter Grade Badge

**What it shows:** A single letter (A, B, C, D, or F) in a colored badge.

**What it means:** Louisiana's state-assigned letter grade summarizing overall school performance for 2025. Calculated by LDOE from the School Performance Score.

| Grade | SPS Range | Badge Color | Plain English |
|-------|-----------|-------------|---------------|
| A | 100–120 | Green | High performing |
| B | 75–99 | Green | Above average |
| C | 60–74 | Amber | Below average — needs attention |
| D | 45–59 | Red | Poor — near intervention threshold |
| F | 0–44 | Red | Failing |

**Why we show it:** It is the single most recognized signal in Louisiana education. Any parent, board member, or journalist understands A–F instantly. It gives immediate context before reading any other number.

---

### Header — Intervention Badge (CIR / UIR / UIN)

**What it shows:** A colored pill reading "CIR", "UIR", or "UIN" — only appears if the school is on LDOE's 2025 intervention list.

**What it means:**

| Badge | Full Name | What it means in plain English |
|-------|-----------|-------------------------------|
| **CIR** | Comprehensive Intervention Required | The school is failing students across the board. The state can legally take over management. The most severe designation. |
| **UIR** | Urgent Intervention Required | The school is failing specific student subgroups at an urgent level — e.g., Black students or economically disadvantaged students are being left behind. |
| **UIN** | Underperforming in Need | One student subgroup is underperforming. A formal warning — not yet at the urgent level. |

**Why we show it:** LDOE's intervention designation has legal and funding consequences. It is the state's own judgment that the school requires external help. Showing it alongside the letter grade reveals cases where a school has a D grade but no intervention badge — meaning it is performing poorly but has not yet triggered state action.

---

### Stat 1 — SPS 2025

**What it shows:** The school's 2025 School Performance Score (a number from 0 to 120), with the letter grade shown underneath.

**What it means:** SPS is Louisiana's primary academic performance metric. It aggregates student achievement, growth, progress to graduation, and other indicators into one number. Higher is better. The state average is approximately 68.

**Why we show it:** The letter grade alone loses precision — two schools can both be "C" but one scores 60 and the other 74. SPS gives the exact position within the grade band. It is also the primary input into the Need score.

---

### Stat 2 — Grades

**What it shows:** The grade levels the school serves, e.g. `K-5`, `6-8`, `9-12`, `PS,PK,K-8`.

**What the codes mean:**
- `PS` — Pre-School (ages 3–4)
- `PK` — Pre-Kindergarten
- `K` — Kindergarten
- Numbers — grade levels (e.g., `6-8` means middle school, grades 6 through 8)

So `PS,PK,K-8` means the school serves pre-school through 8th grade — it is an early childhood through elementary/middle school.

**Why we show it:** Grade configuration determines what kind of intervention or investment makes sense. A recommendation to add a workforce-aligned program only makes sense for a high school. A critical elementary school requires a different response than a critical high school. It also helps users understand who the students are.

---

### Stat 3 — On Track Exit

**What it shows:** "Yes" (green) or "—" (not applicable).

**What it means:** Whether LDOE has determined this school is on track to exit its current intervention designation in 2026. Only relevant for schools currently on the CIR/UIR/UIN list.

**Why we show it:** An intervention school that is actively improving is a different investment target than one that has been on the list for years with no improvement. If a school is on track to exit, it gets a **−5 point adjustment** on its Need score — meaning GeoEd intentionally reduces its urgency ranking. The money and attention should go to schools not making progress.

---

### SPS Trend Chart

**What it shows:** A small bar chart with one bar per year (2022, 2023, 2024, 2025), each showing that year's SPS score. Older years are faded; the most recent year is full opacity.

**What the bar colors mean (independent of pin color):**

| Bar Color | SPS Range | Meaning |
|-----------|-----------|---------|
| Green | 90–120 | A-level performance |
| Light green | 75–89 | B-level performance |
| Amber/Yellow | 60–74 | C-level performance |
| Orange | 45–59 | D-level performance |
| Red | 0–44 | F-level performance |

**Why this matters — and why it differs from the pin color:** The bar colors reflect raw SPS. The pin color reflects LDOE's intervention designation. These are two different systems that will often disagree. A school with amber bars and a green pin is performing at C-level but has not been officially flagged — it is an early warning school. The trend chart also shows direction: a school improving from 45 to 59 tells a different story than one declining from 75 to 59, even though both end at 59.

**Why we show it:** A single year's score is a snapshot. Four years of scores is a story. Is this school improving, declining, or stagnant? That question determines whether intervention is working and whether new investment is likely to succeed.

---

### Intervention Block (SINI Section)

**What it shows:** A colored card (only appears for intervention schools) showing:
- The full intervention label (e.g., "Comprehensive Intervention Required")
- The flagged equity subgroups
- Whether the school is on track to exit

**What "Flagged subgroups" means:** LDOE's intervention system looks at performance not just overall, but for specific student groups. If Black or African American students at a school are performing below the state's threshold, that group is "flagged." The intervention block lists every group that triggered the designation.

Common flagged subgroups:
- Black or African American
- Economically Disadvantaged
- Hispanic/Latino
- Students with Disabilities
- English Learners

**Why we show it:** Overall scores can mask inequity. A school can have a decent overall SPS while systematically failing its Black students or its students with disabilities. The subgroup data makes that visible. It also directly feeds the Equity score — each flagged subgroup adds +3 points to the Equity booster.

---

### Reported Equity Inputs

**What it shows:** Two percentages — Free/Reduced Lunch % (FRL) and Special Education % (SPED). Only appears when LDOE has reported this data.

**What they mean:**
- **Free/Reduced Lunch %** — The percentage of students who qualify for free or reduced-price school meals. This is a direct proxy for student poverty. A school with 85% FRL serves a predominantly low-income student population.
- **Special Education %** — The percentage of students receiving special education services under an IEP (Individualized Education Program). Higher percentages indicate greater need for specialized resources and staff.

**Why we show it:** These are two of the most powerful equity signals available at the school level. They directly feed the Equity score. They also give context for why a school might have a lower SPS — a school serving 90% economically disadvantaged students is operating in a fundamentally different environment than one serving 10%.

**Why it sometimes says "—":** LDOE only reported FRL and SPED data for RSD-eligible schools in the dataset GeoEd uses. For schools where this data is unavailable, the field shows a dash rather than a fabricated number.

---

### Score Reasoning Cards — "Why these scores?"

**What it shows:** Four collapsible cards — Need, Opportunity, Equity, and Intersection — each showing the score, the formula, every input factor with its value and weight, and any booster adjustments.

**Why this is the most important section:** Every other education tool gives you a number. GeoEd shows you exactly how that number was computed, from which sources, with which weights. This transforms the tool from a ranking system into an auditable argument. A school board can take the Need score card to a budget meeting and show exactly why their district ranks where it does.

**How to read a score card:**
1. Click the card header to expand it
2. The formula line shows the mathematical structure (e.g., "50% SPS component + 30% poverty + 20% trend")
3. Each factor row shows: the factor name, its raw value, its weight as a percentage bar, and a plain-English explanation
4. The booster block (if present) shows any bonus points added for intervention status
5. The grade mix (Need card only) shows how many A/B/C/D/F schools are in the district, providing context for the district-level need score

---

### Investment Landing in This Parish

**What it shows:** The top LED-announced company in the school's parish, plus the total projected jobs across all LED projects in that parish.

**What it means:** Louisiana Economic Development tracks every major business investment announcement. If Meta announces a $10B data center in Richland Parish, every school in Richland Parish shows "Meta" and "5,000 projected jobs" in this section.

**Why we show it at the school level:** Economic investment is a parish-level signal, but it affects school-level decisions. A school serving future data center employees' children in Richland Parish has a different investment case than the same school in a parish with no incoming jobs. This section makes that connection explicit and feeds directly into the school's Opportunity score.

---

## Every Field Explained — District Detail Panel

When you click any district polygon on the map, a district detail panel opens. Here is every section it contains.

---

### Header — Health Tier Badge

**What it shows:** A colored pill (Critical / High Need / Watch / Healthy) with the district name and school count.

**What it means:** The district's overall health classification, derived from combining CIR/UIR counts with the Intersection score. See the Health Tiers section for full definitions.

---

### AI Summary

**What it shows:** A paragraph of plain-English text summarizing the district's situation (where available).

**What it means:** A pre-generated natural language summary of the district's key data points — its scores, intervention burden, incoming investment, and recommended action. Generated offline using the dataset; not produced at runtime.

**Why we show it:** Data tables require interpretation. The AI summary translates the numbers into a narrative that a school board member, journalist, or community member can read and immediately act on.

---

### Investment Bucket

**What it shows:** One of four action labels — Build/Transform, Improve Existing, Expand/Adapt, or Maintain — with a one-line description.

**What it means:** The recommended strategic action for this district based on where it sits on the Need × Opportunity matrix. See the Four Investment Buckets section for full definitions.

**Why we show it first:** Before any numbers, a decision-maker needs to know: what should I do here? The bucket answers that immediately.

---

### Score Reasoning Cards

Same as the school-level cards (Need, Opportunity, Equity, Intersection) but computed at the district level — rolling up all schools in the district rather than a single school. Also includes a **Grade Mix** visualization showing the distribution of A/B/C/D/F schools within the district, which gives context for why the Need score is what it is.

---

### Parish Context

**What it shows:** Three numbers — total parish population, median household income, and poverty rate — with the data source noted.

**Why we show it:** School performance does not exist in a vacuum. A school with a 60 SPS in a parish with 35% poverty and $32,000 median income is in a fundamentally different situation than the same score in a wealthy suburb. The parish context anchors the scores in economic reality and explains why the Need and Equity scores are what they are.

---

### 2025 Intervention Status (CIR / UIR / UIN)

**What it shows:** Three counts — how many schools in this district have each level of intervention designation — with color coding (red for CIR, orange for UIR, amber for UIN). Also shows how many are on track to exit in 2026.

**Why we show counts, not just totals:** A district with 8 CIR schools is in a different crisis than one with 1. The count tells you the scale of the problem. The "on track exit" number tells you how many are improving.

---

### Incoming Economic Investment

**What it shows:** Total announced investment in USD, total projected jobs, the top company, and industry sector tags. If no investment is announced, it says so explicitly.

**Why we show it:** This is the Opportunity side of the equation. The dollar figure and job count feed directly into the Opportunity score. The sector tags (e.g., data center, manufacturing, petrochemical) tell you what kind of jobs are coming — which determines what kind of aligned school programs would serve students.

---

### Labor Market (MSA)

**What it shows:** The current MSA unemployment rate and its year-over-year change (green if falling, orange if rising).

**What it means:** Even without a specific LED announcement, a parish can have a strengthening or weakening labor market. A falling unemployment rate means more people are finding work — a positive signal for the Opportunity score. A rising rate means the opposite.

**Why we show it:** LED announcements capture planned future jobs. BLS data captures the current state of the labor market. Together they give a fuller picture of economic opportunity than either source alone.

---

### AI Recommendations

**What it shows:** A bulleted list of specific recommended actions for this district (where available).

**Why we show it:** The score cards explain the situation. The recommendations translate that into action — what should a school board, charter operator, or funder actually do here?

---

### Schools in This District

**What it shows:** Every school in the district as a clickable row, sorted by intervention urgency (CRITICAL first, then URGENT, WATCH, then no designation). Each row shows the school name, grade configuration, address, letter grade badge, and intervention badge.

**Why sorted by urgency:** The most urgent schools should be at the top. A district with 12 schools — 2 CIR, 3 UIR, and 7 with no flag — presents the CIR schools first because those are the ones requiring immediate attention.

**Why clickable:** Clicking a school row opens the full School Detail Panel for that school, allowing a user to drill from district-level understanding down to individual school analysis without leaving the map view.

---

## Why a Green Pin Does Not Mean a Good School — Understanding the Two Color Systems

This is one of the most important things to understand when reading the map.

**The pin color and the trend bar colors inside the detail panel measure two completely different things.** They will often disagree — and that disagreement is meaningful, not a bug.

### What "Intervention" Actually Means

Every year, Louisiana's Department of Education (LDOE) reviews every school and asks: *is this school failing its students badly enough that the state needs to step in?* Schools that meet certain failure thresholds get placed on the **Schools in Need of Intervention (SINI)** list. There are three levels:

- **CIR (Comprehensive Intervention Required)** — the school is failing students overall, across all groups. The state can take over the school.
- **UIR (Urgent Intervention Required)** — the school is failing specific student subgroups (e.g., Black students, economically disadvantaged students) at an urgent level.
- **UIN (Underperforming in Need)** — the school is underperforming for at least one student subgroup. A warning level.

If a school is on none of these lists, its LDOE intervention status is **NONE** — and its pin is **green**.

### The C-Grade / Green Pin Situation Explained in Plain English

Imagine a school that scores a C on its report card. It is not a great school — it is average, or slightly below average. But it has not yet crossed the specific failure thresholds that LDOE uses to trigger official intervention. LDOE has not flagged it.

On the GeoEd map, that school shows a **green pin** — because green means "not on the intervention list," not "performing well."

But when you click that school and look at its **SPS trend bars** inside the detail panel, the bars will be **yellow or amber** — because the bar colors reflect the actual SPS score (60–74 range = amber), which honestly shows the school is a C performer.

**So you will see: green pin + yellow/amber bars. Both are correct.**

| What you see | What it means |
|---|---|
| **Green pin** | LDOE has not placed this school on the official intervention watch list |
| **Yellow/amber trend bars** | The school's actual performance score is in the C range (SPS 60–74) |
| **Both together** | A school that is mediocre but not yet officially flagged — a school to watch |

### The SPS Trend Bar Color Scale

The bars in the detail panel are colored by the raw SPS score on this independent scale:

| SPS Range | Bar Color | Letter Grade Equivalent |
|-----------|-----------|------------------------|
| 90–120 | Green | A |
| 75–89 | Light green | B |
| 60–74 | Amber/Yellow | C |
| 45–59 | Orange | D |
| 0–44 | Red | F |

### Why This Design Choice Is Intentional

These two systems serve different purposes and should not be collapsed into one:

1. **The pin color tells you what the state has officially decided to do** — it reflects LDOE's formal intervention classification, which has legal and funding consequences. A red pin means the state may take over the school. A green pin means the state has not yet acted.

2. **The trend bars tell you how the school is actually performing** — they are a direct, honest read of the SPS number with no bureaucratic threshold applied.

The gap between them — a C-grade school with a green pin — is itself an insight. It identifies schools that are performing poorly enough to show amber bars, but have not yet crossed the LDOE's intervention trigger. These are **early warning schools**: not yet in crisis, but trending in the wrong direction. Without a tool like GeoEd, these schools are invisible — they don't show up on the intervention list, so they receive no special attention, even as their performance quietly erodes.

---

## Who This Is For

| Audience | What they get from GeoEd |
|----------|--------------------------|
| **School boards** | A quantified, defensible case for new capacity — with every number traceable to a public source |
| **Charter operators** | A map of underserved zones where incoming jobs justify new aligned programs |
| **Philanthropic funders** | Side-by-side parish comparison with ROI-aligned priority ranking |
| **Louisiana Economic Development** | A view of where their investment announcements intersect with the greatest student need |
| **LDOE** | Statewide rollup of where 2025 intervention status meets economic transformation |
| **Community organizations** | Verified, citable evidence for advocacy — every number with its source |
| **Local journalists** | A live, interactive dataset for education reporting — no FOIA required |

---

## Novelty and Differentiation

Most education dashboards show one dimension. GeoEd is the first tool — for Louisiana — that simultaneously shows:

1. **Academic failure** (LDOE SPS + intervention status)
2. **Economic transformation** (LED investment + BLS labor trends)
3. **Student equity** (poverty + FRL + SPED + equity subgroups)
4. **Their intersection** — the single number that ranks urgency

This four-dimensional lens produces insights that no existing tool surfaces:

- **Richland Parish** looks like a rural, low-priority district by SPS alone. Add $10B Meta investment and it becomes the state's top Build/Transform candidate.
- **Ascension Parish** has relatively good schools — but $10B+ in incoming industrial investment demands new aligned programs now, before the jobs arrive.
- **Caddo Parish** has 24 CIR schools and a major AWS infrastructure share — a massive, overlooked priority hidden inside a large district.

These are not hypothetical insights. They are the direct output of the scoring model, and every number is verifiable.

---

## Technical Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| **Frontend** | Next.js 16 + React 19 + TypeScript | Type-safe, fast, statically deployable |
| **Map** | Leaflet.js | Battle-tested, lightweight, full GeoJSON support |
| **Styling** | Tailwind CSS v4 | Utility-first, no runtime overhead |
| **Data pipeline** | Python (pandas, requests) | Fast iteration over messy public data |
| **Data format** | Static JSON | Zero runtime cost, offline-capable |
| **Deployment** | Vercel (static export) | Free tier, global CDN, 3-minute deploy |
| **Cost to run** | $0 | All data is public; no API keys at runtime |

---

## Key Findings (Summary)

1. **Richland Parish** is Louisiana's most acute Build/Transform candidate — the only district crossing the CRITICAL threshold. 8 CIR schools, 30.5% child poverty, $10B Meta AI data center announced. Intersection score: **42.3**.

2. **528 of 1,048 mapped schools** (50%) are on the LDOE 2025 intervention list. 215 are CIR — the most severe designation.

3. **$153 billion** in LED-announced investment is landing across 18 Louisiana parishes. The parishes with the greatest student need are not the same as the parishes receiving the most investment — GeoEd makes that mismatch visible.

4. **34,810 projected jobs** are coming to Louisiana from verified LED projects. Without aligned school capacity, local students will not capture those jobs.

5. The statewide split: **1 Critical, 33 High Need, 40 Watch, 49 Healthy** — meaning 74 of 123 districts (60%) need some level of intervention attention.

---

## To Run It

```bash
./start.sh           # http://localhost:3000
```

To deploy: push to Vercel. See `nexusdevdays/README.md`.

Data refresh: `cd backend && python scripts/build_master_school_dataset.py`

---

*All data sources: LDOE Data & Reports · U.S. Census Bureau ACS / TIGER 2022 · BLS Public Data API v2 · County Health Rankings 2024 · Louisiana Economic Development press releases. Every LED record carries a live source URL.*

*Built for the DevDays EdTech Data Challenge · May 2026*
