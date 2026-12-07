# Crunch Week Radar

**Vertical:** Campus (Higher Education Academic Operations)

Crunch Week Radar is an interactive academic workload coordination tool for **faculty**, **HODs / coordinators**, and **students** that **prevents student overload at the moment a deadline is set**. It runs 100% client-side and works offline after load, powered by a pure TypeScript mathematical engine and procedural React Three Fiber 3D visualizations.

---

## Real-World Problem

In colleges and universities, every faculty member schedules assignments, lab records, projects, and quizzes for their own course independently. Nobody sees a student's total workload until students are already burning out. Three root causes create hidden crunch weeks:

1. **No shared cross-course deadline view** — faculty publish due dates without visibility into neighboring courses.
2. **Work accumulates *before* a due date** — counting how many deadlines fall in a week misses the multi-day lead-up ramp (a 10-hour project due Monday mostly loads the previous week).
3. **Batch averages hide individual students** — because students pick different elective combinations, a cohort's average weekly load can look calm while a subgroup taking two overlapping electives crosses 30+ hours.

---

## Proposed Solution

Crunch Week Radar replaces reactive damage control with three synchronized role workspaces (switched via demo accounts in the top bar):

- **HOD / Coordinator (`HOD Radar`)**
  - Interactive **3D Semester Skyline** of 16 instanced architectural week-towers (color-blind-safe teal → amber → rose-vermilion palette, floating weekly cap plane, pulsing diamond halos above cap, click any tower to drill down).
  - Toggle between **Peak Student**, **Batch Avg**, and **Overloaded Count** to immediately expose hidden elective spikes.
  - **3D Student Constellation** grouping all 60 students into orbital clusters by elective combination — making the hidden 12-student overloaded cluster visually unmistakable.
  - **Flatten Peaks** greedy optimizer with a ~2-second smooth 3D wave animation, wireframe "before" ghost silhouettes, counting headline impact metrics, Before/After replay toggle, Undo, and plain-language explanations for every move.
  - Full **2D Accessible Heatmap & Sortable Table** toggle (plus automatic WebGL-unsupported fallback and `prefers-reduced-motion` support).
- **Faculty (`Faculty`)**
  - Add or edit deadlines with a **live clash check *before* publishing**.
  - Compact **real-time 3D mini skyline preview** that animates as due dates or hours change — or when hovering over any suggested alternative date.
  - Top 3 lexicographically ranked alternative dates within `±moveWindowDays` (skipping weekends, campus holidays, and past dates), with **Accept Date** or advisory override.
- **Student (`Student`)**
  - Personal 16-week load bar chart based on exact enrolled courses, 7-day breakdown with per-task ramp contributions, and upcoming **Crunch Days** (`> dailyCapHours`).
  - **"This took me X hours"** actual-effort logging that immediately recalibrates future estimates for that `(course, taskType)` pair.
- **Data & CSV (`Data & CSV`)**
  - Strict **Zod-validated CSV import/export** with line-by-line error reporting, spreadsheet formula-injection protection, and zero `dangerouslySetInnerHTML`.
  - Live controls for weekly cap, daily cap, move window, task lead-up windows, campus holidays, and **Reset Demo Data**.
- **Guided Demo (90 seconds)**
  - One-click interactive walkthrough in the top bar that drives real application state across HOD Skyline, Batch Avg vs. Peak, Student Constellation, Faculty clash warning, accepting the #1 suggested date, the Flatten Peaks 3D animation, and Student actual-hour calibration.

---

## Approach & Logic (Pure Engine in `/src/engine`)

All computation lives in `/src/engine` with **zero React imports** and strict TypeScript types.

### 1. Lead-Up Ramp Spreading (`spread.ts`)
Every task spreads its `effectiveHours` over the `N` calendar days ending on its `dueDate` (inclusive). Defaults:
- `assignment`: 5 days · `labRecord`: 4 days · `project`: 10 days · `quiz`: 3 days · `exam`: 7 days

For day index `i = 0 .. N-1` (`N-1` is the due date), raw weights ramp upward toward the deadline:

```text
raw_i = (i + 1)^1.5
weight_i = raw_i / sum(raw_0 .. raw_{N-1})
hours_i = effectiveHours * weight_i
```

**Worked Example (3-day Quiz, 6.0 effective hours, due Wed Sep 2):**
- Raw weights: `1^1.5 = 1.000`, `2^1.5 = 2.828`, `3^1.5 = 5.196` → Sum = `9.025`
- Normalized shares: `11.1%` (Mon), `31.3%` (Tue), `57.6%` (Wed)
- Daily hours: **Mon `0.66h`**, **Tue `1.88h`**, **Wed `3.46h`** → Sum = **`6.00h`**

### 2. Bayesian Shrinkage Calibration (`calibration.ts`)
Per `(courseId, taskType)` pair, given `n` student actual-hour logs with ratios `r_j = actual_j / estimate_j`:

```text
k = clamp( (n * median(r) + m * 1.0) / (n + m), 0.5, 2.5 ),   where m = 3
effectiveHours = effortHours * k
```

With zero logs (`n = 0`), `k = 1.00`.

**Worked Example:** A 7h `CS302` assignment receives 1 student log of `11h` (`r = 11/7 ≈ 1.571`):
- `k = (1 * 1.571 + 3 * 1.0) / (1 + 3) = 4.571 / 4 = 1.14×`
- A single outlier log nudges the estimate gently instead of swinging wildly; as more students log consistently high hours, `k` converges smoothly toward the observed median (clamped to `[0.5, 2.5]`).

### 3. Per-Student Load & Hidden Group Detection (`load.ts`)
Each student's enrolled course contributions are summed per UTC calendar day (`YYYY-MM-DD`) and per Monday–Sunday semester week (`1..16`). Student-days above `dailyCapHours` (default `6h`) and student-weeks above `weeklyCapHours` (default `25h`) are flagged. A week is marked a **Hidden Elective Crunch** when `batchAvgHours <= weeklyCapHours` while `>= 3` students exceed the weekly cap.

### 4. Live Clash Check & Lexicographic Ranking (`clash.ts`)
For a draft or edited deadline, candidate dates within `±moveWindowDays` (default `5`) are filtered to skip **weekends (Sat/Sun)**, **configured holidays**, **past dates (`< referenceDate`)**, and dates outside the semester. Candidates are ranked **lexicographically** (smallest wins):
1. Number of affected students over the weekly cap
2. Peak student weekly load (hours)
3. Total excess weekly hours above cap
4. Absolute distance in days from the original due date

### 5. Flatten Peaks Optimizer (`optimizer.ts`)
A deterministic greedy loop (max **12 moves**):
1. Find the worst overloaded week (ranked by students over cap, then peak load, then total excess hours).
2. Evaluate shifting every **movable** task contributing load to that week across its valid candidate dates (anchored to `±moveWindowDays` from its original date so tasks cannot drift across the semester). Fixed tasks (`movable: false`) are **never** touched.
3. Accept the single move producing the largest strict improvement in the global objective. Stop early if no move strictly improves the schedule.
4. Uses exact flat `Float64Array` delta buffers inside the candidate search so optimizing 60 students × 16 weeks runs in milliseconds, then produces an ordered move list with plain-language reasons.

### 6. Headline Metrics (`metrics.ts`)
Every headline stat (peak weekly load, unique overloaded students, overloaded student-weeks, crunch weeks, hidden overloaded students, total excess hours, tasks moved) is computed purely from the live `SemesterLoadReport` — zero hardcoded numbers.

---

## Technology Stack

- **Frontend:** React 19, TypeScript (`strict: true`), Vite 8, Tailwind CSS v4
- **3D Engine:** Three.js, React Three Fiber v9, `@react-three/drei` v10 (100% procedural geometry, `InstancedMesh`, `RoomEnvironment` PMREM studio reflections, software-WebGL guard)
- **State & Persistence:** Zustand v5 + versioned `localStorage` (`cwr_state_v1`)
- **Validation:** Zod v3 (strict RFC 4180 CSV parser & row validation)
- **Testing:** Vitest v3 (35 unit tests covering all engine algorithms and edge cases)
- **Icons:** Lucide React

---

## Working Methodology

Built iteratively across 7 phases:
1. **Scaffold, config, strict types & deterministic seed generator** (Mulberry32 PRNG, CSE Semester 5 baseline with 60 students, 6 core + 3 dept elective + 3 open elective courses, crunch weeks 6 & 9, hidden 12-student `ML + FinEng` crunch in week 11, and 2 fixed university exams).
2. **Pure TypeScript engine & 35 passing Vitest unit tests** (verified before UI construction; accelerated optimizer inner loop with `Float64Array` delta evaluation).
3. **Zustand store, versioned `localStorage` persistence & CSV validation**.
4. **Procedural 3D scenes** (`SemesterSkyline3D`, `StudentConstellation3D`, `FacultyPreview3D`) with instanced multi-part geometry, cap planes, hover raycasting, and ~2s staggered Flatten Peaks animation.
5. **Interactive HOD, Faculty & Student workspaces** plus Week Drilldown drawer and Student Load Curve SVG modal.
6. **90-second Guided Demo**, color-blind-safe hatching patterns, keyboard accessibility, ARIA labels, WebGL fallback, `prefers-reduced-motion`, and Error Boundaries.
7. **Documentation, TypeScript strict lint, Vitest run & production static build**.

---

## Assumptions & Limitations

- **Demo Accounts (No Real Auth):** Role switching (`HOD Radar`, `Faculty`, `Student`) and individual account selectors use synthetic demo profiles with no real authentication or server sessions.
- **Synthetic Deterministic Data:** All 60 students, 9 faculty members, 12 courses, and 43 initial tasks are procedurally generated from a fixed seed (`20260501`) defined in `src/engine/config.ts`.
- **Configurable Defaults:** Default caps (`6h/day`, `25h/week`, `±5d` move window) and task lead-up windows are sensible defaults meant to be tuned per department in `Data & CSV`.
- **Advisory Tool:** Faculty always retain final decision authority — clash warnings and alternative dates can be accepted or overridden.
- **Client-Side Persistence:** All edits persist locally in the browser's `localStorage` under key `cwr_state_v1` and work offline after initial load.

---

## How to Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## How to Test & Lint

```bash
# Run all 35 Vitest unit tests
npm test

# Type-check with TypeScript (strict mode)
npm run lint

# Build production static bundle
npm run build
```

## Deploying as a Static Site (Vercel / Netlify)

Crunch Week Radar compiles to a zero-backend static SPA in `dist/`.

- **Vercel:** Connect the repository on branch `main`, set Build Command to `npm run build`, Output Directory to `dist`.
- **Netlify:** Connect the repository on branch `main`, set Build Command to `npm run build`, Publish Directory to `dist`.

No environment variables or API keys are required.

---

## Screenshots

- `[Screenshot Placeholder 1: HOD 3D Semester Skyline showing Weeks 6, 9, and hidden Week 11 above the 25h cap]`
- `[Screenshot Placeholder 2: Flatten Peaks mid-animation with wireframe ghost silhouettes and counting headline metrics]`
- `[Screenshot Placeholder 3: 3D Student Constellation isolating the 12 overloaded ML + Financial Engineering students]`
- `[Screenshot Placeholder 4: Faculty live clash check with 3D mini preview and top 3 ranked alternative dates]`
- `[Screenshot Placeholder 5: Student personal weekly load chart and actual-effort calibration log]`
- `[Screenshot Placeholder 6: Accessible 2D pattern-coded heatmap & Zod CSV validator]`
