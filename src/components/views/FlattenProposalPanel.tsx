import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  X,
} from 'lucide-react';
import {
  formatShortDate,
  type Course,
  type FlattenResult,
  type Task,
} from '../../engine';

interface FlattenProposalPanelProps {
  proposal: FlattenResult;
  previewMode: 'current' | 'before' | 'after';
  isPendingApply: boolean;
  lockedTasks: Task[];
  courses: Course[];
  weeklyCapHours: number;
  onChangePreviewMode: (mode: 'before' | 'after') => void;
  onApply: () => void;
  onDismiss: () => void;
  onSelectWeek: (weekIndex: number) => void;
}

/**
 * Explainable Flatten Peaks optimization panel featuring:
 * - Headline before → after relief summary
 * - 16-week Before vs After peak comparison & delta strip
 * - Cumulative step-by-step overload reduction curve
 * - Per-move impact metrics + plain-language rationale
 * - Preserved fixed milestones audit list
 */
export function FlattenProposalPanel({
  proposal,
  previewMode,
  isPendingApply,
  lockedTasks,
  courses,
  weeklyCapHours,
  onChangePreviewMode,
  onApply,
  onDismiss,
  onSelectWeek,
}: FlattenProposalPanelProps) {
  const [showLocked, setShowLocked] = useState(false);

  const courseById = new Map(courses.map((c) => [c.id, c]));

  const swSaved =
    proposal.beforeMetrics.studentWeeksOverCap -
    proposal.afterMetrics.studentWeeksOverCap;
  const peakSaved =
    proposal.beforeMetrics.peakWeeklyLoad - proposal.afterMetrics.peakWeeklyLoad;
  const excessSaved =
    proposal.beforeMetrics.totalExcessHours -
    proposal.afterMetrics.totalExcessHours;

  const maxWeekPeak = Math.max(
    weeklyCapHours * 1.35,
    ...proposal.beforeReport.weeks.map((w) => w.peakStudentHours),
    ...proposal.afterReport.weeks.map((w) => w.peakStudentHours),
  );

  // Step trajectory: step 0 (baseline) through step N
  const stepSeries = [
    {
      step: 0,
      label: 'Start',
      sw: proposal.beforeMetrics.studentWeeksOverCap,
      peak: proposal.beforeMetrics.peakWeeklyLoad,
    },
    ...proposal.moves.map((m) => ({
      step: m.step,
      label: `M${m.step}`,
      sw: m.metricsAfter.studentWeeksOverCap,
      peak: m.metricsAfter.peakWeeklyLoad,
    })),
  ];
  const maxStepSw = Math.max(1, ...stepSeries.map((s) => s.sw));

  return (
    <section
      aria-label="Flatten Peaks optimization proposal"
      className="cwr-card-accent cwr-enter space-y-5 rounded-2xl p-6"
    >
      {/* Top header & action controls */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-slate-50">
            Optimization Proposal · {proposal.moves.length} Move
            {proposal.moves.length === 1 ? '' : 's'}
          </h2>
          <p className="text-xs text-slate-300">
            Peak{' '}
            <span className="font-mono text-rose-300">
              {proposal.beforeMetrics.peakWeeklyLoad.toFixed(1)}h
            </span>{' '}
            →{' '}
            <span className="font-mono font-semibold text-emerald-300">
              {proposal.afterMetrics.peakWeeklyLoad.toFixed(1)}h
            </span>
            {peakSaved >= 0.05 && (
              <span className="ml-1 font-mono text-[11px] text-emerald-400">
                (−{peakSaved.toFixed(1)}h)
              </span>
            )}
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            Student-weeks over cap{' '}
            <span className="font-mono text-rose-300">
              {proposal.beforeMetrics.studentWeeksOverCap}
            </span>{' '}
            →{' '}
            <span className="font-mono font-semibold text-emerald-300">
              {proposal.afterMetrics.studentWeeksOverCap}
            </span>
            {swSaved > 0 && (
              <span className="ml-1 font-mono text-[11px] text-emerald-400">
                (−{swSaved})
              </span>
            )}
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            Excess{' '}
            <span className="font-mono font-semibold text-emerald-300">
              −{excessSaved.toFixed(1)}h
            </span>
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            {lockedTasks.length} fixed untouched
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
              onClick={() => onChangePreviewMode('before')}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                previewMode === 'before'
                  ? 'bg-rose-500/85 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Before
            </button>
            <button
              type="button"
              onClick={() => onChangePreviewMode('after')}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                previewMode === 'after'
                  ? 'bg-emerald-500 font-semibold text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              After (Replay 3D)
            </button>
          </div>

          {isPendingApply ? (
            <button
              type="button"
              onClick={onApply}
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
            onClick={onDismiss}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close proposal panel"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Before vs After 16-week dual-bar delta strip + step-by-step monotonic reduction */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-800/80 bg-[#040917] p-4 xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-200">
              Before vs. After Peak Hours by Week
            </span>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2 rounded-xs bg-rose-500/45 ring-1 ring-rose-400/50" aria-hidden="true" />
                Before
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2 rounded-xs bg-emerald-400" aria-hidden="true" />
                After
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[480px]">
              <div className="relative h-24">
                {/* Cap line inside exact bar frame */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-rose-400/60"
                  style={{ bottom: `${Math.min(96, (weeklyCapHours / maxWeekPeak) * 100)}%` }}
                />
                <div
                  className="grid h-full items-end gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${proposal.afterReport.weeks.length}, minmax(0, 1fr))`,
                  }}
                >
                  {proposal.afterReport.weeks.map((afterW, i) => {
                    const beforeW = proposal.beforeReport.weeks[i];
                    const bPct = Math.max(4, (beforeW.peakStudentHours / maxWeekPeak) * 100);
                    const aPct = Math.max(4, (afterW.peakStudentHours / maxWeekPeak) * 100);
                    const delta = afterW.peakStudentHours - beforeW.peakStudentHours;
                    return (
                      <button
                        key={afterW.weekIndex}
                        type="button"
                        onClick={() => onSelectWeek(afterW.weekIndex)}
                        className="group flex h-full items-end justify-center gap-0.5 rounded-sm transition-colors hover:bg-slate-800/40"
                        title={`Week ${afterW.weekIndex}: ${beforeW.peakStudentHours.toFixed(1)}h → ${afterW.peakStudentHours.toFixed(1)}h (${delta > 0 ? '+' : ''}${delta.toFixed(1)}h)`}
                      >
                        <span
                          className="w-[42%] rounded-t-[2px] bg-rose-500/40 ring-1 ring-inset ring-rose-400/35"
                          style={{ height: `${bPct}%` }}
                        />
                        <span
                          className={`w-[42%] rounded-t-[2px] transition-all duration-300 ${
                            afterW.peakStudentHours > weeklyCapHours + 1e-4
                              ? 'bg-rose-400'
                              : 'bg-emerald-400'
                          }`}
                          style={{ height: `${aPct}%` }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div
                className="mt-1.5 grid gap-1.5 text-center font-mono text-[9px] tabular-nums"
                style={{
                  gridTemplateColumns: `repeat(${proposal.afterReport.weeks.length}, minmax(0, 1fr))`,
                }}
              >
                {proposal.afterReport.weeks.map((afterW, i) => {
                  const delta =
                    afterW.peakStudentHours -
                    proposal.beforeReport.weeks[i].peakStudentHours;
                  const changed = Math.abs(delta) >= 0.2;
                  return (
                    <div key={afterW.weekIndex} className="leading-tight">
                      <div className="text-slate-500">W{afterW.weekIndex}</div>
                      <div
                        className={
                          !changed
                            ? 'text-slate-700'
                            : delta < 0
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                        }
                      >
                        {changed ? `${delta > 0 ? '+' : ''}${delta.toFixed(0)}` : '·'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Monotonic greedy reduction curve */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-800/80 bg-[#040917] p-4 xl:col-span-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-200">Stepwise Relief</span>
            <span className="font-mono text-[11px] tabular-nums text-emerald-400">
              {proposal.beforeMetrics.studentWeeksOverCap} → {proposal.afterMetrics.studentWeeksOverCap} std-wks
            </span>
          </div>
          <div className="mt-3 flex h-24 items-end gap-1">
            {stepSeries.map((pt, idx) => {
              const hPct = Math.max(8, (pt.sw / maxStepSw) * 100);
              const isStart = idx === 0;
              const isEnd = idx === stepSeries.length - 1;
              return (
                <div
                  key={pt.step}
                  className="flex h-full flex-1 flex-col items-center justify-end"
                  title={`${pt.label}: ${pt.sw} overloaded student-weeks · ${pt.peak.toFixed(1)}h peak`}
                >
                  <div
                    className={`w-full rounded-t-xs transition-all duration-300 ${
                      isStart
                        ? 'bg-rose-400/75'
                        : isEnd
                          ? 'bg-emerald-400'
                          : 'bg-cyan-400/55'
                    }`}
                    style={{ height: `${hPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
            Greedy lexicographic search guarantees every accepted move strictly lowers overload — never making any objective tier worse.
          </p>
        </div>
      </div>

      {/* Individual explainable moves */}
      <ol className="divide-y divide-slate-800/60">
        {proposal.moves.map((m) => (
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
                <span className="font-mono text-[10px] text-slate-500">
                  target W{m.targetWorstWeek}
                </span>
              </div>
              <p className="mt-0.5 pl-6 leading-relaxed text-slate-400">
                {m.reason}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-1 pl-6 font-mono text-[11px] tabular-nums sm:items-end sm:pl-0">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">
                  {formatShortDate(m.fromDate)} <span className="text-slate-600">(W{m.fromWeek})</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span className="font-semibold text-emerald-300">
                  {formatShortDate(m.toDate)} <span className="text-emerald-400/70">(W{m.toWeek})</span>
                </span>
                <span className="text-slate-500">
                  ({m.offsetDays > 0 ? `+${m.offsetDays}d` : `${m.offsetDays}d`})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                {m.studentsRelieved > 0 && (
                  <span className="text-emerald-400">
                    −{m.studentsRelieved} std-wk{m.studentsRelieved === 1 ? '' : 's'}
                  </span>
                )}
                {m.peakReductionHours >= 0.05 && (
                  <span className="text-cyan-300">
                    −{m.peakReductionHours.toFixed(1)}h peak
                  </span>
                )}
                {m.excessReductionHours >= 0.05 && (
                  <span className="text-slate-400">
                    −{m.excessReductionHours.toFixed(1)}h excess
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>

      {/* Collapsible preserved fixed milestones verification */}
      {lockedTasks.length > 0 && (
        <div className="border-t border-slate-800/70 pt-3">
          <button
            type="button"
            onClick={() => setShowLocked((v) => !v)}
            aria-expanded={showLocked}
            className="inline-flex items-center gap-2 text-xs font-medium text-amber-300/90 transition-colors hover:text-amber-200"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Preserved fixed milestones ({lockedTasks.length} untouched)
            {showLocked ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          {showLocked && (
            <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {lockedTasks.map((t) => (
                <li
                  key={t.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-amber-500/20 bg-[#040917] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-100">
                      {t.title}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {courseById.get(t.courseId)?.code ?? t.courseId} ·{' '}
                      {t.lockedReason ?? 'Locked deadline'}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-amber-300">
                    {formatShortDate(t.dueDate)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
