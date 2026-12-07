# Crunch Week Radar — Testing & Verification Report

> Evidence-based verification summary for **Crunch Week Radar**.  
> Every automated result below was executed directly against the repository codebase; items requiring a real browser or live screenshot capture are explicitly marked under [Manual Verification Checklist](#6-manual-verification-checklist).

---

## 1. Automated Verification Summary

| Check | Command | Status | Exact Result |
| :--- | :--- | :---: | :--- |
| **Unit Tests** | `npx vitest run` | **PASS** | **1 test file passed · 48 / 48 tests passed** (9 suites, duration `2.72s`, engine execution `1,514ms`, Vitest `v3.2.7`) |
| **TypeScript Strict Check** | `npm run lint` (`tsc --noEmit`) | **PASS** | **0 errors** (`strict: true`) |
| **Production Build** | `npm run build` (`vite build`) | **PASS** | **2,262 modules transformed**, built cleanly in **`1.86s`** (`vite v8.4.1`) |
| **Static Safety Hygiene Scan** | Pattern grep on `src/` & `index.html` | **PASS** | **0 unsafe matches** (only 1 code comment noting absence of `backdrop-filter`) |

---

## 2. Unit Test Suite Breakdown (`src/engine/engine.test.ts`)

All 48 tests exercise the pure TypeScript engine (`src/engine/`) with zero mocks of core math logic:

| # | Suite Name | Tests | Key Behaviors Verified |
| :---: | :--- | :---: | :--- |
| **1** | Lead-up spreading algorithm | **5** | Weight normalization to `1.0` across all 5 task types; strictly increasing `(i + 1)^1.5` ramp; exact conservation of `effectiveHours`; custom `leadDays` override support; zero/negative effort safety without `NaN`. |
| **2** | Shrinkage calibration & clamping | **8** | `k = 1.0` with no logs; odd & even median calculation; Bayesian shrinkage (`m = 3`); strict `(courseId, taskType)` isolation; upper clamp `2.5`; lower clamp `0.5`; `NaN`/`Infinity` fallback to `1.0`; **zero, negative, and non-finite hour log rejection** matching UI validation. |
| **3** | Deterministic seed data & hidden overloaded group detection | **5** | Byte-identical generation for identical seeds; structural counts (60 students, 12 courses, 9 faculty, 43 tasks, 2 fixed exams); deliberate batch crunch weeks (Wks 6 & 9); hidden 12-student `EL-ML` + `OE-FIN` overload in Wk 11 while batch average (`20.83h`) stays below `25h`; **weekly distribution order invariant (`min <= median <= P90 <= peak`)**. |
| **4** | Date utilities & candidate filtering | **4** | Real calendar date validation (rejects invalid dates); UTC weekend detection; candidate filter skipping weekends, holidays, and past dates; Monday-anchored week indexing. |
| **5** | Clash check & lexicographic ranking | **5** | Strict 5-tier lexicographic tie-breaking; Wk 13 clash detection (`24` students over cap) with top 3 valid alternatives; no double-counting when editing an existing deadline; **past-date elevation to `caution` severity**; **symmetric scoring over a single unified week window**. |
| **6** | Flatten Peaks greedy semester optimizer | **5** | Reduces seeded semester overload within 12 moves (`34.64h → 21.03h`, `60 → 0` overloaded students) with plain-language reasons; **never moves fixed (`movable: false`) tasks**; never increases overload on balanced or all-fixed schedules; strictly monotonic non-increasing objective at every step; **exact `distinctMoved` tracking per step snapshot**. |
| **7** | CSV import/export strict validation | **10** | Lossless round-trip of all 43 seeded tasks; empty input rejection; missing required header rejection; invalid `courseId` / task type / non-positive effort / impossible date rejection; duplicate task ID rejection; spreadsheet formula-injection guard on export (`'=CMD...`); **exact physical line numbers across blank spacer rows**; **advisory warnings (unrecognized header columns, out-of-semester dates, weekday campus holidays, non-holiday weekends)**; **`MAX_CSV_ROWS` (`2,000`) safety limit**; **downloadable CSV template round-trip validation**. |
| **8** | Headline metrics computation | **2** | Zeroed metrics safely returned on empty task sets; dynamic recomputation when `weeklyCapHours` changes. |
| **9** | Persisted `localStorage` payload validation | **4** | Accepts valid versioned payload intact; rejects wrong version, malformed `dueDate`, unknown `courseId`, and non-positive `effortHours`; rejects duplicate task IDs; drops orphaned actual-hour logs cleanly and resets invalid active faculty/student IDs to safe defaults. |
| | **Total** | **48** | **48 passed · 0 failed · 0 skipped** |

### Test Fix Recorded During Verification
- During the initial verification run (`47/48` passed), the new CSV advisory warning test passed `2026-08-15` (Saturday) to assert the weekend warning. Because `2026-08-15` is also configured in `DEFAULT_HOLIDAYS[0]` (Independence Day), the holiday check intentionally matched first so weekend holidays do not emit duplicate warnings. The test was updated to use a weekday holiday (`2026-09-07`, `DEFAULT_HOLIDAYS[1]`) and a non-holiday Saturday (`2026-08-22`), after which all **48/48** tests passed.

---

## 3. Production Build & Code-Splitting Output

Executed via `npm run build` (`vite v8.4.1`, minified production client bundle):

```text
dist/index.html                                     1.69 kB │ gzip:   0.78 kB
dist/assets/index-BKQw9fqK.css                     75.46 kB │ gzip:  12.64 kB
dist/assets/rolldown-runtime-BLXQ4ufn.js            0.77 kB │ gzip:   0.44 kB
dist/assets/sceneUtils-BqnOicya.js                  3.48 kB │ gzip:   1.49 kB
dist/assets/FacultyPreview3D-B7jFBv84.js            8.67 kB │ gzip:   2.89 kB
dist/assets/StudentConstellation3D-BahJJiD8.js     18.70 kB │ gzip:   5.43 kB
dist/assets/SemesterSkyline3D-BSJadzVw.js          24.22 kB │ gzip:   6.83 kB
dist/assets/index-B-TlGNZl.js                     752.33 kB │ gzip: 196.52 kB
dist/assets/three-vendor-N6lzpxVG.js            1,081.94 kB │ gzip: 291.30 kB
✓ built in 1.86s
```

- **Build Notes:**
  - `three-vendor` (`1,081.94 kB` raw / `291.30 kB` gzip) and all three 3D scene chunks are dynamically loaded behind `React.lazy` + `Suspense`, preventing Three.js from blocking non-3D views.
  - Vite emits two standard informational warnings (not errors): (1) `__dirname` inside the existing `vite.config.ts` asset-copy plugin hook for future native config loading, and (2) chunk-size notice (`> 500 kB`) due to `index` and lazy `three-vendor`.

---

## 4. Static Safety Hygiene Scan

Scanned all files under `src/` and `index.html` for:
- `backdrop-blur` / `backdrop-filter` (banned over WebGL canvases)
- `dangerouslySetInnerHTML` / `innerHTML` (unsafe HTML injection)
- `eval(` / `new Function` (dynamic code execution)
- `window.alert` / `window.open` (blocked in iframe sandboxes)
- Accidental secret prefixes (`AIza`, `sk-`, `ghp_`)

**Result:** **0 violations.** Only match was a comment at `src/components/scene/SemesterSkyline3D.tsx:816` (`opaque surface — zero backdrop-filter over WebGL`).

---

## 5. Dependency Review (Plain Language)

A read-only dependency check noted two known upstream package advisories:
1. **`zod@3.25.76` (runtime dependency):** Oversized constrained collections can trigger excessive memory usage during validation. **Mitigation implemented in app:** All external user inputs are strictly size-capped before schema validation — CSV uploads are limited to **1 MB** and **`2,000` rows** (`MAX_CSV_ROWS`), and stored `localStorage` payloads are capped at **`2,000` tasks** and **`10,000` logs**.
2. **`vitest@3.2.7` test-runner internals (development-only dependency):** Affects local development/testing tooling only and is **never bundled** into the production `dist/` output.

---

## 6. Manual Verification Checklist

Automated tests cover the core mathematical engine, CSV validation, and `localStorage` validation. The items below **still require manual verification in a real browser** (and on the live deployment [https://crunchweekradar.netlify.app](https://crunchweekradar.netlify.app) after pushing changes):

- [ ] **Live Screenshot Capture:** Capture and commit real screenshots into `docs/screenshots/` for all 6 placeholder entries in `README.md` (HOD Skyline, Flatten Peaks panel & animation, Constellation Wk 11, Faculty Clash Check, Student Workload & Logging, 2D Heatmap & CSV Validator).
- [ ] **Hardware WebGL Interaction:** Hover and click all 16 skyline towers in `SemesterSkyline3D`, orbit/slice `StudentConstellation3D` to Week 11, and hover alternative dates in `FacultyView` to confirm live `FacultyPreview3D` transitions without frame drops or console errors.
- [ ] **Unapplied Preview Sync:** Click **Flatten Peaks** (do **not** click Apply yet), toggle **Before / After**, click a week tower to open `WeekDrilldownDrawer`, and click a student to open `StudentCurveModal` — confirm both show the amber preview banner and match the displayed skyline loads.
- [ ] **Undo Snapshot Safety:** Apply a Flatten Peaks proposal, manually publish a new deadline in **Faculty**, return to **HOD Radar**, and verify stale Undo cannot discard the newly published deadline.
- [ ] **Keyboard-Only Accessibility:** Navigate dialogs (`WeekDrilldownDrawer`, `StudentCurveModal`, `SettingsModal`) using only `Tab`, `Shift+Tab`, and `Escape`; verify focus stays trapped inside the open dialog, background scroll is locked, and focus returns to the triggering button on close. Test sortable table headers (`aria-sort`) in `Heatmap2DView`.
- [ ] **Corrupt `localStorage` Recovery:** Set `localStorage.setItem('cwr_state_v1', '{"version":"bad"}')` in browser DevTools, reload the page, and confirm the app recovers cleanly to the seeded dataset and displays a warning toast.
- [ ] **CSV Template & Line-Number UX:** Download the template CSV from `Data & CSV`, insert blank lines and an intentional error on physical line 6, paste/import it, confirm the validator reports `Line 6`, and verify advisory warnings render cleanly without blocking valid imports.
- [ ] **Mobile Responsiveness (`375px` viewport):** Verify sticky top bar navigation, horizontal touch scrolling inside `WorkloadDistributionChart`, `WorkloadTimelineView`, `Heatmap2DView` bar chart & matrix, and `StudentView` 16-week bar chart without horizontal page overflow.
- [ ] **WebGL Fallback & Reduced Motion:** Disable WebGL (or test with SwiftShader) to confirm graceful fallback to the 2D accessible heatmap, and enable `prefers-reduced-motion` (or the in-app toggle) to verify animations settle cleanly.

---

## 7. Known Testing Limitations

- No automated React component tests (React Testing Library) or headless end-to-end browser tests (Playwright/Cypress) are currently installed in `package.json`.
- Performance measurements for 3D frame rate depend on client GPU/browser hardware and are not asserted in headless Node tests.
