import { create } from 'zustand';
import {
  DEFAULT_ANALYTICS_FILTERS,
  STORAGE_VERSION,
  adaptLiveDatasetToEngine,
  addDays,
  buildSimulationMetadata,
  computeHeadlineMetrics,
  computeSemesterLoad,
  countLiveRecords,
  emptyLiveDataset,
  flattenPeaks,
  generateSeedData,
  getWeekIndex,
  validatePersistedPayload,
} from '../engine';
import type {
  ActualLog,
  AnalyticsFilterState,
  AppMode,
  CompletionStatus,
  Course,
  DatasetMetadataMaps,
  DbAssignment,
  DbDeadline,
  FacultyMember,
  FlattenResult,
  HeadlineMetrics,
  LiveDatasetBundle,
  LiveTableCounts,
  OptimizationAuditRecord,
  Role,
  SemesterLoadReport,
  Settings,
  Student,
  Task,
  TaskType,
} from '../engine';
import { formatFriendlyDbError, type ConnectivityState } from '../lib/firebase';
import {
  approveAndSaveFlattenProposal,
  deleteAssignmentAndDeadline,
  loadAllLiveData,
  seedCompactStarterSample,
  upsertAssignmentAndDeadline,
  upsertStudentWorkloadLog,
  type UserProfileDoc,
} from '../lib/liveDb';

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

export type LiveSyncStatus = 'idle' | 'loading' | 'synced' | 'error' | 'offline';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

interface SimulationSnapshot {
  tasks: Task[];
  logs: ActualLog[];
  settings: Settings;
  tasksMovedCount: number;
  activeFacultyId: string;
  activeStudentId: string;
  facultyDraft: FacultyDraft;
  lastAppliedUndoTasks: Task[] | null;
  lastAppliedBeforeMetrics: HeadlineMetrics | null;
  lastAppliedBeforeMovedCount: number;
}

export interface RadarState {
  // Mode & strict dataset isolation
  appMode: AppMode;
  datasetMeta: DatasetMetadataMaps;
  unscheduledAssignmentsCount: number;
  liveBundle: LiveDatasetBundle;
  liveCounts: LiveTableCounts;
  liveAudits: OptimizationAuditRecord[];
  liveSyncStatus: LiveSyncStatus;
  liveLastSyncedAt: string | null;
  liveError: string | null;
  liveConnectivity: ConnectivityState;
  liveBusy: boolean;

  // Firebase Auth & verified server RBAC profile (Live Data Mode)
  authReady: boolean;
  authUser: AuthUserSummary | null;
  userProfile: UserProfileDoc | null;

  // Multi-facet interactive academic analytics filters
  analyticsFilters: AnalyticsFilterState;

  // Active dataset catalog (deterministic seed in Simulation, Firestore in Live)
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

  // Mode, auth, live Firestore & filter actions
  setAppMode: (mode: AppMode) => void;
  setAuthState: (user: AuthUserSummary | null, profile: UserProfileDoc | null, ready?: boolean) => void;
  setLiveConnectivity: (state: ConnectivityState) => void;
  refreshLiveDataset: (silent?: boolean) => Promise<void>;
  seedLiveStarterSample: () => Promise<boolean>;
  publishTaskLive: (task: Omit<Task, 'id'> & { id?: string }) => Promise<Task | null>;
  deleteTaskLive: (taskId: string) => Promise<boolean>;
  logActualHoursLive: (
    taskId: string,
    studentId: string,
    hours: number,
    completionStatus?: CompletionStatus,
  ) => Promise<boolean>;
  approveLiveFlattenProposal: (note?: string) => Promise<boolean>;
  setAnalyticsFilters: (patch: Partial<AnalyticsFilterState>) => void;
  resetAnalyticsFilters: () => void;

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
  students: Student[],
  courses: Course[],
  tasks: Task[],
  logs: ActualLog[],
  settings: Settings,
  tasksMovedCount: number,
) {
  const report = computeSemesterLoad(students, courses, tasks, logs, settings);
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
    seed.students,
    seed.courses,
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
    seed.students,
    seed.courses,
    initialTasks,
    initialLogs,
    initialSettings,
    initialMoved,
  );
}

const initialSimMeta = buildSimulationMetadata(seed.students, seed.courses, initialTasks);
const emptyBundle = emptyLiveDataset();
let simSnapshot: SimulationSnapshot = {
  tasks: initialTasks,
  logs: initialLogs,
  settings: initialSettings,
  tasksMovedCount: initialMoved,
  activeFacultyId: persisted?.activeFacultyId ?? 'FAC-2',
  activeStudentId: persisted?.activeStudentId ?? 'STU-01',
  facultyDraft: defaultDraft(initialSettings.semesterStartDate, 'CS302'),
  lastAppliedUndoTasks: null,
  lastAppliedBeforeMetrics: null,
  lastAppliedBeforeMovedCount: 0,
};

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
    // Strict mode isolation: never write live database records into Simulation localStorage
    if (s.appMode !== 'simulation') return;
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

  const projectLiveBundleIntoState = (
    bundle: LiveDatasetBundle,
    settings: Settings,
    prevFacultyId: string,
    prevStudentId: string,
    profile: UserProfileDoc | null,
  ) => {
    const adapted = adaptLiveDatasetToEngine(bundle);
    const derived = computeDerived(
      adapted.students,
      adapted.courses,
      adapted.tasks,
      adapted.logs,
      settings,
      0,
    );

    const nextFacultyId =
      profile?.role === 'faculty' &&
      profile.linkedCode &&
      adapted.faculty.some((f) => f.id === profile.linkedCode)
        ? profile.linkedCode
        : adapted.faculty.some((f) => f.id === prevFacultyId)
          ? prevFacultyId
          : adapted.faculty[0]?.id ?? '';

    const nextStudentId =
      profile?.role === 'student' &&
      profile.linkedCode &&
      adapted.students.some((st) => st.id === profile.linkedCode)
        ? profile.linkedCode
        : adapted.students.some((st) => st.id === prevStudentId)
          ? prevStudentId
          : adapted.students[0]?.id ?? '';

    const nextDraftCourse =
      adapted.courses.find((c) => c.facultyId === nextFacultyId)?.id ??
      adapted.courses[0]?.id ??
      '';

    return {
      departmentName: adapted.departmentLabel,
      termLabel: adapted.termLabel,
      faculty: adapted.faculty,
      courses: adapted.courses,
      students: adapted.students,
      tasks: adapted.tasks,
      logs: adapted.logs,
      tasksMovedCount: 0,
      datasetMeta: adapted.meta,
      unscheduledAssignmentsCount: adapted.unscheduledAssignmentsCount,
      ...derived,
      activeFacultyId: nextFacultyId,
      activeStudentId: nextStudentId,
      facultyDraft: defaultDraft(settings.semesterStartDate, nextDraftCourse),
      flattenProposal: null,
      flattenPreviewMode: 'current' as const,
      proposalApplied: false,
      lastAppliedUndoTasks: null,
      lastAppliedBeforeMetrics: null,
      lastAppliedBeforeMovedCount: 0,
      selectedWeekIndex: null,
      selectedStudentModalId: null,
    };
  };

  return {
    appMode: 'simulation',
    datasetMeta: initialSimMeta,
    unscheduledAssignmentsCount: 0,
    liveBundle: emptyBundle,
    liveCounts: countLiveRecords(emptyBundle),
    liveAudits: [],
    liveSyncStatus: 'idle',
    liveLastSyncedAt: null,
    liveError: null,
    liveConnectivity: 'checking',
    liveBusy: false,

    authReady: false,
    authUser: null,
    userProfile: null,

    analyticsFilters: { ...DEFAULT_ANALYTICS_FILTERS },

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
        s.students,
        s.courses,
        nextTasks,
        s.logs,
        s.settings,
        s.tasksMovedCount,
      );

      set({
        tasks: nextTasks,
        datasetMeta:
          s.appMode === 'simulation'
            ? buildSimulationMetadata(s.students, s.courses, nextTasks)
            : s.datasetMeta,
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
        s.students,
        s.courses,
        nextTasks,
        nextLogs,
        s.settings,
        s.tasksMovedCount,
      );
      set({
        tasks: nextTasks,
        logs: nextLogs,
        datasetMeta:
          s.appMode === 'simulation'
            ? buildSimulationMetadata(s.students, s.courses, nextTasks)
            : s.datasetMeta,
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
      const derived = computeDerived(s.students, s.courses, tasks, nextLogs, s.settings, 0);
      set({
        tasks,
        logs: nextLogs,
        tasksMovedCount: 0,
        datasetMeta:
          s.appMode === 'simulation'
            ? buildSimulationMetadata(s.students, s.courses, tasks)
            : s.datasetMeta,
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
        s.students,
        s.courses,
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
        s.students,
        s.courses,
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
        const unresolvableCount = result.unresolvableConstraints?.length ?? 0;
        set({
          flattenProposal: result,
          flattenPreviewMode: 'current',
          proposalApplied: false,
        });
        get().showToast(
          unresolvableCount > 0
            ? `No improving shift found — ${unresolvableCount} constraint note${unresolvableCount === 1 ? '' : 's'} explained below.`
            : 'Schedule is already optimal within the current move window.',
          'info',
        );
        return result;
      }

      // Safety guard: never auto-modify live database deadlines
      const shouldAutoApply = autoApply && s.appMode === 'simulation';

      if (shouldAutoApply) {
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
          s.appMode === 'live'
            ? `Proposed ${result.moves.length} move${result.moves.length === 1 ? '' : 's'} (−${swSaved} overloaded student-wk${swSaved === 1 ? '' : 's'}). Review and confirm HOD approval to save to database.`
            : `Proposed ${result.moves.length} move${result.moves.length === 1 ? '' : 's'} (−${swSaved} overloaded student-wk${swSaved === 1 ? '' : 's'}). Review and click Apply to commit.`,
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
      if (s.appMode === 'live') {
        get().showToast(
          'Live deadlines require explicit HOD approval via the Review & Approve modal.',
          'warning',
        );
        return;
      }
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
      if (!s.lastAppliedUndoTasks || s.appMode !== 'simulation') return;
      const restoredMoved = s.lastAppliedBeforeMovedCount;
      const derived = computeDerived(
        s.students,
        s.courses,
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

    setAppMode: (mode) => {
      const s = get();
      if (s.appMode === mode) return;

      if (mode === 'live') {
        // Freeze Simulation snapshot cleanly before entering Live Data Mode
        simSnapshot = {
          tasks: s.tasks,
          logs: s.logs,
          settings: s.settings,
          tasksMovedCount: s.tasksMovedCount,
          activeFacultyId: s.activeFacultyId,
          activeStudentId: s.activeStudentId,
          facultyDraft: s.facultyDraft,
          lastAppliedUndoTasks: s.lastAppliedUndoTasks,
          lastAppliedBeforeMetrics: s.lastAppliedBeforeMetrics,
          lastAppliedBeforeMovedCount: s.lastAppliedBeforeMovedCount,
        };
        const projected = projectLiveBundleIntoState(
          s.liveBundle,
          s.settings,
          '',
          '',
          s.userProfile,
        );
        set({
          appMode: 'live',
          demoActive: false,
          demoPlaying: false,
          analyticsFilters: { ...DEFAULT_ANALYTICS_FILTERS },
          ...projected,
        });
        if (s.userProfile && s.authUser?.emailVerified) {
          void get().refreshLiveDataset(true);
        }
      } else {
        // Restore Simulation snapshot strictly isolated from Live DB records
        const derived = computeDerived(
          seed.students,
          seed.courses,
          simSnapshot.tasks,
          simSnapshot.logs,
          simSnapshot.settings,
          simSnapshot.tasksMovedCount,
        );
        set({
          appMode: 'simulation',
          departmentName: seed.departmentName,
          termLabel: seed.termLabel,
          faculty: seed.faculty,
          courses: seed.courses,
          students: seed.students,
          tasks: simSnapshot.tasks,
          logs: simSnapshot.logs,
          settings: simSnapshot.settings,
          tasksMovedCount: simSnapshot.tasksMovedCount,
          datasetMeta: buildSimulationMetadata(seed.students, seed.courses, simSnapshot.tasks),
          unscheduledAssignmentsCount: 0,
          ...derived,
          activeFacultyId: simSnapshot.activeFacultyId,
          activeStudentId: simSnapshot.activeStudentId,
          facultyDraft: simSnapshot.facultyDraft,
          lastAppliedUndoTasks: simSnapshot.lastAppliedUndoTasks,
          lastAppliedBeforeMetrics: simSnapshot.lastAppliedBeforeMetrics,
          lastAppliedBeforeMovedCount: simSnapshot.lastAppliedBeforeMovedCount,
          flattenProposal: null,
          flattenPreviewMode: 'current',
          proposalApplied: false,
          selectedWeekIndex: null,
          selectedStudentModalId: null,
          analyticsFilters: { ...DEFAULT_ANALYTICS_FILTERS },
        });
      }
    },

    setAuthState: (user, profile, ready = true) => {
      const s = get();
      if (!user || !profile) {
        const cleared = emptyLiveDataset();
        const extra =
          s.appMode === 'live'
            ? projectLiveBundleIntoState(cleared, s.settings, '', '', null)
            : {};
        set({
          authReady: ready,
          authUser: null,
          userProfile: null,
          liveBundle: cleared,
          liveCounts: countLiveRecords(cleared),
          liveAudits: [],
          liveSyncStatus: 'idle',
          liveLastSyncedAt: null,
          liveError: null,
          ...extra,
        });
        return;
      }

      set({
        authReady: ready,
        authUser: user,
        userProfile: profile,
        liveError: null,
      });

      if (get().appMode === 'live' && user.emailVerified) {
        void get().refreshLiveDataset(true);
      }
    },

    setLiveConnectivity: (liveConnectivity) => set({ liveConnectivity }),

    refreshLiveDataset: async (silent = false) => {
      const s = get();
      if (!s.authUser || !s.userProfile) {
        set({
          liveSyncStatus: 'idle',
          liveError: null,
        });
        return;
      }
      if (!s.authUser.emailVerified) {
        set({
          liveSyncStatus: 'error',
          liveError: 'A verified email address is required to access Live Data Mode.',
        });
        return;
      }
      set({ liveSyncStatus: 'loading', liveError: null });
      try {
        const res = await loadAllLiveData(s.userProfile);
        const latest = get();
        const liveProjection =
          latest.appMode === 'live'
            ? projectLiveBundleIntoState(
                res.bundle,
                latest.settings,
                latest.activeFacultyId,
                latest.activeStudentId,
                latest.userProfile,
              )
            : {};
        set({
          liveBundle: res.bundle,
          liveCounts: res.counts,
          liveAudits: res.audits,
          liveSyncStatus: 'synced',
          liveLastSyncedAt: res.syncedAtIso,
          liveError: null,
          liveConnectivity: 'online',
          ...liveProjection,
        });
        if (!silent) {
          get().showToast(
            `Synced ${res.counts.total} live database record${res.counts.total === 1 ? '' : 's'}.`,
            'success',
          );
        }
      } catch (err) {
        const friendly = formatFriendlyDbError(err);
        const offline = friendly.toLowerCase().includes('offline');
        set({
          liveSyncStatus: offline ? 'offline' : 'error',
          liveConnectivity: offline ? 'offline' : get().liveConnectivity,
          liveError: friendly,
        });
        if (!silent) {
          get().showToast(friendly, 'warning');
        }
      }
    },

    seedLiveStarterSample: async () => {
      const s = get();
      if (!s.authUser || s.userProfile?.role !== 'hod') {
        get().showToast('Only an authorized HOD account can load the starter dataset.', 'warning');
        return false;
      }
      set({ liveBusy: true });
      try {
        const res = await seedCompactStarterSample(s.authUser.uid, s.liveBundle);
        await get().refreshLiveDataset(true);
        get().showToast(
          `Starter sample loaded: ${res.totalInserted} inserted, ${res.totalSkipped} skipped${res.failed > 0 ? `, ${res.failed} failed` : ''}.`,
          res.failed > 0 ? 'warning' : 'success',
        );
        return res.failed === 0;
      } catch (err) {
        get().showToast(formatFriendlyDbError(err), 'warning');
        return false;
      } finally {
        set({ liveBusy: false });
      }
    },

    publishTaskLive: async (input) => {
      const s = get();
      if (!s.authUser || !s.userProfile) {
        get().showToast('Sign in with Google to publish deadlines to the live database.', 'warning');
        return null;
      }
      const course = s.courses.find((c) => c.id === input.courseId);
      if (!course) {
        get().showToast('Select a valid subject imported into the live database.', 'warning');
        return null;
      }
      const role = s.userProfile.role;
      const isAuthorized =
        role === 'hod' ||
        (role === 'faculty' &&
          s.userProfile.linkedCode.length > 0 &&
          course.facultyId === s.userProfile.linkedCode);
      if (!isAuthorized) {
        get().showToast(
          'Your account role cannot publish deadlines for this subject. Ask an HOD to assign your faculty code.',
          'warning',
        );
        return null;
      }

      const isUpdate = Boolean(
        input.id && s.liveBundle.assignments.some((a) => a.assignmentCode === input.id),
      );
      const finalId =
        input.id ??
        `ASG-${String(
          s.liveBundle.assignments.reduce((max, a) => {
            const m = /^ASG-(\d+)$/i.exec(a.assignmentCode);
            return m ? Math.max(max, Number(m[1])) : max;
          }, 0) + 1,
        ).padStart(2, '0')}`;

      const existingMeta = s.datasetMeta.assignmentMeta[finalId];
      const assignment: DbAssignment = {
        assignmentCode: finalId,
        subjectCode: course.id,
        facultyCode: course.facultyId,
        title: input.title.trim().slice(0, 160),
        assessmentType: input.type,
        estimatedHours: input.effortHours,
        difficulty:
          existingMeta?.difficulty ??
          (input.type === 'exam' ? 5 : input.type === 'project' ? 4 : input.type === 'assignment' ? 3 : 2),
        movable: input.movable,
        lockedReason: (input.lockedReason ?? '').trim().slice(0, 160),
      };
      const deadline: DbDeadline = {
        assignmentId: finalId,
        facultyCode: course.facultyId,
        deadlineDate: input.dueDate,
        deadlineType:
          existingMeta?.deadlineType ??
          (input.type === 'exam' ? 'exam' : input.type === 'project' ? 'milestone' : 'hard'),
        priority:
          existingMeta?.priority ??
          (!input.movable ? 'critical' : input.effortHours >= 8 ? 'high' : input.effortHours >= 4 ? 'medium' : 'low'),
      };

      set({ liveBusy: true });
      try {
        await upsertAssignmentAndDeadline(
          s.authUser.uid,
          assignment,
          deadline,
          isUpdate,
          role,
        );
        await get().refreshLiveDataset(true);
        const saved: Task = {
          id: finalId,
          courseId: assignment.subjectCode,
          title: assignment.title,
          type: assignment.assessmentType,
          effortHours: assignment.estimatedHours,
          dueDate: deadline.deadlineDate,
          movable: assignment.movable,
          ...(assignment.lockedReason ? { lockedReason: assignment.lockedReason } : {}),
        };
        return saved;
      } catch (err) {
        get().showToast(formatFriendlyDbError(err), 'warning');
        return null;
      } finally {
        set({ liveBusy: false });
      }
    },

    deleteTaskLive: async (taskId) => {
      const s = get();
      if (!s.authUser || !s.userProfile) {
        get().showToast('Sign in to remove live deadlines.', 'warning');
        return false;
      }
      const target = s.liveBundle.assignments.find((a) => a.assignmentCode === taskId);
      if (!target) return false;

      const role = s.userProfile.role;
      const canDelete =
        role === 'hod' ||
        (role === 'faculty' &&
          s.userProfile.linkedCode === target.facultyCode &&
          target.movable);
      if (!canDelete) {
        get().showToast(
          'Only an HOD (or assigned faculty for movable assessments) can delete this deadline.',
          'warning',
        );
        return false;
      }

      set({ liveBusy: true });
      try {
        await deleteAssignmentAndDeadline(taskId);
        await get().refreshLiveDataset(true);
        get().showToast(`Deleted "${target.title}" from live database.`, 'info');
        return true;
      } catch (err) {
        get().showToast(formatFriendlyDbError(err), 'warning');
        return false;
      } finally {
        set({ liveBusy: false });
      }
    },

    logActualHoursLive: async (taskId, studentId, hours, completionStatus = 'completed') => {
      const s = get();
      if (!s.authUser || !s.userProfile) {
        get().showToast('Sign in to save actual effort hours to the live database.', 'warning');
        return false;
      }
      const role = s.userProfile.role;
      const canLog =
        role === 'hod' || (role === 'student' && s.userProfile.linkedCode === studentId);
      if (!canLog) {
        get().showToast(
          'Students can only log effort hours for their own linked student code.',
          'warning',
        );
        return false;
      }
      const task = s.tasks.find((t) => t.id === taskId);
      if (!task) return false;
      const cleanHours = Math.round(hours * 10) / 10;
      const existing = s.liveBundle.workloadRecords.find(
        (w) => w.studentCode === studentId && w.assignmentId === taskId,
      );
      const weekNum = Math.max(
        1,
        Math.min(26, getWeekIndex(task.dueDate, s.settings.semesterStartDate)),
      );
      set({ liveBusy: true });
      try {
        await upsertStudentWorkloadLog(
          s.authUser.uid,
          studentId,
          taskId,
          task.effortHours,
          cleanHours,
          existing?.weekNumber ?? weekNum,
          completionStatus,
          Boolean(existing),
          role,
        );
        await get().refreshLiveDataset(true);
        return true;
      } catch (err) {
        get().showToast(formatFriendlyDbError(err), 'warning');
        return false;
      } finally {
        set({ liveBusy: false });
      }
    },

    approveLiveFlattenProposal: async (note) => {
      const s = get();
      if (s.appMode !== 'live') return false;
      if (!s.authUser || s.userProfile?.role !== 'hod') {
        get().showToast(
          'Only an authorized HOD account can approve and persist deadline shifts.',
          'warning',
        );
        return false;
      }
      const prop = s.flattenProposal;
      if (!prop || !prop.improved) return false;

      set({ liveBusy: true });
      try {
        const audit = await approveAndSaveFlattenProposal(
          s.authUser.uid,
          prop,
          s.liveBundle.deadlines,
          note,
        );
        await get().refreshLiveDataset(true);
        set({
          flattenProposal: null,
          flattenPreviewMode: 'current',
          proposalApplied: false,
        });
        get().showToast(
          `Approved & saved ${audit.moveCount} deadline shift${audit.moveCount === 1 ? '' : 's'} to Firestore (audit ${audit.id}).`,
          'success',
        );
        return true;
      } catch (err) {
        get().showToast(formatFriendlyDbError(err), 'warning');
        return false;
      } finally {
        set({ liveBusy: false });
      }
    },

    setAnalyticsFilters: (patch) =>
      set((s) => ({ analyticsFilters: { ...s.analyticsFilters, ...patch } })),

    resetAnalyticsFilters: () =>
      set({ analyticsFilters: { ...DEFAULT_ANALYTICS_FILTERS } }),

    startGuidedDemo: () => {
      if (get().appMode === 'live') {
        get().setAppMode('simulation');
      }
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
        fresh.students,
        fresh.courses,
        fresh.tasks,
        fresh.logs,
        fresh.settings,
        0,
      );
      const freshMeta = buildSimulationMetadata(fresh.students, fresh.courses, fresh.tasks);
      simSnapshot = {
        tasks: fresh.tasks,
        logs: fresh.logs,
        settings: fresh.settings,
        tasksMovedCount: 0,
        activeFacultyId: 'FAC-2',
        activeStudentId: 'STU-01',
        facultyDraft: defaultDraft(fresh.settings.semesterStartDate, 'CS302'),
        lastAppliedUndoTasks: null,
        lastAppliedBeforeMetrics: null,
        lastAppliedBeforeMovedCount: 0,
      };
      set((prev) => ({
        appMode: 'simulation',
        departmentName: fresh.departmentName,
        termLabel: fresh.termLabel,
        faculty: fresh.faculty,
        courses: fresh.courses,
        students: fresh.students,
        tasks: fresh.tasks,
        logs: fresh.logs,
        settings: fresh.settings,
        tasksMovedCount: 0,
        datasetMeta: freshMeta,
        unscheduledAssignmentsCount: 0,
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
        analyticsFilters: { ...DEFAULT_ANALYTICS_FILTERS },
      }));
      persistCurrent();
      if (!silent) {
        get().showToast('Simulation dataset reset to seeded CSE Semester 5 baseline.', 'info');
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
