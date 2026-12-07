import { create } from 'zustand';
import {
  STORAGE_VERSION,
  addDays,
  computeHeadlineMetrics,
  computeSemesterLoad,
  flattenPeaks,
  generateSeedData,
  validatePersistedPayload,
} from '../engine';
import type {
  ActualLog,
  Course,
  FacultyMember,
  FlattenResult,
  HeadlineMetrics,
  Role,
  SemesterLoadReport,
  Settings,
  Student,
  Task,
  TaskType,
} from '../engine';

export type SkylineMetricMode = 'peak' | 'average' | 'overloaded';
export type HodSceneTab = 'skyline' | 'constellation';
export type ViewMode = '3d' | '2d';

export interface FacultyDraft {
  id: string | null; // null when creating a new task
  courseId: string;
  title: string;
  type: TaskType;
  effortHours: number;
  dueDate: string;
  movable: boolean;
  lockedReason: string;
  hoveredAltDate: string | null;
}

export interface PersistedPayload {
  version: string;
  tasks: Task[];
  logs: ActualLog[];
  settings: Settings;
  tasksMovedCount: number;
  activeRole: Role;
  activeFacultyId: string;
  activeStudentId: string;
  viewMode: ViewMode;
}

export interface ToastMessage {
  id: number;
  tone: 'info' | 'success' | 'warning';
  text: string;
}

export interface RadarState {
  // Immutable catalog from deterministic seed config
  departmentName: string;
  termLabel: string;
  faculty: FacultyMember[];
  courses: Course[];
  students: Student[];

  // Mutable persisted domain state
  tasks: Task[];
  logs: ActualLog[];
  settings: Settings;
  tasksMovedCount: number;

  // Derived engine report & headline metrics (always in sync)
  report: SemesterLoadReport;
  metrics: HeadlineMetrics;

  // Snapshot before Flatten Peaks for animation & undo
  flattenProposal: FlattenResult | null;
  flattenPreviewMode: 'current' | 'before' | 'after';
  proposalApplied: boolean;
  flattenAnimTrigger: number; // increments when Flatten animation starts
  lastAppliedUndoTasks: Task[] | null;
  lastAppliedBeforeMetrics: HeadlineMetrics | null;
  lastAppliedBeforeMovedCount: number;

  // UI & navigation state
  activeRole: Role;
  activeFacultyId: string;
  activeStudentId: string;
  hodSceneTab: HodSceneTab;
  skylineMetricMode: SkylineMetricMode;
  viewMode: ViewMode;
  selectedWeekIndex: number | null;
  selectedStudentModalId: string | null;
  settingsOpen: boolean;
  reducedMotionOverride: boolean | null;

  // Faculty live deadline composer draft (shared with Guided Demo!)
  facultyDraft: FacultyDraft;

  // Guided Demo state
  demoActive: boolean;
  demoStep: number;
  demoPlaying: boolean;

  // Toast notifications
  toast: ToastMessage | null;

  // Actions
  setActiveRole: (role: Role) => void;
  setActiveFacultyId: (id: string) => void;
  setActiveStudentId: (id: string) => void;
  setHodSceneTab: (tab: HodSceneTab) => void;
  setSkylineMetricMode: (mode: SkylineMetricMode) => void;
  setViewMode: (mode: ViewMode) => void;
  setSelectedWeekIndex: (week: number | null) => void;
  setSelectedStudentModalId: (studentId: string | null) => void;
  setSettingsOpen: (open: boolean) => void;
  setReducedMotionOverride: (val: boolean | null) => void;

  // Domain actions
  updateFacultyDraft: (patch: Partial<FacultyDraft>) => void;
  resetFacultyDraft: (courseId?: string) => void;
  loadTaskIntoDraft: (task: Task) => void;
  publishTask: (task: Omit<Task, 'id'> & { id?: string }) => Task;
  deleteTask: (taskId: string) => void;
  replaceAllTasks: (tasks: Task[]) => void;
  logActualHours: (taskId: string, studentId: string, hours: number) => void;
  updateSettings: (patch: Partial<Settings>) => void;

  // Optimizer actions
  runFlattenPeaks: (autoApply?: boolean) => FlattenResult;
  setFlattenPreviewMode: (mode: 'current' | 'before' | 'after') => void;
  applyFlattenProposal: () => void;
  dismissFlattenProposal: () => void;
  undoLastFlatten: () => void;

  // Guided Demo actions
  startGuidedDemo: () => void;
  stopGuidedDemo: () => void;
  setDemoStep: (step: number) => void;
  setDemoPlaying: (playing: boolean) => void;

  // Persistence & feedback
  resetDemoData: (silent?: boolean) => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  clearToast: () => void;
}

const seed = generateSeedData();

function defaultDraft(semesterStartDate: string, courseId: string = 'CS302'): FacultyDraft {
  return {
    id: null,
    courseId,
    title: '',
    type: 'assignment',
    effortHours: 6,
    dueDate: addDays(semesterStartDate, 12 * 7 + 4), // Fri of Week 13
    movable: true,
    lockedReason: '',
    hoveredAltDate: null,
  };
}

const catalogIds = {
  courseIds: new Set(seed.courses.map((c) => c.id)),
  facultyIds: new Set(seed.faculty.map((f) => f.id)),
  studentIds: new Set(seed.students.map((s) => s.id)),
  defaultFacultyId: 'FAC-2',
  defaultStudentId: 'STU-01',
};

function safeLoadPersisted(): {
  payload: PersistedPayload | null;
  recovered: boolean;
} {
  if (typeof window === 'undefined') return { payload: null, recovered: false };
  try {
    const raw = window.localStorage.getItem(STORAGE_VERSION);
    if (!raw) return { payload: null, recovered: false };
    const parsed: unknown = JSON.parse(raw);
    const validated = validatePersistedPayload(parsed, catalogIds);
    if (!validated) {
      try {
        window.localStorage.removeItem(STORAGE_VERSION);
      } catch {
        // Ignore removal errors
      }
      return { payload: null, recovered: true };
    }
    return { payload: validated, recovered: false };
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_VERSION);
    } catch {
      // Ignore removal errors
    }
    return { payload: null, recovered: true };
  }
}

function safePersist(state: {
  tasks: Task[];
  logs: ActualLog[];
  settings: Settings;
  tasksMovedCount: number;
  activeRole: Role;
  activeFacultyId: string;
  activeStudentId: string;
  viewMode: ViewMode;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PersistedPayload = {
      version: STORAGE_VERSION,
      tasks: state.tasks,
      logs: state.logs,
      settings: state.settings,
      tasksMovedCount: state.tasksMovedCount,
      activeRole: state.activeRole,
      activeFacultyId: state.activeFacultyId,
      activeStudentId: state.activeStudentId,
      viewMode: state.viewMode,
    };
    window.localStorage.setItem(STORAGE_VERSION, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode failures cleanly
  }
}

function computeDerived(
  tasks: Task[],
  logs: ActualLog[],
  settings: Settings,
  tasksMovedCount: number,
) {
  const report = computeSemesterLoad(
    seed.students,
    seed.courses,
    tasks,
    logs,
    settings,
  );
  const metrics = computeHeadlineMetrics(report, tasksMovedCount);
  return { report, metrics };
}

const loadResult = safeLoadPersisted();
let persisted = loadResult.payload;
let storageRecovered = loadResult.recovered;

let initialTasks = persisted?.tasks ?? seed.tasks;
let initialLogs = persisted?.logs ?? seed.logs;
let initialSettings: Settings = persisted?.settings ?? {
  ...seed.settings,
  holidays: [...seed.settings.holidays],
  leadDays: { ...seed.settings.leadDays },
};
let initialMoved = persisted?.tasksMovedCount ?? 0;

let initialDerived: ReturnType<typeof computeDerived>;
try {
  initialDerived = computeDerived(
    initialTasks,
    initialLogs,
    initialSettings,
    initialMoved,
  );
} catch {
  // Belt-and-suspenders guard so corrupted storage never crashes startup
  persisted = null;
  storageRecovered = true;
  initialTasks = seed.tasks;
  initialLogs = seed.logs;
  initialSettings = {
    ...seed.settings,
    holidays: [...seed.settings.holidays],
    leadDays: { ...seed.settings.leadDays },
  };
  initialMoved = 0;
  initialDerived = computeDerived(
    initialTasks,
    initialLogs,
    initialSettings,
    initialMoved,
  );
}

let toastSeq = 1;

/**
 * Returns the report and task list matching what is currently displayed in the HOD view
 * (so drilldown drawers and student modals always stay in sync during proposal previews).
 */
export function getActiveScheduleView(state: Pick<
  RadarState,
  'activeRole' | 'report' | 'tasks' | 'flattenProposal' | 'flattenPreviewMode' | 'proposalApplied'
>): {
  report: SemesterLoadReport;
  tasks: Task[];
  previewBanner: string | null;
} {
  if (state.activeRole === 'hod' && state.flattenProposal && state.flattenProposal.improved) {
    if (state.flattenPreviewMode === 'before') {
      return {
        report: state.flattenProposal.beforeReport,
        tasks: state.flattenProposal.beforeTasks,
        previewBanner: 'Viewing Before-Flatten baseline snapshot',
      };
    }
    if (state.flattenPreviewMode === 'after' && !state.proposalApplied) {
      return {
        report: state.flattenProposal.afterReport,
        tasks: state.flattenProposal.afterTasks,
        previewBanner: 'Previewing unapplied Flatten Peaks proposal',
      };
    }
  }
  return {
    report: state.report,
    tasks: state.tasks,
    previewBanner: null,
  };
}

export const useRadarStore = create<RadarState>((set, get) => {
  const persistCurrent = () => {
    const s = get();
    safePersist({
      tasks: s.tasks,
      logs: s.logs,
      settings: s.settings,
      tasksMovedCount: s.tasksMovedCount,
      activeRole: s.activeRole,
      activeFacultyId: s.activeFacultyId,
      activeStudentId: s.activeStudentId,
      viewMode: s.viewMode,
    });
  };

  return {
    departmentName: seed.departmentName,
    termLabel: seed.termLabel,
    faculty: seed.faculty,
    courses: seed.courses,
    students: seed.students,

    tasks: initialTasks,
    logs: initialLogs,
    settings: initialSettings,
    tasksMovedCount: initialMoved,

    report: initialDerived.report,
    metrics: initialDerived.metrics,

    flattenProposal: null,
    flattenPreviewMode: 'current',
    proposalApplied: false,
    flattenAnimTrigger: 0,
    lastAppliedUndoTasks: null,
    lastAppliedBeforeMetrics: null,
    lastAppliedBeforeMovedCount: 0,

    activeRole: persisted?.activeRole ?? 'hod',
    activeFacultyId: persisted?.activeFacultyId ?? 'FAC-2', // Dr. Priya Nair (Operating Systems)
    activeStudentId: persisted?.activeStudentId ?? 'STU-01', // Member of hidden EL-ML + OE-FIN combo
    hodSceneTab: 'skyline',
    skylineMetricMode: 'peak',
    viewMode: persisted?.viewMode ?? '3d',
    selectedWeekIndex: null,
    selectedStudentModalId: null,
    settingsOpen: false,
    reducedMotionOverride: null,

    facultyDraft: defaultDraft(initialSettings.semesterStartDate, 'CS302'),

    demoActive: false,
    demoStep: 0,
    demoPlaying: false,

    toast: storageRecovered
      ? {
          id: ++toastSeq,
          tone: 'warning',
          text: 'Saved browser data was corrupted and safely reset to the seeded semester baseline.',
        }
      : null,

    setActiveRole: (role) => {
      set({ activeRole: role });
      persistCurrent();
    },

    setActiveFacultyId: (id) => {
      const courses = get().courses.filter((c) => c.facultyId === id);
      const firstCourse = courses[0]?.id ?? get().facultyDraft.courseId;
      set((s) => ({
        activeFacultyId: id,
        facultyDraft: { ...s.facultyDraft, courseId: firstCourse, hoveredAltDate: null },
      }));
      persistCurrent();
    },

    setActiveStudentId: (id) => {
      set({ activeStudentId: id });
      persistCurrent();
    },

    setHodSceneTab: (tab) => set({ hodSceneTab: tab }),
    setSkylineMetricMode: (mode) => set({ skylineMetricMode: mode }),

    setViewMode: (mode) => {
      set({ viewMode: mode });
      persistCurrent();
    },

    setSelectedWeekIndex: (week) => set({ selectedWeekIndex: week }),
    setSelectedStudentModalId: (studentId) =>
      set({ selectedStudentModalId: studentId }),
    setSettingsOpen: (open) => set({ settingsOpen: open }),
    setReducedMotionOverride: (val) => set({ reducedMotionOverride: val }),

    updateFacultyDraft: (patch) =>
      set((s) => ({ facultyDraft: { ...s.facultyDraft, ...patch } })),

    resetFacultyDraft: (courseId) => {
      const s = get();
      const targetCourse =
        courseId ??
        s.courses.find((c) => c.facultyId === s.activeFacultyId)?.id ??
        'CS302';
      set({
        facultyDraft: defaultDraft(s.settings.semesterStartDate, targetCourse),
      });
    },

    loadTaskIntoDraft: (task) => {
      const course = get().courses.find((c) => c.id === task.courseId);
      set({
        activeRole: 'faculty',
        activeFacultyId: course?.facultyId ?? get().activeFacultyId,
        facultyDraft: {
          id: task.id,
          courseId: task.courseId,
          title: task.title,
          type: task.type,
          effortHours: task.effortHours,
          dueDate: task.dueDate,
          movable: task.movable,
          lockedReason: task.lockedReason ?? '',
          hoveredAltDate: null,
        },
      });
      persistCurrent();
    },

    publishTask: (input) => {
      const s = get();
      const existingIdx = input.id
        ? s.tasks.findIndex((t) => t.id === input.id)
        : -1;
      const finalId =
        input.id ??
        `T-${String(
          s.tasks.reduce((max, t) => {
            const m = /^T-(\d+)$/.exec(t.id);
            return m ? Math.max(max, Number(m[1])) : max;
          }, 43) + 1,
        ).padStart(2, '0')}`;

      const nextTask: Task = {
        id: finalId,
        courseId: input.courseId,
        title: input.title.trim(),
        type: input.type,
        effortHours: input.effortHours,
        dueDate: input.dueDate,
        movable: input.movable,
        ...(input.lockedReason?.trim()
          ? { lockedReason: input.lockedReason.trim() }
          : {}),
      };

      const nextTasks =
        existingIdx >= 0
          ? s.tasks.map((t, i) => (i === existingIdx ? nextTask : t))
          : [...s.tasks, nextTask];

      const derived = computeDerived(
        nextTasks,
        s.logs,
        s.settings,
        s.tasksMovedCount,
      );

      set({
        tasks: nextTasks,
        ...derived,
        flattenProposal: null,
        flattenPreviewMode: 'current',
        proposalApplied: false,
        lastAppliedUndoTasks: null,
        lastAppliedBeforeMetrics: null,
        lastAppliedBeforeMovedCount: 0,
        facultyDraft: defaultDraft(s.settings.semesterStartDate, nextTask.courseId),
      });
      persistCurrent();
      return nextTask;
    },

    deleteTask: (taskId) => {
      const s = get();
      const target = s.tasks.find((t) => t.id === taskId);
      if (!target) return;
      const nextTasks = s.tasks.filter((t) => t.id !== taskId);
      const nextLogs = s.logs.filter((l) => l.taskId !== taskId);
      const derived = computeDerived(
        nextTasks,
        nextLogs,
        s.settings,
        s.tasksMovedCount,
      );
      set({
        tasks: nextTasks,
        logs: nextLogs,
        ...derived,
        flattenProposal: null,
        flattenPreviewMode: 'current',
        proposalApplied: false,
        lastAppliedUndoTasks: null,
        lastAppliedBeforeMetrics: null,
        lastAppliedBeforeMovedCount: 0,
      });
      persistCurrent();
      get().showToast(`Removed "${target.title}".`, 'info');
    },

    replaceAllTasks: (tasks) => {
      const s = get();
      const validIds = new Set(tasks.map((t) => t.id));
      const nextLogs = s.logs.filter((l) => validIds.has(l.taskId));
      const derived = computeDerived(tasks, nextLogs, s.settings, 0);
      set({
        tasks,
        logs: nextLogs,
        tasksMovedCount: 0,
        ...derived,
        flattenProposal: null,
        flattenPreviewMode: 'current',
        proposalApplied: false,
        lastAppliedUndoTasks: null,
        lastAppliedBeforeMetrics: null,
        lastAppliedBeforeMovedCount: 0,
      });
      persistCurrent();
    },

    logActualHours: (taskId, studentId, hours) => {
      const s = get();
      const cleanHours = Math.round(hours * 10) / 10;
      const newLog: ActualLog = {
        id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        taskId,
        studentId,
        hours: cleanHours,
        loggedAt: new Date().toISOString().slice(0, 10),
      };
      const nextLogs = [...s.logs, newLog];
      const derived = computeDerived(
        s.tasks,
        nextLogs,
        s.settings,
        s.tasksMovedCount,
      );
      set({
        logs: nextLogs,
        ...derived,
        flattenProposal: null,
        flattenPreviewMode: 'current',
        proposalApplied: false,
      });
      persistCurrent();
    },

    updateSettings: (patch) => {
      const s = get();
      const nextSettings: Settings = {
        ...s.settings,
        ...patch,
        holidays: patch.holidays ?? s.settings.holidays,
        leadDays: patch.leadDays
          ? { ...s.settings.leadDays, ...patch.leadDays }
          : s.settings.leadDays,
      };
      const derived = computeDerived(
        s.tasks,
        s.logs,
        nextSettings,
        s.tasksMovedCount,
      );
      set({
        settings: nextSettings,
        ...derived,
        flattenProposal: null,
        flattenPreviewMode: 'current',
        proposalApplied: false,
      });
      persistCurrent();
    },

    runFlattenPeaks: (autoApply = false) => {
      const s = get();
      const result = flattenPeaks(
        s.tasks,
        s.students,
        s.courses,
        s.logs,
        s.settings,
      );

      if (!result.improved) {
        set({
          flattenProposal: result,
          flattenPreviewMode: 'current',
          proposalApplied: false,
        });
        get().showToast(
          'Schedule is already optimal within the current move window.',
          'info',
        );
        return result;
      }

      if (autoApply) {
        const nextMoved = s.tasksMovedCount + result.afterMetrics.tasksMoved;
        set((prev) => ({
          tasks: result.afterTasks,
          report: result.afterReport,
          metrics: { ...result.afterMetrics, tasksMoved: nextMoved },
          tasksMovedCount: nextMoved,
          flattenProposal: result,
          flattenPreviewMode: 'after',
          proposalApplied: true,
          flattenAnimTrigger: prev.flattenAnimTrigger + 1,
          lastAppliedUndoTasks: result.beforeTasks,
          lastAppliedBeforeMetrics: result.beforeMetrics,
          lastAppliedBeforeMovedCount: s.tasksMovedCount,
        }));
        persistCurrent();
      } else {
        set((prev) => ({
          flattenProposal: result,
          flattenPreviewMode: 'after',
          proposalApplied: false,
          flattenAnimTrigger: prev.flattenAnimTrigger + 1,
        }));
        const swSaved =
          result.beforeMetrics.studentWeeksOverCap -
          result.afterMetrics.studentWeeksOverCap;
        get().showToast(
          `Proposed ${result.moves.length} move${result.moves.length === 1 ? '' : 's'} (−${swSaved} overloaded student-wk${swSaved === 1 ? '' : 's'}). Review and click Apply to commit.`,
          'info',
        );
      }

      return result;
    },

    setFlattenPreviewMode: (mode) =>
      set((prev) => ({
        flattenPreviewMode: mode,
        flattenAnimTrigger: prev.flattenAnimTrigger + 1,
      })),

    applyFlattenProposal: () => {
      const s = get();
      const prop = s.flattenProposal;
      if (!prop || !prop.improved || s.proposalApplied) return;
      const nextMoved = s.tasksMovedCount + prop.afterMetrics.tasksMoved;
      set({
        tasks: prop.afterTasks,
        report: prop.afterReport,
        metrics: { ...prop.afterMetrics, tasksMoved: nextMoved },
        tasksMovedCount: nextMoved,
        lastAppliedUndoTasks: prop.beforeTasks,
        lastAppliedBeforeMetrics: prop.beforeMetrics,
        lastAppliedBeforeMovedCount: s.tasksMovedCount,
        flattenPreviewMode: 'after',
        proposalApplied: true,
      });
      persistCurrent();
      get().showToast(
        `Applied ${prop.moves.length} moves — peak load dropped ${prop.beforeMetrics.peakWeeklyLoad.toFixed(1)}h → ${prop.afterMetrics.peakWeeklyLoad.toFixed(1)}h.`,
        'success',
      );
    },

    dismissFlattenProposal: () =>
      set({
        flattenProposal: null,
        flattenPreviewMode: 'current',
        proposalApplied: false,
      }),

    undoLastFlatten: () => {
      const s = get();
      if (!s.lastAppliedUndoTasks) return;
      const restoredMoved = s.lastAppliedBeforeMovedCount;
      const derived = computeDerived(
        s.lastAppliedUndoTasks,
        s.logs,
        s.settings,
        restoredMoved,
      );
      set((prev) => ({
        tasks: s.lastAppliedUndoTasks!,
        tasksMovedCount: restoredMoved,
        ...derived,
        flattenProposal: null,
        flattenPreviewMode: 'current',
        proposalApplied: false,
        flattenAnimTrigger: prev.flattenAnimTrigger + 1,
        lastAppliedUndoTasks: null,
        lastAppliedBeforeMetrics: null,
        lastAppliedBeforeMovedCount: 0,
      }));
      persistCurrent();
      get().showToast('Restored deadlines prior to Flatten Peaks.', 'info');
    },

    startGuidedDemo: () => {
      get().resetDemoData(true);
      set({
        demoActive: true,
        demoStep: 0,
        demoPlaying: true,
        activeRole: 'hod',
        hodSceneTab: 'skyline',
        skylineMetricMode: 'peak',
        selectedWeekIndex: null,
        selectedStudentModalId: null,
        settingsOpen: false,
      });
    },

    stopGuidedDemo: () =>
      set({
        demoActive: false,
        demoPlaying: false,
      }),

    setDemoStep: (step) => set({ demoStep: step }),
    setDemoPlaying: (playing) => set({ demoPlaying: playing }),

    resetDemoData: (silent = false) => {
      const fresh = generateSeedData();
      const derived = computeDerived(
        fresh.tasks,
        fresh.logs,
        fresh.settings,
        0,
      );
      set((prev) => ({
        tasks: fresh.tasks,
        logs: fresh.logs,
        settings: fresh.settings,
        tasksMovedCount: 0,
        ...derived,
        flattenProposal: null,
        flattenPreviewMode: 'current',
        proposalApplied: false,
        flattenAnimTrigger: prev.flattenAnimTrigger + 1,
        lastAppliedUndoTasks: null,
        lastAppliedBeforeMetrics: null,
        lastAppliedBeforeMovedCount: 0,
        selectedWeekIndex: null,
        selectedStudentModalId: null,
        activeFacultyId: 'FAC-2',
        activeStudentId: 'STU-01',
        facultyDraft: defaultDraft(fresh.settings.semesterStartDate, 'CS302'),
      }));
      persistCurrent();
      if (!silent) {
        get().showToast('Demo data reset to seeded CSE Semester 5 baseline.', 'info');
      }
    },

    showToast: (text, tone = 'info') => {
      const id = ++toastSeq;
      set({ toast: { id, tone, text } });
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          if (get().toast?.id === id) {
            set({ toast: null });
          }
        }, 4200);
      }
    },

    clearToast: () => set({ toast: null }),
  };
});
