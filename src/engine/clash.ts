import { computeCalibrations, getCalibrationFactor } from './calibration';
import {
  addDays,
  formatShortDate,
  formatWeekdayShort,
  getWeekIndex,
  isHoliday,
  isPastDate,
  isWeekend,
  isWithinSemester,
} from './dateUtils';
import { computeSemesterLoad } from './load';
import { round2 } from './metrics';
import { spreadTaskHours } from './spread';
import type {
  ActualLog,
  CandidateDateScore,
  ClashCheckResult,
  Course,
  Settings,
  Student,
  Task,
} from './types';

export interface LexScore {
  studentsOverCap: number;
  peakWeeklyLoad: number;
  totalExcessHours: number;
  distanceDays: number;
  date: string;
}

const EPS = 1e-6;

/**
 * Lexicographic comparator for candidate dates:
 * (1) fewer students over weekly cap
 * (2) lower peak student weekly load
 * (3) lower total excess hours
 * (4) smaller distance from original date
 * (5) deterministic chronological tie-break
 */
export function compareCandidateScores(a: LexScore, b: LexScore): number {
  if (a.studentsOverCap !== b.studentsOverCap) {
    return a.studentsOverCap - b.studentsOverCap;
  }
  if (Math.abs(a.peakWeeklyLoad - b.peakWeeklyLoad) > EPS) {
    return a.peakWeeklyLoad - b.peakWeeklyLoad;
  }
  if (Math.abs(a.totalExcessHours - b.totalExcessHours) > EPS) {
    return a.totalExcessHours - b.totalExcessHours;
  }
  if (a.distanceDays !== b.distanceDays) {
    return a.distanceDays - b.distanceDays;
  }
  return a.date.localeCompare(b.date);
}

/**
 * Generates valid candidate due dates within ±moveWindowDays of originalDate,
 * skipping weekends, holidays, past dates (< settings.referenceDate), dates outside
 * the semester window, and optionally excluding the original date itself.
 */
export function getValidCandidateDates(
  originalDate: string,
  settings: Settings,
  includeOriginal: boolean = false,
): { date: string; signedOffsetDays: number; distanceDays: number }[] {
  const windowDays = Math.max(1, Math.round(settings.moveWindowDays));
  const results: { date: string; signedOffsetDays: number; distanceDays: number }[] = [];

  for (let offset = -windowDays; offset <= windowDays; offset++) {
    if (!includeOriginal && offset === 0) continue;
    const candidate = addDays(originalDate, offset);
    if (isWeekend(candidate)) continue;
    if (isHoliday(candidate, settings.holidays)) continue;
    if (isPastDate(candidate, settings.referenceDate)) continue;
    if (!isWithinSemester(candidate, settings.semesterStartDate, settings.totalWeeks)) {
      continue;
    }
    results.push({
      date: candidate,
      signedOffsetDays: offset,
      distanceDays: Math.abs(offset),
    });
  }

  return results;
}

function getAffectedWeeks(task: Task, settings: Settings): number[] {
  const spread = spreadTaskHours(task, task.effortHours, settings);
  const set = new Set<number>();
  for (const pt of spread) {
    const wk = getWeekIndex(pt.date, settings.semesterStartDate);
    if (wk >= 1 && wk <= settings.totalWeeks) {
      set.add(wk);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

function upsertTask(existingTasks: readonly Task[], candidateTask: Task): Task[] {
  const idx = existingTasks.findIndex((t) => t.id === candidateTask.id);
  if (idx === -1) {
    return [...existingTasks, candidateTask];
  }
  const next = [...existingTasks];
  next[idx] = candidateTask;
  return next;
}

/**
 * Evaluates a new or edited deadline BEFORE publishing, returning overload metrics
 * and the top 3 lexicographically ranked alternative dates within moveWindowDays.
 */
export function runClashCheck(
  draftTask: Task,
  existingTasks: readonly Task[],
  students: readonly Student[],
  courses: readonly Course[],
  logs: readonly ActualLog[],
  settings: Settings,
): ClashCheckResult {
  // Baseline excludes the task if we are editing an existing task ID
  const baselineTasks = existingTasks.filter((t) => t.id !== draftTask.id);
  const baselineReport = computeSemesterLoad(
    students,
    courses,
    baselineTasks,
    logs,
    settings,
  );

  const affectedStudentIds = students
    .filter((s) => s.courseIds.includes(draftTask.courseId))
    .map((s) => s.id);
  const affectedSet = new Set(affectedStudentIds);

  const proposedTasks = upsertTask(baselineTasks, draftTask);
  const proposedReport = computeSemesterLoad(
    students,
    courses,
    proposedTasks,
    logs,
    settings,
  );

  const calibrations = computeCalibrations(proposedTasks, logs);
  const calibrationFactor = getCalibrationFactor(
    draftTask.courseId,
    draftTask.type,
    calibrations,
  );
  const effectiveHours = draftTask.effortHours * calibrationFactor;

  const affectedWeekIndices = getAffectedWeeks(draftTask, settings);
  const originalWeekIndex = getWeekIndex(
    draftTask.dueDate,
    settings.semesterStartDate,
  );

  // Measure enrolled-student load across the weeks touched by the draft task
  const evalWindow = (
    report: ReturnType<typeof computeSemesterLoad>,
    weekIndices: number[],
  ) => {
    const overStudents = new Set<string>();
    let peak = 0;
    let totalExcess = 0;

    for (const wk of weekIndices) {
      for (const sid of affectedSet) {
        const sw = report.students[sid]?.weeks[wk - 1];
        if (!sw) continue;
        if (sw.hours > peak) peak = sw.hours;
        if (sw.overWeeklyCap) {
          overStudents.add(sid);
          totalExcess += sw.excessHours;
        }
      }
    }

    return { overStudents, peak, totalExcess };
  };

  const baseEval = evalWindow(baselineReport, affectedWeekIndices);
  const propEval = evalWindow(proposedReport, affectedWeekIndices);

  const newlyCrossingStudentIds = Array.from(propEval.overStudents).filter(
    (sid) => !baseEval.overStudents.has(sid),
  );

  // Score every valid alternative date across the full union of its own affected weeks + original affected weeks
  // so shifting load doesn't look artificially good while hiding a spike in the destination week.
  const candidates = getValidCandidateDates(draftTask.dueDate, settings, false);
  const scored: CandidateDateScore[] = candidates.map((cand) => {
    const movedTask: Task = { ...draftTask, dueDate: cand.date };
    const candTasks = upsertTask(baselineTasks, movedTask);
    const candReport = computeSemesterLoad(
      students,
      courses,
      candTasks,
      logs,
      settings,
    );

    const candWeeks = getAffectedWeeks(movedTask, settings);
    const unionWeeks = Array.from(
      new Set([...affectedWeekIndices, ...candWeeks]),
    ).sort((a, b) => a - b);

    const candBase = evalWindow(baselineReport, unionWeeks);
    const candProp = evalWindow(candReport, unionWeeks);

    // Count student-weeks over cap on enrolled students across the union window
    let studentWeeksOver = 0;
    let newlyCrossing = 0;
    for (const sid of affectedSet) {
      if (candProp.overStudents.has(sid) && !candBase.overStudents.has(sid)) {
        newlyCrossing++;
      }
      for (const wk of unionWeeks) {
        if (candReport.students[sid]?.weeks[wk - 1]?.overWeeklyCap) {
          studentWeeksOver++;
        }
      }
    }

    const candWeekIdx = getWeekIndex(cand.date, settings.semesterStartDate);
    const sign = cand.signedOffsetDays > 0 ? `+${cand.signedOffsetDays}d` : `${cand.signedOffsetDays}d`;

    return {
      date: cand.date,
      weekIndex: candWeekIdx,
      distanceDays: cand.distanceDays,
      signedOffsetDays: cand.signedOffsetDays,
      studentsOverCap: candProp.overStudents.size,
      newlyCrossingCap: newlyCrossing,
      peakWeeklyLoad: round2(candProp.peak),
      totalExcessHours: round2(candProp.totalExcess + studentWeeksOver * 0),
      deltaStudentsOverCap: candProp.overStudents.size - propEval.overStudents.size,
      deltaPeakHours: round2(candProp.peak - propEval.peak),
      label: `${formatWeekdayShort(cand.date)}, ${formatShortDate(cand.date)} (Wk ${candWeekIdx}, ${sign})`,
    };
  });

  scored.sort(compareCandidateScores);
  const topAlternatives = scored.slice(0, 3);

  const weekendOrHoliday =
    isWeekend(draftTask.dueDate) || isHoliday(draftTask.dueDate, settings.holidays);
  const pastDate = isPastDate(draftTask.dueDate, settings.referenceDate);

  const severity: ClashCheckResult['severity'] =
    propEval.overStudents.size > 0
      ? 'overload'
      : propEval.peak >= settings.weeklyCapHours * 0.8 || weekendOrHoliday
        ? 'caution'
        : 'safe';

  return {
    originalDate: draftTask.dueDate,
    originalWeekIndex,
    effectiveHours: round2(effectiveHours),
    calibrationFactor: round2(calibrationFactor),
    affectedStudentIds,
    affectedStudentCount: affectedStudentIds.length,
    baselineStudentsOverCap: baseEval.overStudents.size,
    resultingStudentsOverCap: propEval.overStudents.size,
    newlyCrossingCapCount: newlyCrossingStudentIds.length,
    newlyCrossingStudentIds,
    resultingPeakWeeklyLoad: round2(propEval.peak),
    baselinePeakWeeklyLoad: round2(baseEval.peak),
    totalExcessHours: round2(propEval.totalExcess),
    baselineTotalExcessHours: round2(baseEval.totalExcess),
    affectedWeekIndices,
    isWeekendOrHoliday: weekendOrHoliday,
    isPastDate: pastDate,
    severity,
    topAlternatives,
    proposedWeekAggregates: proposedReport.weeks,
  };
}
