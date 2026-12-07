import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  CheckCircle2,
  Grid2x2,
  Layers,
  OctagonAlert,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { formatShortDate } from '../../engine';
import { useRadarStore } from '../../store/useRadarStore';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { ErrorBoundary } from '../ErrorBoundary';
import { EmptyRadarState } from '../ui/StatePrimitives';
import { SemesterSkyline3D } from '../scene/SemesterSkyline3D';
import { StudentConstellation3D } from '../scene/StudentConstellation3D';
import { Heatmap2DView } from './Heatmap2DView';

export function HodView() {
  const {
    departmentName,
    termLabel,
    students,
    tasks,
    report,
    metrics,
    settings,
    flattenProposal,
    flattenPreviewMode,
    flattenAnimTrigger,
    lastAppliedUndoTasks,
    hodSceneTab,
    skylineMetricMode,
    viewMode,
    selectedWeekIndex,
    setHodSceneTab,
    setSkylineMetricMode,
    setViewMode,
    setSelectedWeekIndex,
    setSelectedStudentModalId,
    setSettingsOpen,
    runFlattenPeaks,
    setFlattenPreviewMode,
    applyFlattenProposal,
    dismissFlattenProposal,
    undoLastFlatten,
    resetDemoData,
  } = useRadarStore();

  const [constellationWeek, setConstellationWeek] = useState<number | 'peak'>(11);
  const [clusterQuery, setClusterQuery] = useState('');

  const showingProposalAfter =
    Boolean(flattenProposal?.improved) && flattenPreviewMode === 'after';
  const showingProposalBefore =
    Boolean(flattenProposal?.improved) && flattenPreviewMode === 'before';

  const activeReport = showingProposalAfter
    ? flattenProposal!.afterReport
    : showingProposalBefore
      ? flattenProposal!.beforeReport
      : report;

  const activeMetrics = showingProposalAfter
    ? flattenProposal!.afterMetrics
    : showingProposalBefore
      ? flattenProposal!.beforeMetrics
      : metrics;

  const beforeWeeks = showingProposalAfter
    ? flattenProposal!.beforeReport.weeks
    : null;

  const isProposalPendingApply =
    Boolean(flattenProposal?.improved) &&
    lastAppliedUndoTasks === null &&
    flattenProposal!.afterTasks.some((t, i) => tasks[i]?.dueDate !== t.dueDate);

  const animPeak = useAnimatedNumber(activeMetrics.peakWeeklyLoad, 1600);
  const animStudentWeeks = useAnimatedNumber(activeMetrics.studentWeeksOverCap, 1600);
  const animUniqueOver = useAnimatedNumber(activeMetrics.studentsOverCapUnique, 1600);
  const animExcess = useAnimatedNumber(activeMetrics.totalExcessHours, 1600);
  const animMoved = useAnimatedNumber(activeMetrics.tasksMoved, 1200);

  const fixedExamCount = useMemo(
    () => tasks.filter((t) => !t.movable).length,
    [tasks],
  );

  const overloadedWeeks = useMemo(
    () =>
      activeReport.weeks
        .filter((w) => w.studentsOverCap > 0)
        .sort(
          (a, b) =>
            b.studentsOverCap - a.studentsOverCap ||
            b.peakStudentHours - a.peakStudentHours,
        ),
    [activeReport.weeks],
  );

  const filteredClusters = useMemo(() => {
    const q = clusterQuery.trim().toLowerCase();
    if (!q) return activeReport.clusters;
    return activeReport.clusters.filter((c) =>
      c.label.toLowerCase().includes(q),
    );
  }, [activeReport.clusters, clusterQuery]);

  const canFlatten =
    metrics.studentWeeksOverCap > 0 ||
    metrics.peakWeeklyLoad > settings.weeklyCapHours;

  const peakRatioPct = Math.min(
    100,
    Math.round((activeMetrics.peakWeeklyLoad / Math.max(1, settings.weeklyCapHours * 1.5)) * 100),
  );
  const uniqueRatioPct = Math.min(
    100,
    Math.round((activeMetrics.studentsOverCapUnique / Math.max(1, students.length)) * 100),
  );
  const capMarkerPct = Math.round((1 / 1.5) * 100);

  const sceneSubtitle =
    hodSceneTab === 'constellation'
      ? `Elective tracks at ${constellationWeek === 'peak' ? 'semester peak' : `Week ${constellationWeek}`} · Click any student node for their 16-week load curve`
      : skylineMetricMode === 'peak'
        ? 'Peak individual student load per week · Exposes hidden elective overlaps masked by cohort averages'
        : skylineMetricMode === 'average'
          ? 'Cohort batch average per week · Notice how Week 11 looks calm while 12 elective students exceed cap'
          : 'Total students crossing the weekly cap per week · Click any tower to open deadline drilldown';

  return (
    <div className="space-y-7">
      {/* Confident Editorial Header & Precision Toolbar */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-400">
            {departmentName}
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            {termLabel}
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">{students.length}</span> students
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">{tasks.length}</span> deadlines
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-slate-50 sm:text-[2.15rem] sm:leading-[1.12]">
            Department Workload Radar
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Scene Tabs */}
          <div
            className="flex items-center gap-0.5 rounded-xl border border-slate-800/80 bg-[#070e20] p-1"
            role="tablist"
            aria-label="HOD radar visualization"
          >
            <button
              type="button"
              role="tab"
              aria-selected={hodSceneTab === 'skyline'}
              onClick={() => setHodSceneTab('skyline')}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                hodSceneTab === 'skyline'
                  ? 'bg-[#13203b] text-slate-50 shadow-[inset_0_1px_0_rgba(248,250,252,0.08)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Semester Skyline
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={hodSceneTab === 'constellation'}
              onClick={() => setHodSceneTab('constellation')}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                hodSceneTab === 'constellation'
                  ? 'bg-[#13203b] text-slate-50 shadow-[inset_0_1px_0_rgba(248,250,252,0.08)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Student Constellation
            </button>
          </div>

          {/* 3D / 2D Toggle */}
          <div
            className="flex items-center gap-0.5 rounded-xl border border-slate-800/80 bg-[#070e20] p-1"
            role="group"
            aria-label="Render mode"
          >
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-200 ${
                viewMode === '3d'
                  ? 'bg-[#13203b] text-slate-50 shadow-[inset_0_1px_0_rgba(248,250,252,0.08)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              3D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-200 ${
                viewMode === '2d'
                  ? 'bg-[#13203b] text-slate-50 shadow-[inset_0_1px_0_rgba(248,250,252,0.08)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
              2D Heatmap
            </button>
          </div>

          {/* Quick Caps Modal */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="cwr-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-medium"
            aria-label="Open workload cap settings"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            Caps
          </button>

          {lastAppliedUndoTasks && (
            <button
              type="button"
              onClick={undoLastFlatten}
              className="cwr-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-medium"
            >
              <Undo2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Undo Flatten
            </button>
          )}

          {/* Signature Primary CTA: Flatten Peaks */}
          <button
            type="button"
            onClick={() => {
              setHodSceneTab('skyline');
              runFlattenPeaks(false);
            }}
            disabled={!canFlatten && !flattenProposal}
            className="cwr-btn-primary inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4.5 py-2 text-xs font-semibold tracking-[-0.01em]"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
            Flatten Peaks
          </button>
        </div>
      </div>

      {/* Dominant Focal Anchor: Signature 3D Visualization */}
      <section aria-label="Semester visualization stage" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-slate-400">
          <span>{sceneSubtitle}</span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500">
            Weekly cap {settings.weeklyCapHours}h · Daily cap {settings.dailyCapHours}h · Window ±{settings.moveWindowDays}d
          </span>
        </div>

        <ErrorBoundary
          title="3D viewport encountered an error"
          onReset={() => setViewMode('2d')}
        >
          {viewMode === '3d' ? (
            hodSceneTab === 'skyline' ? (
              <SemesterSkyline3D
                weeks={activeReport.weeks}
                beforeWeeks={beforeWeeks}
                weeklyCapHours={settings.weeklyCapHours}
                studentCount={students.length}
                metricMode={skylineMetricMode}
                selectedWeekIndex={selectedWeekIndex}
                animTrigger={flattenAnimTrigger}
                onSelectWeek={(wk) => setSelectedWeekIndex(wk)}
                onMetricModeChange={setSkylineMetricMode}
                onFallbackTo2D={() => setViewMode('2d')}
              />
            ) : (
              <StudentConstellation3D
                students={activeReport.studentList}
                clusters={activeReport.clusters}
                weeklyCapHours={settings.weeklyCapHours}
                totalWeeks={settings.totalWeeks}
                selectedWeekFilter={constellationWeek}
                onChangeWeekFilter={setConstellationWeek}
                onSelectStudent={(id) => setSelectedStudentModalId(id)}
                onFallbackTo2D={() => setViewMode('2d')}
              />
            )
          ) : (
            <Heatmap2DView
              mode={hodSceneTab}
              weeks={activeReport.weeks}
              beforeWeeks={beforeWeeks}
              clusters={activeReport.clusters}
              students={activeReport.studentList}
              weeklyCapHours={settings.weeklyCapHours}
              metricMode={skylineMetricMode}
              selectedWeekIndex={selectedWeekIndex}
              onMetricModeChange={setSkylineMetricMode}
              onSelectWeek={(wk) => setSelectedWeekIndex(wk)}
              onSelectStudent={(id) => setSelectedStudentModalId(id)}
            />
          )}
        </ErrorBoundary>
      </section>

      {/* 4 Precision Headline Metric Cards */}
      <section
        aria-label="Headline workload impact metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {/* Card 1: Peak Weekly Load */}
        <div
          className={`rounded-2xl p-5 transition-all duration-300 ${
            activeMetrics.peakWeeklyLoad > settings.weeklyCapHours
              ? 'cwr-card-danger-glow'
              : 'cwr-card-safe-glow'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium">Peak Weekly Load</span>
            <span className="font-mono text-[11px] text-slate-500">
              W{String(activeMetrics.peakWeekIndex).padStart(2, '0')}
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span
              className={`font-mono text-[1.9rem] font-semibold leading-none tracking-[-0.03em] tabular-nums ${
                activeMetrics.peakWeeklyLoad > settings.weeklyCapHours
                  ? 'text-rose-400'
                  : 'text-emerald-400'
              }`}
            >
              {animPeak.toFixed(1)}
              <span className="ml-0.5 text-base font-medium text-slate-400">h</span>
            </span>
            {showingProposalAfter && flattenProposal && (
              <span className="font-mono text-xs tabular-nums text-slate-400">
                from{' '}
                <span className="line-through text-slate-500">
                  {flattenProposal.beforeMetrics.peakWeeklyLoad.toFixed(1)}h
                </span>
              </span>
            )}
          </div>
          <div className="relative mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                activeMetrics.peakWeeklyLoad > settings.weeklyCapHours
                  ? 'bg-gradient-to-r from-rose-500 to-rose-400'
                  : 'bg-gradient-to-r from-emerald-600 to-emerald-400'
              }`}
              style={{ width: `${peakRatioPct}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-px bg-slate-200/70"
              style={{ left: `${capMarkerPct}%` }}
            />
          </div>
          <p className="mt-2.5 text-[11px] text-slate-400">
            {activeMetrics.peakWeeklyLoad > settings.weeklyCapHours
              ? `+${(activeMetrics.peakWeeklyLoad - settings.weeklyCapHours).toFixed(1)}h above ${settings.weeklyCapHours}h weekly cap`
              : `${(settings.weeklyCapHours - activeMetrics.peakWeeklyLoad).toFixed(1)}h headroom below cap`}
          </p>
        </div>

        {/* Card 2: Students Over Cap */}
        <div
          className={`rounded-2xl p-5 transition-all duration-300 ${
            activeMetrics.studentsOverCapUnique > 0
              ? 'cwr-card-danger-glow'
              : 'cwr-card-safe-glow'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium">Students Over Cap</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              of {students.length}
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span
              className={`font-mono text-[1.9rem] font-semibold leading-none tracking-[-0.03em] tabular-nums ${
                activeMetrics.studentsOverCapUnique > 0
                  ? 'text-rose-400'
                  : 'text-emerald-400'
              }`}
            >
              {Math.round(animUniqueOver)}
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              unique
            </span>
          </div>
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                activeMetrics.studentsOverCapUnique > 0
                  ? 'bg-gradient-to-r from-rose-500 to-rose-400'
                  : 'bg-emerald-500/40'
              }`}
              style={{ width: `${Math.max(activeMetrics.studentsOverCapUnique > 0 ? 6 : 0, uniqueRatioPct)}%` }}
            />
          </div>
          <p className="mt-2.5 font-mono text-[11px] tabular-nums text-slate-400">
            {Math.round(animStudentWeeks)} student-weeks
            {showingProposalAfter && flattenProposal
              ? ` (was ${flattenProposal.beforeMetrics.studentWeeksOverCap})`
              : ''}
          </p>
        </div>

        {/* Card 3: Total Excess Hours */}
        <div className="cwr-card rounded-2xl p-5 transition-all duration-300">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium">Total Excess Hours</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {activeMetrics.crunchWeeksCount} wk{activeMetrics.crunchWeeksCount === 1 ? '' : 's'}
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span
              className={`font-mono text-[1.9rem] font-semibold leading-none tracking-[-0.03em] tabular-nums ${
                activeMetrics.totalExcessHours > 0
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            >
              {animExcess.toFixed(1)}
              <span className="ml-0.5 text-base font-medium text-slate-400">h</span>
            </span>
            {showingProposalAfter && flattenProposal && (
              <span className="font-mono text-xs tabular-nums text-slate-500 line-through">
                {flattenProposal.beforeMetrics.totalExcessHours.toFixed(1)}h
              </span>
            )}
          </div>
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                activeMetrics.totalExcessHours > 0
                  ? 'bg-gradient-to-r from-amber-500 to-amber-400'
                  : 'bg-emerald-500/40'
              }`}
              style={{
                width: `${
                  activeMetrics.totalExcessHours > 0
                    ? Math.min(100, Math.max(8, (activeMetrics.totalExcessHours / 1200) * 100))
                    : 0
                }%`,
              }}
            />
          </div>
          <p className="mt-2.5 text-[11px] text-slate-400">
            {activeMetrics.hiddenOverloadedStudentsCount > 0 ? (
              <span className="text-rose-300">
                {activeMetrics.hiddenOverloadedStudentsCount} hidden elective-only students
              </span>
            ) : (
              'Zero hidden elective overloads'
            )}
          </p>
        </div>

        {/* Card 4: Tasks Shifted */}
        <div className="cwr-card rounded-2xl p-5 transition-all duration-300">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium">Tasks Shifted</span>
            <span className="font-mono text-[11px] text-slate-500">
              ±{settings.moveWindowDays}d max
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="font-mono text-[1.9rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-cyan-400">
              {Math.round(animMoved)}
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              / 12 budget
            </span>
          </div>
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-300 transition-all duration-500"
              style={{ width: `${Math.min(100, (activeMetrics.tasksMoved / 12) * 100)}%` }}
            />
          </div>
          <p className="mt-2.5 text-[11px] text-slate-400">
            {fixedExamCount} fixed university exam{fixedExamCount === 1 ? '' : 's'} locked
          </p>
        </div>
      </section>

      {/* Flatten Peaks Proposal Panel */}
      {flattenProposal && flattenProposal.improved && (
        <section
          aria-label="Flatten Peaks optimization proposal"
          className="cwr-card-accent cwr-enter rounded-2xl p-6"
        >
          <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold tracking-[-0.02em] text-slate-50">
                Optimization Proposal · {flattenProposal.moves.length} Move{flattenProposal.moves.length === 1 ? '' : 's'}
              </h2>
              <p className="text-xs text-slate-300">
                Peak{' '}
                <span className="font-mono text-rose-300">
                  {flattenProposal.beforeMetrics.peakWeeklyLoad.toFixed(1)}h
                </span>{' '}
                →{' '}
                <span className="font-mono font-semibold text-emerald-300">
                  {flattenProposal.afterMetrics.peakWeeklyLoad.toFixed(1)}h
                </span>
                <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                Student-weeks over cap{' '}
                <span className="font-mono text-rose-300">
                  {flattenProposal.beforeMetrics.studentWeeksOverCap}
                </span>{' '}
                →{' '}
                <span className="font-mono font-semibold text-emerald-300">
                  {flattenProposal.afterMetrics.studentWeeksOverCap}
                </span>
                <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                {fixedExamCount} fixed exams untouched
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="flex items-center gap-0.5 rounded-xl border border-slate-800 bg-[#040917] p-1"
                role="group"
                aria-label="Compare before and after"
              >
                <button
                  type="button"
                  onClick={() => setFlattenPreviewMode('before')}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                    flattenPreviewMode === 'before'
                      ? 'bg-rose-500/85 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  Before
                </button>
                <button
                  type="button"
                  onClick={() => setFlattenPreviewMode('after')}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                    flattenPreviewMode === 'after'
                      ? 'bg-emerald-500 font-semibold text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  After (Replay 3D)
                </button>
              </div>

              {isProposalPendingApply ? (
                <button
                  type="button"
                  onClick={applyFlattenProposal}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-all duration-200 hover:bg-emerald-400"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Apply All Moves
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2 text-xs font-medium text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Applied to schedule
                </span>
              )}

              <button
                type="button"
                onClick={dismissFlattenProposal}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                aria-label="Close proposal panel"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <ol className="mt-2 divide-y divide-slate-800/60">
            {flattenProposal.moves.map((m) => (
              <li
                key={`${m.step}-${m.taskId}`}
                className="flex flex-col gap-2 py-3.5 text-xs transition-colors duration-150 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2 text-slate-50">
                    <span className="font-mono text-[11px] tabular-nums text-cyan-400">
                      {String(m.step).padStart(2, '0')}
                    </span>
                    <span className="font-medium">{m.taskTitle}</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {m.courseCode}
                    </span>
                  </div>
                  <p className="mt-0.5 pl-6 leading-relaxed text-slate-400">
                    {m.reason}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2 pl-6 font-mono text-[11px] tabular-nums sm:pl-0">
                  <span className="text-slate-400">{formatShortDate(m.fromDate)}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span className="font-semibold text-emerald-300">
                    {formatShortDate(m.toDate)}
                  </span>
                  <span className="text-slate-500">
                    ({m.offsetDays > 0 ? `+${m.offsetDays}d` : `${m.offsetDays}d`})
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Balanced 2-Column Analytical Tables */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        {/* Left: Overloaded Weeks */}
        <section className="cwr-card flex flex-col rounded-2xl p-6">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800/75 pb-4">
            <div>
              <h2 className="text-base font-semibold tracking-[-0.02em] text-slate-50">
                Overloaded Weeks
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Select any row to inspect contributing tasks and students.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              {overloadedWeeks.length} / {activeReport.weeks.length}
            </span>
          </div>

          {overloadedWeeks.length === 0 ? (
            <EmptyRadarState
              tone="emerald"
              title={`All weeks within the ${settings.weeklyCapHours}h cap`}
              description={`Every one of the ${students.length} students across all ${activeReport.clusters.length} elective combinations is balanced below threshold.`}
            />
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/70 text-[11px] text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Week</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">Batch Avg</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">Peak</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">Over Cap</th>
                    <th className="py-2.5 pl-3 font-medium">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/55">
                  {overloadedWeeks.map((w) => {
                    const barW = Math.min(
                      100,
                      (w.peakStudentHours / Math.max(1, settings.weeklyCapHours * 1.55)) * 100,
                    );
                    return (
                      <tr
                        key={w.weekIndex}
                        onClick={() => setSelectedWeekIndex(w.weekIndex)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedWeekIndex(w.weekIndex);
                          }
                        }}
                        tabIndex={0}
                        className="group cursor-pointer transition-colors duration-150 hover:bg-slate-800/35"
                      >
                        <td className="py-3.5 pr-3">
                          <div className="font-mono font-semibold text-slate-100 group-hover:text-cyan-300">
                            W{String(w.weekIndex).padStart(2, '0')}
                            <span className="ml-2 font-sans text-[11px] font-normal text-slate-400">
                              {formatShortDate(w.startDate)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1 w-24 overflow-hidden rounded-full bg-slate-900">
                            <div
                              className="h-full rounded-full bg-rose-500/80"
                              style={{ width: `${barW}%` }}
                            />
                          </div>
                        </td>
                        <td
                          className={`px-2.5 py-3.5 text-right font-mono tabular-nums ${
                            w.isHiddenCrunch ? 'text-emerald-400' : 'text-slate-300'
                          }`}
                        >
                          {w.batchAvgHours.toFixed(1)}h
                        </td>
                        <td className="px-2.5 py-3.5 text-right font-mono font-semibold tabular-nums text-rose-400">
                          {w.peakStudentHours.toFixed(1)}h
                        </td>
                        <td className="px-2.5 py-3.5 text-right font-mono font-semibold tabular-nums text-rose-300">
                          {w.studentsOverCap}
                        </td>
                        <td className="py-3.5 pl-3 text-slate-300">
                          {w.isHiddenCrunch ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-rose-300">
                              <OctagonAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              Hidden elective spike
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-slate-300">
                              <OctagonAlert className="h-3.5 w-3.5 shrink-0 text-rose-400/80" aria-hidden="true" />
                              Cohort crunch
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-4 text-[11px] text-slate-400">
            <span>Compare Peak Student vs Batch Avg inside the skyline dock.</span>
            <button
              type="button"
              onClick={() => resetDemoData()}
              className="inline-flex items-center gap-1.5 font-medium text-slate-300 transition-colors hover:text-cyan-300"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset demo data
            </button>
          </div>
        </section>

        {/* Right: Elective Combination Risk Table */}
        <section className="cwr-card flex flex-col rounded-2xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/75 pb-4">
            <div>
              <h2 className="text-base font-semibold tracking-[-0.02em] text-slate-50">
                Elective Combinations
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Batch averages conceal overlapping elective tracks.
              </p>
            </div>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={clusterQuery}
                onChange={(e) => setClusterQuery(e.target.value)}
                placeholder="Filter tracks..."
                aria-label="Filter elective combinations"
                className="cwr-input w-44 rounded-xl py-1.5 pr-3 pl-8 text-xs placeholder:text-slate-500"
              />
            </div>
          </div>

          {filteredClusters.length === 0 ? (
            <EmptyRadarState
              compact
              tone="neutral"
              title="No matching elective tracks"
              description={`No elective pairing matched "${clusterQuery}".`}
              action={
                <button
                  type="button"
                  onClick={() => setClusterQuery('')}
                  className="cwr-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
                >
                  Clear filter
                </button>
              }
            />
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/70 text-[11px] text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Pairing</th>
                    <th className="px-2 py-2.5 text-right font-medium">Size</th>
                    <th className="px-2 py-2.5 text-right font-medium">Wk 11</th>
                    <th className="px-2 py-2.5 text-right font-medium">Peak</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Over Cap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/55">
                  {filteredClusters.map((cl) => {
                    const firstStudent = activeReport.students[cl.studentIds[0]];
                    const wk11Hrs = firstStudent?.weeks[10]?.hours ?? 0;
                    return (
                      <tr
                        key={cl.comboKey}
                        onClick={() => {
                          if (cl.studentIds[0]) {
                            setSelectedStudentModalId(cl.studentIds[0]);
                          }
                        }}
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && cl.studentIds[0]) {
                            e.preventDefault();
                            setSelectedStudentModalId(cl.studentIds[0]);
                          }
                        }}
                        tabIndex={0}
                        className="group cursor-pointer transition-colors duration-150 hover:bg-slate-800/35"
                      >
                        <td className="py-2.5 pr-3 text-slate-200">
                          <div className="flex items-center gap-2">
                            {cl.isHiddenRiskGroup && (
                              <OctagonAlert
                                className="h-3.5 w-3.5 shrink-0 text-rose-400"
                                aria-label="Hidden overloaded group"
                              />
                            )}
                            <span className="font-medium group-hover:text-cyan-300">
                              {cl.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-400">
                          {cl.studentCount}
                        </td>
                        <td
                          className={`px-2 py-2.5 text-right font-mono tabular-nums ${
                            wk11Hrs > settings.weeklyCapHours
                              ? 'font-semibold text-rose-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {wk11Hrs.toFixed(1)}h
                        </td>
                        <td
                          className={`px-2 py-2.5 text-right font-mono tabular-nums ${
                            cl.maxWeeklyHours > settings.weeklyCapHours
                              ? 'text-rose-300'
                              : 'text-emerald-400'
                          }`}
                        >
                          {cl.maxWeeklyHours.toFixed(1)}h
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-mono tabular-nums ${
                            cl.overloadedStudentCount > 0
                              ? 'font-semibold text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {cl.overloadedStudentCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
