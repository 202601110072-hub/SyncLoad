import { describe, expect, it } from 'vitest';
import {
  CALIBRATION_CONFIG,
  DEFAULT_LEAD_DAYS,
  DEFAULT_SETTINGS,
  DEPARTMENT_CONFIG,
  addDays,
  calibrationKey,
  clampFactor,
  compareCandidateScores,
  computeCalibrations,
  computeHeadlineMetrics,
  computeMedian,
  computeRampWeights,
  computeSemesterLoad,
  exportTasksToCsv,
  flattenPeaks,
  generateSeedData,
  getCalibrationFactor,
  getEffectiveHours,
  getValidCandidateDates,
  getWeekIndex,
  importTasksFromCsv,
  isHoliday,
  isValidIsoDate,
  isWeekend,
  runClashCheck,
  spreadTaskHours,
} from './index';
import type { ActualLog, Settings, Task } from './types';

describe('1. Lead-up spreading algorithm', () => {
  it('normalizes ramp weights to sum to 1.0 for every task type default', () => {
    for (const [type, days] of Object.entries(DEFAULT_LEAD_DAYS)) {
      const weights = computeRampWeights(days);
      expect(weights.length, `type ${type}`).toBe(days);
      const sum = weights.reduce((acc, w) => acc + w, 0);
      expect(sum).toBeCloseTo(1, 10);
    }
  });

  it('produces strictly increasing weights proportional to (i+1)^1.5 toward the due date', () => {
    const weights = computeRampWeights(5);
    for (let i = 1; i < weights.length; i++) {
      expect(weights[i]).toBeGreaterThan(weights[i - 1]);
      const expectedRatio = Math.pow(i + 1, 1.5) / Math.pow(i, 1.5);
      expect(weights[i] / weights[i - 1]).toBeCloseTo(expectedRatio, 10);
    }
  });

  it('spreads effective hours so daily sum equals effectiveHours exactly', () => {
    const task: Pick<Task, 'type' | 'dueDate' | 'effortHours'> = {
      type: 'project',
      dueDate: '2026-09-18',
      effortHours: 12,
    };
    const pts = spreadTaskHours(task, 15.6);
    expect(pts).toHaveLength(10);
    expect(pts[pts.length - 1].date).toBe('2026-09-18');
    expect(pts[0].date).toBe('2026-09-09');
    const total = pts.reduce((acc, p) => acc + p.hours, 0);
    expect(total).toBeCloseTo(15.6, 10);
  });

  it('respects custom leadDays overrides in settings', () => {
    const pts = spreadTaskHours(
      { type: 'quiz', dueDate: '2026-08-20', effortHours: 6 },
      6,
      { leadDays: { ...DEFAULT_LEAD_DAYS, quiz: 6 } },
    );
    expect(pts).toHaveLength(6);
    expect(pts[0].date).toBe('2026-08-15');
    expect(pts.reduce((a, p) => a + p.hours, 0)).toBeCloseTo(6, 10);
  });

  it('handles zero or negative effective hours safely without NaN', () => {
    const pts = spreadTaskHours(
      { type: 'assignment', dueDate: '2026-08-20', effortHours: 5 },
      0,
    );
    expect(pts.every((p) => p.hours === 0 && Number.isFinite(p.hours))).toBe(true);
  });
});

describe('2. Shrinkage calibration & clamping', () => {
  const sampleTasks: Task[] = [
    {
      id: 'T1',
      courseId: 'CS301',
      title: 'A1',
      type: 'assignment',
      effortHours: 5,
      dueDate: '2026-08-20',
      movable: true,
    },
    {
      id: 'T2',
      courseId: 'CS301',
      title: 'L1',
      type: 'labRecord',
      effortHours: 4,
      dueDate: '2026-08-21',
      movable: true,
    },
  ];

  it('returns k = 1 when there are no logs', () => {
    const cals = computeCalibrations(sampleTasks, []);
    expect(getCalibrationFactor('CS301', 'assignment', cals)).toBe(1);
    expect(getEffectiveHours(sampleTasks[0], cals)).toBe(5);
  });

  it('computes exact median for odd and even arrays', () => {
    expect(computeMedian([3, 1, 2])).toBe(2);
    expect(computeMedian([1, 2, 3, 10])).toBe(2.5);
    expect(computeMedian([])).toBe(1);
  });

  it('applies Bayesian shrinkage formula k = (n*median + m*1)/(n + m) with m = 3', () => {
    const logs: ActualLog[] = [
      { taskId: 'T1', studentId: 'S1', hours: 10 }, // ratio 2.0
      { taskId: 'T1', studentId: 'S2', hours: 10 }, // ratio 2.0
      { taskId: 'T1', studentId: 'S3', hours: 10 }, // ratio 2.0
    ];
    const cals = computeCalibrations(sampleTasks, logs);
    const entry = cals[calibrationKey('CS301', 'assignment')];
    expect(entry.sampleCount).toBe(3);
    expect(entry.medianRatio).toBeCloseTo(2.0, 10);
    // (3*2 + 3*1) / (3 + 3) = 9/6 = 1.5
    expect(entry.factor).toBeCloseTo(1.5, 10);
    expect(getEffectiveHours(sampleTasks[0], cals)).toBeCloseTo(7.5, 10);
  });

  it('isolates calibration strictly by (courseId, taskType) pair', () => {
    const logs: ActualLog[] = [
      { taskId: 'T1', studentId: 'S1', hours: 10 },
    ];
    const cals = computeCalibrations(sampleTasks, logs);
    expect(getCalibrationFactor('CS301', 'assignment', cals)).toBeGreaterThan(1);
    expect(getCalibrationFactor('CS301', 'labRecord', cals)).toBe(1);
    expect(getCalibrationFactor('CS302', 'assignment', cals)).toBe(1);
  });

  it('clamps extreme high ratios at 2.5', () => {
    const logs: ActualLog[] = Array.from({ length: 20 }, (_, i) => ({
      taskId: 'T1',
      studentId: `S${i}`,
      hours: 50, // ratio 10.0
    }));
    const cals = computeCalibrations(sampleTasks, logs);
    expect(getCalibrationFactor('CS301', 'assignment', cals)).toBe(
      CALIBRATION_CONFIG.maxFactor,
    );
  });

  it('clamps extreme low ratios at 0.5', () => {
    const logs: ActualLog[] = Array.from({ length: 20 }, (_, i) => ({
      taskId: 'T1',
      studentId: `S${i}`,
      hours: 0.2, // ratio 0.04
    }));
    const cals = computeCalibrations(sampleTasks, logs);
    expect(getCalibrationFactor('CS301', 'assignment', cals)).toBe(
      CALIBRATION_CONFIG.minFactor,
    );
  });

  it('clamps NaN / Infinity safely to 1', () => {
    expect(clampFactor(Number.NaN)).toBe(1);
    expect(clampFactor(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

describe('3. Deterministic seed data & hidden overloaded group detection', () => {
  it('generates identical data for the same seed', () => {
    const a = generateSeedData(DEPARTMENT_CONFIG.seed);
    const b = generateSeedData(DEPARTMENT_CONFIG.seed);
    expect(a.students).toEqual(b.students);
    expect(a.tasks).toEqual(b.tasks);
    expect(a.courses).toEqual(b.courses);
  });

  it('meets structural department config counts and includes 2 fixed exams', () => {
    const data = generateSeedData();
    expect(data.students).toHaveLength(60);
    expect(data.courses.filter((c) => !c.isElective)).toHaveLength(6);
    expect(data.courses.filter((c) => c.electiveGroup === 'dept')).toHaveLength(3);
    expect(data.courses.filter((c) => c.electiveGroup === 'open')).toHaveLength(3);
    const fixedExams = data.tasks.filter((t) => !t.movable && t.type === 'exam');
    expect(fixedExams).toHaveLength(2);
    expect(fixedExams.every((e) => Boolean(e.lockedReason))).toBe(true);
  });

  it('creates deliberate batch crunch weeks around Weeks 6 and 9', () => {
    const data = generateSeedData();
    const report = computeSemesterLoad(
      data.students,
      data.courses,
      data.tasks,
      data.logs,
      data.settings,
    );
    const wk6 = report.weeks[5];
    const wk9 = report.weeks[8];
    expect(wk6.studentsOverCap).toBeGreaterThanOrEqual(40);
    expect(wk6.peakStudentHours).toBeGreaterThan(data.settings.weeklyCapHours);
    expect(wk9.studentsOverCap).toBeGreaterThanOrEqual(40);
    expect(wk9.peakStudentHours).toBeGreaterThan(data.settings.weeklyCapHours);
  });

  it('detects the hidden group of 12 overloaded students in Week 11 while batch average looks safe', () => {
    const data = generateSeedData();
    const report = computeSemesterLoad(
      data.students,
      data.courses,
      data.tasks,
      data.logs,
      data.settings,
    );
    const wk11 = report.weeks[10];
    // Batch average looks totally fine (<= 25h cap)!
    expect(wk11.batchAvgHours).toBeLessThan(data.settings.weeklyCapHours);
    // Yet exactly 12 students taking EL-ML + OE-FIN are overloaded!
    expect(wk11.studentsOverCap).toBe(12);
    expect(wk11.isHiddenCrunch).toBe(true);
    expect(wk11.peakStudentHours).toBeGreaterThan(data.settings.weeklyCapHours);

    const hiddenCluster = report.clusters.find(
      (c) => c.comboKey === 'EL-ML+OE-FIN',
    );
    expect(hiddenCluster).toBeDefined();
    expect(hiddenCluster?.studentCount).toBe(12);
    expect(hiddenCluster?.isHiddenRiskGroup).toBe(true);
  });
});

describe('4. Date utilities & candidate filtering (weekends, holidays, past dates)', () => {
  it('validates real calendar dates and rejects invalid ones', () => {
    expect(isValidIsoDate('2026-08-10')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('08/10/2026')).toBe(false);
  });

  it('identifies weekends accurately in UTC', () => {
    expect(isWeekend('2026-08-15')).toBe(true); // Saturday
    expect(isWeekend('2026-08-16')).toBe(true); // Sunday
    expect(isWeekend('2026-08-17')).toBe(false); // Monday
  });

  it('skips weekends, configured holidays, and past dates when generating candidates', () => {
    const customSettings: Settings = {
      ...DEFAULT_SETTINGS,
      holidays: ['2026-09-07', '2026-09-09'],
      referenceDate: '2026-09-08',
      moveWindowDays: 5,
    };
    const candidates = getValidCandidateDates('2026-09-08', customSettings, false);
    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      expect(isWeekend(c.date), `${c.date} is weekend`).toBe(false);
      expect(isHoliday(c.date, customSettings.holidays), `${c.date} is holiday`).toBe(false);
      expect(c.date >= customSettings.referenceDate, `${c.date} is past`).toBe(true);
      expect(c.distanceDays).toBeLessThanOrEqual(5);
      expect(c.date).not.toBe('2026-09-08');
    }
  });

  it('maps semester weeks cleanly from Monday start', () => {
    expect(getWeekIndex('2026-08-10', '2026-08-10')).toBe(1);
    expect(getWeekIndex('2026-08-16', '2026-08-10')).toBe(1);
    expect(getWeekIndex('2026-08-17', '2026-08-10')).toBe(2);
    expect(getWeekIndex(addDays('2026-08-10', 15 * 7), '2026-08-10')).toBe(16);
  });
});

describe('5. Clash check & lexicographic ranking', () => {
  it('ranks candidate scores strictly in lexicographic order', () => {
    const list = [
      { date: '2026-09-10', studentsOverCap: 5, peakWeeklyLoad: 26, totalExcessHours: 10, distanceDays: 1 },
      { date: '2026-09-11', studentsOverCap: 2, peakWeeklyLoad: 30, totalExcessHours: 20, distanceDays: 4 },
      { date: '2026-09-12', studentsOverCap: 2, peakWeeklyLoad: 28, totalExcessHours: 25, distanceDays: 5 },
      { date: '2026-09-14', studentsOverCap: 2, peakWeeklyLoad: 28, totalExcessHours: 12, distanceDays: 3 },
      { date: '2026-09-15', studentsOverCap: 2, peakWeeklyLoad: 28, totalExcessHours: 12, distanceDays: 2 },
    ];
    const sorted = [...list].sort(compareCandidateScores);
    expect(sorted.map((x) => x.date)).toEqual([
      '2026-09-15',
      '2026-09-14',
      '2026-09-12',
      '2026-09-11',
      '2026-09-10',
    ]);
  });

  it('flags students crossing cap when adding a heavy assignment in Week 13 and suggests top 3 valid dates', () => {
    const data = generateSeedData();
    // Week 13 Thu = 2026-11-05
    const draft: Task = {
      id: 'NEW-DEMO',
      courseId: 'CS302',
      title: 'Virtual Memory Paging Assignment',
      type: 'assignment',
      effortHours: 6,
      dueDate: addDays(data.settings.semesterStartDate, 12 * 7 + 3),
      movable: true,
    };
    const res = runClashCheck(
      draft,
      data.tasks,
      data.students,
      data.courses,
      data.logs,
      data.settings,
    );
    expect(res.affectedStudentCount).toBe(60);
    expect(res.newlyCrossingCapCount).toBeGreaterThan(0);
    expect(res.severity).toBe('overload');
    expect(res.topAlternatives).toHaveLength(3);
    for (const alt of res.topAlternatives) {
      expect(isWeekend(alt.date)).toBe(false);
      expect(isHoliday(alt.date, data.settings.holidays)).toBe(false);
      expect(alt.distanceDays).toBeLessThanOrEqual(data.settings.moveWindowDays);
    }
    // Top recommendation should reduce overload compared to original date
    expect(res.topAlternatives[0].studentsOverCap).toBeLessThan(
      res.resultingStudentsOverCap,
    );
  });

  it('does not double-count an existing task when editing its deadline', () => {
    const data = generateSeedData();
    const existing = data.tasks.find((t) => t.id === 'T-01')!;
    const fullReport = computeSemesterLoad(
      data.students,
      data.courses,
      data.tasks,
      data.logs,
      data.settings,
    );
    const res = runClashCheck(
      existing,
      data.tasks,
      data.students,
      data.courses,
      data.logs,
      data.settings,
    );
    expect(res.proposedWeekAggregates[1].peakStudentHours).toBeCloseTo(
      fullReport.weeks[1].peakStudentHours,
      6,
    );
  });
});

describe('6. Flatten Peaks greedy semester optimizer', () => {
  it('reduces overload on the seeded semester within 12 moves and provides plain-language reasons', () => {
    const data = generateSeedData();
    const result = flattenPeaks(
      data.tasks,
      data.students,
      data.courses,
      data.logs,
      data.settings,
    );
    expect(result.improved).toBe(true);
    expect(result.moves.length).toBeGreaterThan(0);
    expect(result.moves.length).toBeLessThanOrEqual(12);
    expect(result.afterMetrics.studentWeeksOverCap).toBeLessThan(
      result.beforeMetrics.studentWeeksOverCap,
    );
    expect(result.afterMetrics.peakWeeklyLoad).toBeLessThanOrEqual(
      result.beforeMetrics.peakWeeklyLoad,
    );
    expect(result.afterMetrics.totalExcessHours).toBeLessThan(
      result.beforeMetrics.totalExcessHours,
    );
    for (const move of result.moves) {
      expect(move.reason.length).toBeGreaterThan(20);
      expect(isWeekend(move.toDate)).toBe(false);
      expect(isHoliday(move.toDate, data.settings.holidays)).toBe(false);
    }
  });

  it('NEVER moves fixed (movable: false) tasks even when they sit in an overloaded week', () => {
    const data = generateSeedData();
    // Add an extra fixed exam in Crunch Week 6
    const extraFixed: Task = {
      id: 'FIXED-TEST',
      courseId: 'CS301',
      title: 'Accreditation Practical Exam',
      type: 'exam',
      effortHours: 14,
      dueDate: addDays(data.settings.semesterStartDate, 5 * 7 + 3),
      movable: false,
      lockedReason: 'Accreditation audit',
    };
    const tasksWithFixed = [...data.tasks, extraFixed];
    const result = flattenPeaks(
      tasksWithFixed,
      data.students,
      data.courses,
      data.logs,
      data.settings,
    );
    const fixedIds = tasksWithFixed.filter((t) => !t.movable).map((t) => t.id);
    for (const fid of fixedIds) {
      const before = tasksWithFixed.find((t) => t.id === fid)!;
      const after = result.afterTasks.find((t) => t.id === fid)!;
      expect(after.dueDate).toBe(before.dueDate);
      expect(result.moves.some((m) => m.taskId === fid)).toBe(false);
    }
  });

  it('never increases overload when already balanced or when all tasks are fixed', () => {
    const data = generateSeedData();
    const allFixed = data.tasks.map((t) => ({ ...t, movable: false }));
    const res = flattenPeaks(
      allFixed,
      data.students,
      data.courses,
      data.logs,
      data.settings,
    );
    expect(res.moves).toHaveLength(0);
    expect(res.improved).toBe(false);
    expect(res.afterMetrics.studentWeeksOverCap).toBe(
      res.beforeMetrics.studentWeeksOverCap,
    );
    expect(res.afterMetrics.totalExcessHours).toBe(
      res.beforeMetrics.totalExcessHours,
    );
  });

  it('monotonically reduces or maintains overload at every single greedy step', () => {
    const data = generateSeedData();
    const res = flattenPeaks(
      data.tasks,
      data.students,
      data.courses,
      data.logs,
      data.settings,
    );
    let prevSW = res.beforeMetrics.studentWeeksOverCap;
    for (const move of res.moves) {
      expect(move.metricsAfter.studentWeeksOverCap).toBeLessThanOrEqual(prevSW);
      prevSW = move.metricsAfter.studentWeeksOverCap;
    }
  });
});

describe('7. CSV import/export strict validation', () => {
  const data = generateSeedData();

  it('round-trips all seeded tasks losslessly through export & import', () => {
    const csv = exportTasksToCsv(data.tasks);
    const parsed = importTasksFromCsv(csv, data.courses);
    expect(parsed.ok).toBe(true);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.tasks).toEqual(data.tasks);
  });

  it('rejects empty CSV input with a clear error', () => {
    const parsed = importTasksFromCsv('   \n  ', data.courses);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors[0].message).toMatch(/empty/i);
  });

  it('rejects CSV missing required header columns', () => {
    const bad = 'id,courseId,title\nT1,CS301,Test';
    const parsed = importTasksFromCsv(bad, data.courses);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors[0].message).toMatch(/missing required header/i);
  });

  it('rejects unknown courseId, invalid task type, non-positive effortHours, and bad dates', () => {
    const badCsv = [
      'id,courseId,title,type,effortHours,dueDate,movable,lockedReason',
      'T-BAD1,NOPE999,Bad Course,assignment,5,2026-09-10,true,',
      'T-BAD2,CS301,Bad Type,essay,5,2026-09-10,true,',
      'T-BAD3,CS301,Zero Effort,assignment,0,2026-09-10,true,',
      'T-BAD4,CS301,Fake Date,quiz,3,2026-02-30,true,',
      'T-BAD5,CS301,Bad Bool,quiz,3,2026-09-10,maybe,',
    ].join('\n');
    const parsed = importTasksFromCsv(badCsv, data.courses);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors.length).toBeGreaterThanOrEqual(5);
    expect(parsed.tasks).toHaveLength(0);
  });

  it('rejects duplicate task IDs inside the same CSV file', () => {
    const dupCsv = [
      'id,courseId,title,type,effortHours,dueDate,movable,lockedReason',
      'T-DUP,CS301,First Task,assignment,4,2026-09-10,true,',
      'T-DUP,CS302,Second Task,quiz,2,2026-09-11,true,',
    ].join('\n');
    const parsed = importTasksFromCsv(dupCsv, data.courses);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors.some((e) => /duplicate/i.test(e.message))).toBe(true);
  });

  it('guards exported CSV cells against formula injection', () => {
    const risky: Task[] = [
      {
        id: 'T-RISK',
        courseId: 'CS301',
        title: '=CMD("calc")',
        type: 'assignment',
        effortHours: 3,
        dueDate: '2026-09-10',
        movable: true,
      },
    ];
    const csv = exportTasksToCsv(risky);
    expect(csv).toContain("'=CMD");
  });
});

describe('8. Headline metrics computation', () => {
  it('computes zeroed metrics safely on empty task sets', () => {
    const data = generateSeedData();
    const report = computeSemesterLoad(
      data.students,
      data.courses,
      [],
      [],
      data.settings,
    );
    const metrics = computeHeadlineMetrics(report, 0);
    expect(metrics.peakWeeklyLoad).toBe(0);
    expect(metrics.studentsOverCapUnique).toBe(0);
    expect(metrics.studentWeeksOverCap).toBe(0);
    expect(metrics.totalExcessHours).toBe(0);
    expect(metrics.tasksMoved).toBe(0);
  });

  it('recomputes metrics dynamically when weekly cap changes', () => {
    const data = generateSeedData();
    const strictReport = computeSemesterLoad(
      data.students,
      data.courses,
      data.tasks,
      data.logs,
      { ...data.settings, weeklyCapHours: 15 },
    );
    const looseReport = computeSemesterLoad(
      data.students,
      data.courses,
      data.tasks,
      data.logs,
      { ...data.settings, weeklyCapHours: 60 },
    );
    const strictM = computeHeadlineMetrics(strictReport);
    const looseM = computeHeadlineMetrics(looseReport);
    expect(strictM.studentWeeksOverCap).toBeGreaterThan(looseM.studentWeeksOverCap);
    expect(looseM.studentWeeksOverCap).toBe(0);
  });
});
