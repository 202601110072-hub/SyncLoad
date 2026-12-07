# SyncLoad — Testing & Verification Report

> Evidence-based verification summary for **SyncLoad** (*Intelligent Academic Workload Optimization Platform*).  
> Every automated result below was executed directly against the repository codebase. Items requiring an interactive browser session, Google Sign-In popup, or live screenshot capture are explicitly listed under [Manual Verification Checklist](#5-manual-verification-checklist).

---

## 1. Automated Verification Summary

| Check | Command / Action | Status | Exact Verified Result |
| :--- | :--- | :---: | :--- |
| **Unit Tests** | `npx vitest run` | **PASS** | **2 test files passed · 59 / 59 tests passed** (`src/engine/engine.test.ts`: 48 tests, `src/engine/v2.test.ts`: 11 tests, duration `2.89s`, Vitest `v5.1.2`) |
| **Firestore Security Rules Lint** | `npx eslint firestore.rules` | **PASS** | **0 errors · 0 warnings** (`@firebase/eslint-plugin-security-rules`) |
| **Firestore Rules Deployment** | Firebase rules deploy | **PASS** | Deployed to database `ai-studio-crunchweekradar-ccebdff0-d4eb-4572-b6e3-ebac7e443212` |
| **TypeScript Strict Check** | `npm run lint` (`tsc --noEmit`) | **PASS** | **0 errors** (`strict: true`) |
| **Production Build** | Vite production build (`compile_applet`) | **PASS** | Compiled cleanly with lazy-loaded 3D chunks |
| **Dependency Resolution** | `npm install --dry-run` | **PASS** | **0 `ERESOLVE` conflicts** (`up to date in 2s`) |
| **Static Safety Hygiene Scan** | Pattern grep on `src/` | **PASS** | **0 unsafe matches** (`dangerouslySetInnerHTML`, `innerHTML`, `window.alert`, `window.open`, `animate-pulse`, `border-l-4`, `service_role`, `PRIVATE_KEY`) |

---

## 2. Unit Test Suite Breakdown

All 59 tests execute against the pure TypeScript engine (`src/engine/`) with zero React imports and zero mocks of core math logic.

### 2.1 Core Workload & Optimizer Suite (`src/engine/engine.test.ts` — 48 tests)

| # | Suite Name | Tests | Key Behaviors Verified |
| :---: | :--- | :---: | :--- |
| **1** | Lead-up spreading algorithm | **5** | Weight normalization to `1.0` across all 5 task types; strictly increasing `(i + 1)^1.5` ramp; exact conservation of `effectiveHours`; custom `leadDays`; zero/negative effort safety without `NaN`. |
| **2** | Shrinkage calibration & clamping | **8** | `k = 1.0` with no logs; odd/even medians; Bayesian shrinkage (`m = 3`); `(courseId, taskType)` isolation; `[0.5, 2.5]` clamping; `NaN`/`Infinity` fallback; rejection of zero/negative/non-finite logs. |
| **3** | Deterministic seed data & hidden overload detection | **5** | Byte-identical generation; 60 students, 12 courses, 9 faculty, 43 tasks, 2 fixed exams; batch crunch weeks (Wks 6 & 9); hidden 12-student `EL-ML` + `OE-FIN` overload in Wk 11; weekly order invariant (`min <= median <= P90 <= peak`). |
| **4** | Date utilities & candidate filtering | **4** | Strict UTC calendar validation (rejects `2026-02-30`); weekend detection; candidate filtering skipping weekends, holidays, and past dates; Monday-anchored week indexing. |
| **5** | Clash check & lexicographic ranking | **5** | 5-tier lexicographic ranking; Wk 13 clash detection with top 3 valid alternatives; no double-counting when editing; past-date severity elevation; symmetric scoring window. |
| **6** | Flatten Peaks greedy optimizer | **5** | Reduces seeded overload within 12 moves with plain-language reasons; fixed (`movable: false`) immutability; no regression on balanced/locked schedules; strictly monotonic non-increasing objective; exact per-step `distinctMoved`. |
| **7** | Single-file CSV import/export validation | **10** | Lossless round-trip of 43 tasks; empty/header/field/date/duplicate rejection; spreadsheet formula-injection guard (`'=CMD...`); exact physical line numbers across blank lines; advisory warnings; `MAX_CSV_ROWS` (`2,000`) limit; downloadable template round-trip. |
| **8** | Headline metrics computation | **2** | Safe zeroed metrics on empty task sets; dynamic recomputation on `weeklyCapHours` changes. |
| **9** | Persisted `localStorage` payload validation | **4** | Valid payload acceptance; version/date/course/effort/duplicate rejection; orphaned log cleanup; safe fallback for invalid active demo IDs. |

### 2.2 SyncLoad Live Data & Intelligence Suite (`src/engine/v2.test.ts` — 11 tests)

| Suite Name | Tests | Key Behaviors Verified |
| :--- | :---: | :--- |
| **Live Data Adapter (`liveAdapter.ts`)** | **3** | Compact starter bundle stays strictly at 10 documents (`<= 10` budget); accurate relational join across all 7 tables plus counting of unscheduled assignments; clean empty-database adaptation. |
| **Multi-Table CSV Validation (`multiCsv.ts`)** | **3** | Lossless template round-trip across all 7 tables in strict FK dependency order (`faculty → students → subjects → enrollments → assignments → deadlines → workload_records`); custom header names via explicit column mapping; exact physical line numbers for in-file duplicates, DB duplicates, `allowUpdateExisting`, missing fields, impossible calendar dates, and FK violations. |
| **Live Analytics & Multi-Facet Filters (`analytics.ts`)** | **1** | Filter option extraction, single-subject slice recomputation through real engine, concentration bands summing exactly to `totalStudents`, faculty share distribution summing to `100%`. |
| **4-Tier Deadline Intelligence (`intelligence.ts`)** | **2** | Transparent `low` / `moderate` / `high` / `critical` week classification with explicit factor explanations and analytical indicator disclaimer; all-`low` classification on empty schedules. |
| **Explainable Flatten Peaks Constraints (`optimizer.ts`)** | **2** | Honest `unresolvableConstraints` diagnostics when all overloaded tasks are locked (`improved: false`); per-move `feasible`, `originalWeekPeakHours`, `proposedWeekPeakHours`, and `constraintsChecked` metadata on improving runs. |

---

## 3. Firestore Rules Security & Audit Notes

- Audited against 10 core data invariants and 12 adversarial payloads documented in `/security_spec.md`.
- Removed static-unprovable `existing().<field> is string` assertions from authenticated `allow list` rules on `faculty`, `subjects`, `assignments`, and `deadlines` so bounded `getDocs(..., limit(500))` list queries succeed without false permission rejections.
- Verified with `npx eslint firestore.rules` (0 errors, 0 warnings) and re-deployed.
- Review and harden `/firestore.rules` before sharing with external users or connecting institutional records.

---

## 4. Dependency Notes

- No `package-lock.json` lockfile is present in the workspace, so `npm audit` reports `ENOLOCK` unless a lockfile is generated (`npm i --package-lock-only`).
- `npm install --dry-run` resolves cleanly with zero `ERESOLVE` conflicts (`@firebase/storage` prints a benign Node engine advisory on Node `v22.23.5`).
- All external user CSV inputs are strictly capped before validation (**1 MB** file size cap, **2,000** rows max), and `localStorage` simulation payloads are capped at **2,000** tasks and **10,000** logs.

---

## 5. Manual Verification Checklist

Automated tests do not replace real browser & live authentication testing. Verify the following interactively before sharing:

- [ ] **Mode Isolation:** Switch between **Simulation Mode** and **Live Data Mode** in the mode bar; confirm edits in Simulation Mode never appear in Live Data Mode and signing out clears Live state without altering Simulation `localStorage`.
- [ ] **Google Sign-In & RBAC:** Sign in as the bootstrapped HOD account (`202601110072@mitaoe.ac.in`), verify `HOD Admin` appears in the mode bar, open **Data & CSV → Database & Roles**, and confirm second test accounts default to `student` with empty `linkedCode`.
- [ ] **Live Starter Sample & Refresh:** In an empty Live database as HOD, click **Load Starter Sample (10 docs)**, click **Refresh**, and confirm real counts (`1 faculty, 1 student, 2 subjects, 2 enrollments, 2 assignments, 2 deadlines`) populate across HOD, Faculty, and Student views.
- [ ] **7-Table CSV Importer:** Download templates for all 7 tables, test drag-and-drop, remap a custom header column, introduce an intentional date/FK/duplicate error to verify exact line-number reporting, then import clean rows and verify post-import summary.
- [ ] **HOD Flatten Peaks Approval Modal:** In Live Data Mode, click **Flatten Peaks**, verify database deadlines are **not** changed automatically, click **Review & Approve for Database**, confirm keyboard focus trap (`Tab`/`Escape`), approve, and verify the new immutable entry in **Optimization Approval Audit Log**.
- [ ] **Interactive Filters & New HOD Tabs:** Filter by Department, Semester, Section, Subject, Academic Week, and Faculty; inspect **Deadline Intelligence** (4-tier risk + disclaimer) and **Analytics & Faculty** tabs.
- [ ] **Hardware WebGL & 2D Fallback:** Interact with 3D Skyline, 3D Constellation, and Faculty 3D Preview; verify mobile horizontal scroll (`375px` viewport) and WebGL-disabled 2D fallback.
- [ ] **Real Screenshots:** Capture and commit real application screenshots into `docs/screenshots/` before final submission.
