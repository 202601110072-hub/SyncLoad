# Crunch Week Radar

> **Prevent student workload overload *before* a deadline is published.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Netlify-22d3ee?style=flat-square&logo=netlify&logoColor=020617)](https://crunchweekradar.netlify.app)
[![GitHub Repo](https://img.shields.io/badge/GitHub-Repository-0f172a?style=flat-square&logo=github)](https://github.com/202601110072-hub/Crunch-Week-Radar)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict%20Mode-3178c6?style=flat-square&logo=typescript&logoColor=white)](#technology-stack)
[![Tests](https://img.shields.io/badge/Vitest-35%20Unit%20Tests-10b981?style=flat-square&logo=vitest&logoColor=white)](#testing--linting)

**Vertical:** Campus — Higher Education Academic Operations  
**Live Deployment:** [https://crunchweekradar.netlify.app](https://crunchweekradar.netlify.app)  
**Source Repository:** [https://github.com/202601110072-hub/Crunch-Week-Radar](https://github.com/202601110072-hub/Crunch-Week-Radar)

---

## Overview

**Crunch Week Radar** is an interactive academic workload coordination tool for **HODs / coordinators**, **faculty**, and **students** that identifies and prevents student overload at the moment a deadline is set.

It runs **100% client-side** and works offline after initial load—no backend server, API keys, or external services required—powered by a **pure TypeScript mathematical engine** (zero React imports, covered by 35 Vitest unit tests) and procedural **React Three Fiber 3D visualizations** wrapped in a color-blind-safe, high-contrast dark studio interface.

### Table of Contents

- [Problem Statement](#problem-statement)
- [Proposed Solution](#proposed-solution)
- [Key Features by Role](#key-features-by-role)
- [Demo Walkthrough for Judges](#demo-walkthrough-for-judges)
- [Mathematical Approach & Optimization Algorithm](#mathematical-approach--optimization-algorithm)
- [Architecture & Project Structure](#architecture--project-structure)
- [Deterministic Seed Dataset](#deterministic-seed-dataset)
- [Technology Stack](#technology-stack)
- [Local Setup & Installation](#local-setup--installation)
- [Testing & Linting](#testing--linting)
- [Static Deployment](#static-deployment)
- [Screenshots](#screenshots)
- [Working Methodology](#working-methodology)
- [Assumptions & Current Limitations](#assumptions--current-limitations)
- [Future Scope](#future-scope)

---

## Problem Statement

In colleges and universities, every faculty member schedules assignments, lab records, projects, quizzes, and tests for their own course independently. Nobody sees a student's combined workload until students are already burning out.

Three root causes drive recurring academic crunch weeks:

1. **No shared cross-course deadline view** — Faculty publish due dates without visibility into neighboring core or elective courses.
2. **Work accumulates *before* a due date** — Counting deadlines per week is misleading because effort ramps up across multiple days prior to submission (e.g., a 10-hour project due Monday mostly loads the *previous* week).
3. **Batch averages hide individual students** — Because students enroll in different elective combinations, a cohort's average weekly load can look completely safe while a specific elective subgroup exceeds 30+ hours in the same week.

---

## Proposed Solution

Crunch Week Radar replaces reactive damage control with a shared, real-time coordination radar across three synchronized role workspaces—switched from the sticky top bar using synthetic demo accounts:

- **Detect overload across ramped lead-up windows**, not just due-date counts.
- **Model workload per individual student** based on exact enrolled core and elective courses so hidden elective clusters are surfaced immediately.
- **Warn faculty live *before* publishing** with ranked, calendar-aware alternative dates (`±moveWindowDays`, skipping weekends, campus holidays, and past dates).
- **Optimize the entire semester in one click** via the greedy **Flatten Peaks** solver, which shifts movable tasks while keeping fixed university exams untouched.
- **Close the feedback loop with students** by letting them log actual hours spent (`"This took me X hours"`), recalibrating future estimates through Bayesian shrinkage.

---

## Key Features by Role

### HOD / Coordinator (`HOD Radar`)

- **3D Semester Skyline** — 16 instanced architectural week-towers rendered procedurally with React Three Fiber, a floating weekly cap plane, animated translucent glow sleeves on overloaded segments above cap, pulsing diamond halos, hover tooltips, and click-to-drilldown interaction.
- **Metric Perspective Switcher** — Toggle towers live between **Peak Student**, **Batch Avg**, and **Overloaded Count** to expose hidden elective spikes that cohort averages disguise.
- **3D Student Constellation** — Interactive 3D orbital visualization grouping all 60 students by their exact elective combination and sliced by week, isolating the hidden 12-student overloaded cluster above the red cap disc.
- **One-Click "Flatten Peaks" Optimizer** — Greedy semester-level scheduler (up to 12 moves) featuring a ~2-second smooth staggered 3D wave animation, wireframe *"before"* ghost silhouettes, animated counting headline metrics, **Before / After** replay toggle, **Undo**, and plain-language explanations for every proposed move.
- **Precision Headline Metrics** — Dynamically computed peak weekly load, unique students over cap, total excess hours, and tasks shifted—paired with horizontal ratio meters and cap tick marks.
- **Overloaded Weeks & Elective Combinations Panels** — Rank problem weeks (flagging hidden elective crunches) and search/filter all elective track combinations.
- **Week Drilldown Drawer & Student Load Curve Modal** — Slide-over week breakdown listing due tasks, overlapping lead-up tasks, locked-exam reasons, quick edit links into the Faculty composer, and an interactive 16-week SVG load curve for any student.
- **2D Accessible Heatmap & Sortable Table** — Full 2D Elective Track × Week pattern-coded matrix, 16-week bar chart, and sortable table, plus automatic fallback when WebGL is unavailable.

### Faculty (`Faculty`)

- **Deadline Composer with Live Clash Check** — Add new deadlines or edit existing ones with instant impact calculation on every keystroke, quick effort hour presets (`2h`, `4h`, `6h`, `8h`, `12h`), lock/movable toggle with custom lock reason, and a one-click *"Load clash example (Wk 13)"* shortcut.
- **Real-Time 3D Mini Skyline Preview** — Compact WebGL preview (`FacultyPreview3D`) that animates dynamically as hours or dates change—and previews any suggested alternative date on hover.
- **Top 3 Ranked Alternative Dates** — Lexicographically ranked candidate dates inside `±moveWindowDays` (skipping weekends, campus holidays, and past dates) showing exact over-cap counts, peak deltas, and excess hours, with **Accept Date** or advisory *"Keep original date"* override.
- **Daily Lead-Up Ramp Chart** — Visualizes how the task's calibrated effective hours distribute across the `N` days ending on the due date using the `(i + 1)^1.5` ramp formula.
- **Scheduled Deadlines Table** — Lists the active demo faculty member's courses with estimated vs. calibrated effective hours, fixed-exam lock indicators, edit action (without double-counting the edited task), and delete protection on fixed tasks.

### Student (`Student`)

- **Personal Workload Summary** — Four personal metric cards (Personal Peak Week, Overloaded Weeks, Crunch Days `> dailyCapHours`, and Enrolled Courses composition) with student account switching across all 60 demo profiles.
- **16-Week Personal Load Chart** — Color-blind-safe pattern-coded bar chart computed strictly from the student's enrolled core + elective courses, with a dashed weekly cap line and clickable week selection.
- **7-Day Daily Breakdown & Upcoming Crunch Days** — Day-by-day effort bars with a daily cap tick marker, per-course contribution breakdown, and a clickable list of days exceeding the daily cap.
- **"This took me X hours" Actual-Effort Logging** — Inline numeric logging per task (supports pressing `Enter`) with an instant calibration feedback banner showing the updated Bayesian shrinkage multiplier `k` (`before → after`) and an active calibration multipliers summary.

### Shared Platform Capabilities

- **Data & CSV Workspace (`Data & CSV`)** — Strict RFC 4180 CSV parser and **Zod-validated** import/export with row-and-field error reporting, sample invalid CSV tester, spreadsheet formula-injection protection on export, and a **1 MB** upload safety limit.
- **Configurable Semester Rules & Quick Caps Modal** — Live controls for weekly cap, daily cap, optimizer move window (`±days`), per-task-type lead-up windows, campus holidays list, reduced motion toggle, and **Reset Demo Data**.
- **Built-In 90-Second Guided Demo** — Sticky walkthrough dock (`GuidedDemoOverlay`) that drives real application state across all 8 narrative steps with play/pause, auto-advance, clickable step progress rail, and keyboard controls (`←`, `→`, `Esc`).
- **Accessibility & Performance Guardrails** — Color-blind-safe semantic palette (emerald `#10b981`, amber `#f59e0b`, rose `#f43f5e`, cyan `#22d3ee`) always paired with icons, diagonal/cross-hatch patterns (`.pattern-safe`, `.pattern-warn`, `.pattern-danger`), and text labels; visible focus rings; ARIA roles; `prefers-reduced-motion` support; React Error Boundaries around 3D scenes; zero `backdrop-filter` over WebGL canvases; and zero `dangerouslySetInnerHTML`.

---

## Demo Walkthrough for Judges

Open [https://crunchweekradar.netlify.app](https://crunchweekradar.netlify.app) (or `http://localhost:3000` locally) and click **Guided Demo** in the top navigation bar—or walk through the 8 automated steps manually:

| Step | View | What to Observe |
| :---: | :--- | :--- |
| **1** | **HOD Radar → 3D Skyline (Peak)** | Weeks **6** (`33.7h` peak) and **9** (`34.6h` peak) pierce the `25h` weekly cap because lead-up effort stacks across independent courses. |
| **2** | **HOD Radar → 3D Skyline (Batch Avg)** | Switching to **Batch Avg** makes **Week 11** look completely safe at **`20.8h`**, illustrating why cohort averages hide individual overload. |
| **3** | **HOD Radar → 3D Constellation** | Slicing the constellation to **Week 11** isolates the **12 students** taking `EL-ML` (Machine Learning) + `OE-FIN` (Financial Engineering) rising above the cap disc at **`31.4h`**, while the other 48 students remain safely below. |
| **4** | **Faculty → Clash Check** | Draft a **6h** `CS302` Operating Systems assignment (*Virtual Memory Lab Assignment*) due Friday of Week 13 (`2026-11-06`). The live clash radar immediately flags **`24` students crossing the cap** (`29.1h` peak) and highlights the spike in the 3D mini skyline. |
| **5** | **Faculty → Accept #1 Date** | Hover over the top 3 alternatives to preview the 3D skyline shift live, then accept rank **#1** (`Wed, Nov 11`, Week 14, `+5d`—skipping weekend and the Mon `2026-11-09` festival holiday). Overloaded students drop to **0**, and the task publishes cleanly. |
| **6** | **HOD Radar → Flatten Peaks** | Click **Flatten Peaks** to run the greedy semester optimizer. Up to **12 movable tasks** shift within `±5d` while both fixed university exams (**Week 8** and **Week 16**) stay locked. Watch overloaded towers glide below `25h` against wireframe *"before"* ghost outlines, then inspect **Before / After** and **Undo**. |
| **7** | **Student → Effort Logging** | Switch to student `STU-01` (from the `ML + FinEng` track) and log **`11h` actual** against the **`7h` estimate** on `T-23` (`CS302` assignment). The shrinkage multiplier recalibrates live from **`k = 1.00×` → `1.14×`**. |
| **8** | **Data & CSV (Optional Check)** | Export the live schedule to CSV, click **Test invalid CSV errors** to verify row-level Zod rejection, or adjust weekly/daily caps and holidays to watch the entire radar recompute in real time. |

> **Tip:** During the Guided Demo, use `←` / `→` arrow keys to step backward/forward and `Esc` to exit. Use **Reset Demo Data** in `Data & CSV` (or at the final demo step) to restore the baseline dataset at any time.

---

## Mathematical Approach & Optimization Algorithm

All domain computation lives in `/src/engine` with **zero React imports** and strict TypeScript types (`strict: true`).

### 1. Lead-Up Ramp Spreading (`src/engine/spread.ts`)

Every task distributes its `effectiveHours` over the `N` calendar days ending on its `dueDate` (inclusive). Default windows (`DEFAULT_LEAD_DAYS` in `src/engine/config.ts`):

| Task Type | Default Lead-Up Window (`N`) |
| :--- | :---: |
| `quiz` | 3 days |
| `labRecord` | 4 days |
| `assignment` | 5 days |
| `exam` | 7 days |
| `project` | 10 days |

For day index `i = 0 .. N - 1` (where `i = N - 1` is the due date), raw weights ramp upward toward the deadline using exponent `1.5`:

```text
raw_i    = (i + 1)^1.5
weight_i = raw_i / sum(raw_0 .. raw_{N-1})
hours_i  = effectiveHours * weight_i
```

**Worked Example (3-day Quiz, `6.0` effective hours, due Wed Sep 2):**
- Raw weights: `1^1.5 = 1.000`, `2^1.5 = 2.828`, `3^1.5 = 5.196` → Sum = `9.025`
- Normalized shares: `11.1%` (Mon), `31.3%` (Tue), `57.6%` (Wed)
- Daily hours: **Mon `0.66h`**, **Tue `1.88h`**, **Wed `3.46h`** → Total = **`6.00h`**

### 2. Bayesian Shrinkage Calibration (`src/engine/calibration.ts`)

Per `(courseId, taskType)` pair, given `n` student actual-hour logs with ratios `r_j = actual_j / estimate_j`:

```text
k = clamp( (n * median(r) + m * 1.0) / (n + m), 0.5, 2.5 ),   where m = 3
effectiveHours = effortHours * k
```

With zero logs (`n = 0`), `k = 1.00`.

**Worked Example:** A `7h` `CS302` assignment receives 1 student log of `11h` (`r = 11 / 7 ≈ 1.571`):
- `k = (1 * 1.571 + 3 * 1.0) / (1 + 3) = 4.571 / 4 = 1.14×`
- A single outlier log nudges the multiplier gently instead of swinging estimates wildly. As more students log consistent actuals, `k` converges smoothly toward the observed median (clamped to `[0.5, 2.5]`).

### 3. Per-Student Load & Hidden Group Detection (`src/engine/load.ts`)

Each student's enrolled course contributions are summed per UTC calendar day (`YYYY-MM-DD`) and per Monday–Sunday semester week (`1..16`).

- **Daily flag:** student-days exceeding `dailyCapHours` (default `6h`)
- **Weekly flag:** student-weeks exceeding `weeklyCapHours` (default `25h`)
- **Hidden Elective Crunch flag:** a week is flagged when `batchAvgHours <= weeklyCapHours` while **`>= 3` individual students** exceed `weeklyCapHours`.

### 4. Live Clash Check & Lexicographic Ranking (`src/engine/clash.ts`)

For a draft or edited deadline (excluding the task's previous version when editing so it is never double-counted), candidate dates within `±moveWindowDays` (default `5`) are filtered to exclude:
- **Weekends** (Saturday / Sunday, evaluated in UTC)
- **Configured campus holidays**
- **Past dates** (`< referenceDate`)
- **Dates outside the 16-week semester bounds**

Valid candidates are ranked **lexicographically** (smallest tuple wins), returning the top 3 suggestions:

1. Number of affected students over `weeklyCapHours`
2. Peak student weekly load (hours)
3. Total excess weekly hours above `weeklyCapHours`
4. Absolute distance in calendar days from the original due date

### 5. Flatten Peaks Greedy Optimizer (`src/engine/optimizer.ts`)

A deterministic greedy optimization loop capped at **12 moves** (`OPTIMIZER_CONFIG.maxMoves`):

1. Identify the worst overloaded week (ranked by students over cap, then peak student weekly load, then total excess hours).
2. For every **movable** task (`movable: true`) contributing spread load to that week, evaluate all valid candidate dates anchored to `±moveWindowDays` from the task's **original** due date (preventing unbounded drift across the semester). Fixed tasks (`movable: false`) are **never** modified.
3. Select and apply the single move producing the largest strict improvement in the global objective. Terminate early once no move strictly improves the schedule.
4. **Performance optimization:** Inner-loop candidate scoring uses exact flat **`Float64Array` delta buffers** rather than rebuilding full day-contribution maps per candidate, evaluating 60 students × 16 weeks in milliseconds before generating an ordered move list with plain-language explanations and before/after metrics.

### 6. Dynamic Headline Metrics (`src/engine/metrics.ts`)

Every headline indicator—peak weekly load, unique overloaded students, overloaded student-weeks, crunch weeks, hidden overloaded students, total excess hours, and tasks moved—is derived directly from the live `SemesterLoadReport` with zero hardcoded UI numbers.

---

## Architecture & Project Structure

```text
Crunch-Week-Radar/
├── index.html                          # Entry HTML, Google Fonts (Geist, Inter, JetBrains Mono)
├── package.json                        # Scripts & dependencies
├── tsconfig.json                       # TypeScript strict configuration
├── vite.config.ts                      # Vite 8 + Tailwind CSS v4 plugin config
└── src/
    ├── main.tsx                        # React 19 root mount
    ├── App.tsx                         # Sticky top bar, role navigation, toast system
    ├── index.css                       # CSS variables, studio dark surfaces, color-blind patterns
    ├── engine/                         # Pure TypeScript mathematical core (zero React imports)
    │   ├── types.ts                    # Domain data model & report interfaces
    │   ├── config.ts                   # Department defaults, caps, holidays, lead days, seed
    │   ├── prng.ts                     # Deterministic Mulberry32 PRNG & shuffle helper
    │   ├── dateUtils.ts                # UTC ISO date math, validation, week indexing
    │   ├── seed.ts                     # Synthetic CSE Semester 5 dataset generator
    │   ├── spread.ts                   # (i + 1)^1.5 lead-up ramp spreading
    │   ├── calibration.ts              # Bayesian shrinkage multiplier k with clamping
    │   ├── load.ts                     # Per-student daily/weekly aggregation & hidden crunches
    │   ├── clash.ts                    # Live clash check & lexicographic candidate ranking
    │   ├── optimizer.ts                # Greedy Flatten Peaks solver with Float64Array deltas
    │   ├── metrics.ts                  # Headline impact metric calculators
    │   ├── csv.ts                      # RFC 4180 CSV parser, Zod schema & formula-injection guard
    │   ├── index.ts                    # Barrel exports
    │   └── engine.test.ts              # 35 Vitest unit tests across 8 suites
    ├── store/
    │   └── useRadarStore.ts            # Zustand v5 store + versioned localStorage (cwr_state_v1)
    ├── hooks/
    │   ├── useWebGLStatus.ts           # WebGL capability & software-renderer detection
    │   └── useAnimatedNumber.ts        # Smooth tabular counter interpolation
    └── components/
        ├── ErrorBoundary.tsx           # Graceful fallback card around 3D viewports
        ├── GuidedDemoOverlay.tsx       # 8-step interactive 90-second walkthrough dock
        ├── ui/
        │   └── StatePrimitives.tsx     # EmptyRadarState SVG & SkylineViewportSkeleton
        ├── scene/
        │   ├── sceneUtils.ts           # Palette constants, procedural radar floor & label textures
        │   ├── SemesterSkyline3D.tsx   # 16-week instanced 3D skyline + Flatten Peaks wave animation
        │   ├── StudentConstellation3D.tsx # 60-student orbital elective cluster view
        │   └── FacultyPreview3D.tsx    # Compact real-time 3D clash & hover-preview skyline
        └── views/
            ├── HodView.tsx             # HOD dashboard, metrics, Flatten Peaks proposal, panels
            ├── Heatmap2DView.tsx       # Accessible 2D Elective Track × Week matrix & sortable table
            ├── FacultyView.tsx         # Deadline composer, verdict card, top-3 dates, ramp chart
            ├── StudentView.tsx         # Personal weekly chart, 7-day breakdown, effort logging
            ├── DataCsvView.tsx         # CSV import/export, caps, lead days & holiday manager
            ├── WeekDrilldownDrawer.tsx # Slide-over week task & overloaded-student breakdown
            ├── StudentCurveModal.tsx   # 16-week SVG personal workload curve dialog
            └── SettingsModal.tsx       # Quick workload caps & reduced-motion sliders
```

---

## Deterministic Seed Dataset

Generated reproducibly from fixed seed **`20260501`** (`src/engine/seed.ts`) modeling **CSE Semester 5 — Autumn 2026** (16 weeks starting Monday **`2026-08-10`**):

- **60 students** split across `CSE-5A` (30) and `CSE-5B` (30); each enrolled in 8 courses (**6 core + 1 department elective + 1 open elective**).
- **12 students** assigned to the overlapping **`EL-ML` (Machine Learning) + `OE-FIN` (Financial Engineering)** elective pair; the remaining 48 students are balanced evenly across the other 8 elective combinations (6 each).
- **9 faculty demo accounts** across 12 courses:
  - **6 Core:** `CS301` Algorithms, `CS302` Operating Systems, `CS303` DBMS, `CS304` Computer Networks, `CS305` Software Engineering, `CS306` Theory of Computation
  - **3 Dept Electives:** `CS351` Machine Learning (`EL-ML`), `CS352` Cloud Infrastructure (`EL-CLD`), `CS353` Computer Graphics (`EL-GFX`)
  - **3 Open Electives:** `OE311` Financial Engineering (`OE-FIN`), `OE312` Bio-Informatics (`OE-BIO`), `OE313` Human-Centered Design (`OE-UX`)
- **43 initial tasks** including **2 fixed university exams** (`T-22` Mid-Semester Exam in Week 8 and `T-43` End-Semester Exam in Week 16, both `movable: false`).
- **5 configured campus holidays:** `2026-08-15`, `2026-09-07`, `2026-10-02`, `2026-10-20`, `2026-11-09`.
- **3 initial actual-hour logs** (`LOG-01`, `LOG-02`, `LOG-03`) leaving `CS302` assignments at `k = 1.00×` for clean live calibration demos.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **UI Framework** | React 19 (`^19.0.1`), TypeScript (`^7.0.2`, `strict: true`) |
| **Build Tool** | Vite 8 (`^8.3.0`) |
| **Styling & Design System** | Tailwind CSS v4 (`^4.3.3`) with CSS custom properties (`:root`), Geist / Inter / JetBrains Mono typography |
| **3D Visualization** | Three.js (`^0.187.0`), React Three Fiber v9 (`^9.1.2`), `@react-three/drei` v10 (`^10.0.7`) — procedural `InstancedMesh` geometry, `RoomEnvironment` PMREM studio reflections, WebGL fallback guard |
| **State & Persistence** | Zustand v5 (`^5.0.3`) + versioned `localStorage` (`cwr_state_v1`) |
| **Validation** | Zod v3 (`^3.24.2`) for strict CSV row validation |
| **Icons** | Lucide React (`^0.546.0`) |
| **Testing** | Vitest v3 (`^3.1.1`) |

---

## Local Setup & Installation

### Prerequisites

- **Node.js** (v18+ recommended) and **npm**

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/202601110072-hub/Crunch-Week-Radar.git
cd Crunch-Week-Radar

# 2. Install dependencies
npm install

# 3. Start the development server (runs on port 3000)
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser.

No environment variables, API keys, or external databases are required to run Crunch Week Radar.

### Production Build & Local Preview

```bash
# Build the static production bundle into dist/
npm run build

# Preview the built static bundle locally
npm run preview
```

---

## Testing & Linting

All unit tests live in `src/engine/engine.test.ts` and validate the pure TypeScript engine across **8 test suites (35 unit tests total)**.

```bash
# Run all 35 Vitest unit tests once
npm test

# Run Vitest in interactive watch mode
npm run test:watch

# Run strict TypeScript type-checking (tsc --noEmit)
npm run lint
```

### Existing Test Suite Coverage (`src/engine/engine.test.ts`)

1. **Lead-up spreading algorithm** (5 tests) — weight normalization across all task types, strictly increasing `(i + 1)^1.5` ramp, exact conservation of `effectiveHours`, custom `leadDays` overrides, safe handling of zero/negative hours.
2. **Shrinkage calibration & clamping** (7 tests) — `k = 1` baseline with no logs, odd/even median calculation, Bayesian shrinkage (`m = 3`), strict `(courseId, taskType)` isolation, upper clamp `2.5`, lower clamp `0.5`, and `NaN` / `Infinity` safety.
3. **Deterministic seed data & hidden overloaded group detection** (4 tests) — identical output for identical seeds, structural department counts and 2 fixed exams, deliberate batch crunch weeks (Weeks 6 & 9), and hidden 12-student overload in Week 11 while batch average stays below cap.
4. **Date utilities & candidate filtering** (4 tests) — real calendar date validation, UTC weekend detection, skipping weekends/holidays/past dates, Monday-anchored semester week mapping.
5. **Clash check & lexicographic ranking** (3 tests) — strict 4-tier lexicographic tie-breaking, Week 13 clash detection with top 3 valid alternatives, no double-counting when editing an existing deadline.
6. **Flatten Peaks greedy semester optimizer** (4 tests) — reduces seeded semester overload within 12 moves with plain-language reasons, never moves fixed (`movable: false`) tasks, never increases overload on balanced or all-fixed schedules, monotonic non-increasing overload at every step.
7. **CSV import/export strict validation** (6 tests) — lossless round-trip of all seeded tasks, empty input rejection, missing header rejection, invalid `courseId` / task type / non-positive hours / impossible dates rejection, duplicate task ID rejection, and spreadsheet formula-injection protection on export.
8. **Headline metrics computation** (2 tests) — safe zeroed metrics on empty task sets and dynamic recomputation when `weeklyCapHours` changes.

> Note: UI component tests and end-to-end browser tests are not currently included; testing focuses on the core scheduling and optimization engine.

---

## Static Deployment

Crunch Week Radar compiles into a zero-backend static Single Page Application in `dist/`.

- **Live Netlify Site:** [https://crunchweekradar.netlify.app](https://crunchweekradar.netlify.app)
- **Netlify Setup:** Connect the repository on branch `main` · Build Command: `npm run build` · Publish Directory: `dist`
- **Vercel Setup:** Connect the repository on branch `main` · Build Command: `npm run build` · Output Directory: `dist`

No server environment variables or secrets are needed for deployment.

---

## Screenshots

> Replace the placeholder links below with captured screenshots stored in e.g. `docs/screenshots/`.

| View | Preview Placeholder |
| :--- | :--- |
| **1. HOD 3D Semester Skyline** | `![HOD 3D Semester Skyline showing Weeks 6, 9, and hidden Week 11 above the 25h cap](docs/screenshots/01-hod-skyline.png)` |
| **2. Flatten Peaks Proposal & Animation** | `![Flatten Peaks wave animation with wireframe before-ghost silhouettes and counting headline metrics](docs/screenshots/02-flatten-peaks.png)` |
| **3. 3D Student Constellation (Week 11)** | `![3D Student Constellation isolating the 12 overloaded ML + Financial Engineering students](docs/screenshots/03-student-constellation.png)` |
| **4. Faculty Live Clash Check** | `![Faculty deadline composer with live verdict, 3D mini skyline preview, and top 3 ranked alternative dates](docs/screenshots/04-faculty-clash-check.png)` |
| **5. Student Personal Workload & Logging** | `![Student 16-week personal bar chart, 7-day breakdown, and actual-effort calibration table](docs/screenshots/05-student-workload.png)` |
| **6. 2D Accessible Heatmap & CSV Validator** | `![Accessible pattern-coded Elective Track × Week heatmap and Zod CSV validator](docs/screenshots/06-heatmap-csv.png)` |

---

## Working Methodology

Developed iteratively across clear engineering phases:

1. **Scaffold, strict TypeScript types & deterministic seed generator** — Mulberry32 PRNG modeling CSE Semester 5 (60 students, 12 courses, 43 tasks, crunch weeks 6 & 9, hidden 12-student `ML + FinEng` crunch in Week 11, 2 fixed university exams).
2. **Pure TypeScript engine & 35 passing Vitest unit tests** — Verified before UI wiring; accelerated optimizer candidate search using flat `Float64Array` delta buffers.
3. **Zustand store, versioned `localStorage` persistence & CSV validation** — Strict RFC 4180 parsing, Zod validation, and formula-injection guards.
4. **Procedural 3D scenes** — `SemesterSkyline3D`, `StudentConstellation3D`, and `FacultyPreview3D` with instanced multi-part geometry, cap planes, hover raycasting, animated overload glow sleeves, and ~2s staggered Flatten Peaks animations.
5. **Role-specific HOD, Faculty & Student workspaces** — Including the Week Drilldown drawer, Student Load Curve SVG modal, and studio dark UI redesign.
6. **90-second Guided Demo & accessibility hardening** — Color-blind-safe hatching patterns, keyboard navigation, ARIA attributes, WebGL fallback, `prefers-reduced-motion`, loading skeletons, empty states, and Error Boundaries.
7. **Verification & static deployment** — Strict `tsc --noEmit` check, 35/35 Vitest unit tests, production Vite bundle, and Netlify deployment.

---

## Assumptions & Current Limitations

- **Demo Accounts Only (No Real Authentication):** Role switching (`HOD Radar`, `Faculty`, `Student`) and individual faculty/student dropdowns use synthetic demo profiles with no login, RBAC backend, or server sessions.
- **Client-Side Local Persistence:** All schedule changes, actual-hour logs, and settings persist only in the current browser's `localStorage` under key `cwr_state_v1`. Changes are not synced across users or devices.
- **Synthetic Deterministic Data:** All 60 students, 9 faculty members, 12 courses, and 43 initial tasks are procedurally generated from seed `20260501` in `src/engine/config.ts`.
- **Configurable Heuristic Defaults:** Default caps (`6h/day`, `25h/week`, `±5d` move window), ramp exponent (`1.5`), shrinkage prior weight (`m = 3`), and lead-up windows are sensible defaults intended to be calibrated per department.
- **Advisory Governance Model:** Faculty retain final scheduling authority—clash warnings and suggested alternative dates can be accepted or overridden.
- **Greedy Optimizer Bounds:** Flatten Peaks uses a greedy heuristic capped at 12 moves within each task's `±moveWindowDays` window rather than an exact integer linear program (ILP), prioritizing deterministic speed and explainability.
- **Single-Department Scope:** Currently models one batch/cohort structure (`CSE Semester 5`) with CSV import/export focused on tasks rather than bulk student/enrollment rosters.

---

## Future Scope

*The items below are planned extensions and are **not** currently implemented in this codebase:*

- **Institutional Authentication & Shared Backend:** Multi-user database persistence with SSO and role-based permissions for HODs, faculty, and students.
- **LMS & Calendar Integrations:** Two-way sync with Canvas, Moodle, Google Classroom, or iCal/Google Calendar feeds to ingest deadlines automatically.
- **Student Roster & Enrollment CSV Import:** Bulk import/export for courses, faculty assignments, and student elective enrollments alongside task schedules.
- **Notification & Approval Workflows:** Formal reschedule request notifications between HODs and course faculty when applying Flatten Peaks proposals.
- **Multi-Semester & Cross-Department Views:** Tracking open electives shared across multiple engineering and humanities departments.
- **Advanced Scheduling Constraints:** Faculty unavailability days, prerequisite ordering between paired lab/lecture tasks, and optional exact solver mode (MILP/CP-SAT) for larger cohorts.
- **Automated UI & E2E Tests:** Adding Playwright/React Testing Library suites on top of the existing 35 engine unit tests.
