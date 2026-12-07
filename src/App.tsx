import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Menu,
  Play,
  X,
} from 'lucide-react';
import type { Role } from './engine';
import { auth, formatFriendlyDbError, isFirebaseConfigured, testConnection } from './lib/firebase';
import { ensureUserProfile } from './lib/liveDb';
import { getActiveScheduleView, useRadarStore } from './store/useRadarStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ModeAndAuthBar } from './components/ModeAndAuthBar';
import { HodView } from './components/views/HodView';
import { FacultyView } from './components/views/FacultyView';
import { StudentView } from './components/views/StudentView';
import { DataCsvView } from './components/views/DataCsvView';
import { WeekDrilldownDrawer } from './components/views/WeekDrilldownDrawer';
import { StudentCurveModal } from './components/views/StudentCurveModal';
import { SettingsModal } from './components/views/SettingsModal';
import { GuidedDemoOverlay } from './components/GuidedDemoOverlay';

const NAV_ITEMS: { id: Role; label: string }[] = [
  { id: 'hod', label: 'HOD Radar' },
  { id: 'faculty', label: 'Faculty' },
  { id: 'student', label: 'Student' },
  { id: 'data', label: 'Data & CSV' },
];

export default function App() {
  const {
    appMode,
    activeRole,
    report,
    tasks,
    flattenProposal,
    flattenPreviewMode,
    proposalApplied,
    courses,
    students,
    settings,
    selectedWeekIndex,
    selectedStudentModalId,
    demoActive,
    toast,
    setActiveRole,
    setSelectedWeekIndex,
    setSelectedStudentModalId,
    setActiveStudentId,
    loadTaskIntoDraft,
    startGuidedDemo,
    stopGuidedDemo,
    resetDemoData,
    setAuthState,
    setLiveConnectivity,
    showToast,
    clearToast,
  } = useRadarStore();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLiveConnectivity('offline');
      setAuthState(null, null, true);
      return;
    }
    let active = true;
    void testConnection().then((status) => {
      if (active) setLiveConnectivity(status);
    });
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setAuthState(null, null, true);
        return;
      }
      const summary = {
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: fbUser.displayName,
        emailVerified: fbUser.emailVerified,
      };
      void ensureUserProfile(fbUser)
        .then((profile) => {
          if (active) setAuthState(summary, profile, true);
        })
        .catch((err) => {
          if (!active) return;
          setAuthState(summary, null, true);
          showToast(formatFriendlyDbError(err), 'warning');
        });
    });
    return () => {
      active = false;
      unsub();
    };
  }, [setAuthState, setLiveConnectivity, showToast]);

  const activeView = getActiveScheduleView({
    activeRole,
    report,
    tasks,
    flattenProposal,
    flattenPreviewMode,
    proposalApplied,
  });

  const selectedStudentSummary = selectedStudentModalId
    ? activeView.report.students[selectedStudentModalId] ?? null
    : null;
  const selectedRawStudent = selectedStudentModalId
    ? students.find((s) => s.id === selectedStudentModalId) ?? null
    : null;

  return (
    <div className="flex min-h-screen flex-col text-slate-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-cyan-400 focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-slate-950"
      >
        Skip to main content
      </a>

      {/* Refined Sticky 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/70 bg-[#020617]/95">
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveRole('hod')}
            className="group inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg py-1 text-left transition-opacity duration-200 hover:opacity-90"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0 text-cyan-400"
            >
              <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.5" />
              <path
                d="M12 2.5A9.5 9.5 0 0 1 21.5 12"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <circle cx="12" cy="12" r="5" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.35" />
              <line x1="12" y1="12" x2="17.8" y2="6.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="12" cy="12" r="1.75" fill="currentColor" />
            </svg>
            <span className="text-[15px] font-semibold tracking-[-0.025em] text-slate-50">
              Crunch Week Radar
            </span>
          </button>

          {/* Zone 2: Clean Native Role Switcher */}
          <nav
            aria-label="Primary role navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeRole === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveRole(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors duration-200 ${
                    active
                      ? 'text-slate-50'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 -bottom-[13px] h-[2px] rounded-full bg-gradient-to-r from-cyan-400 to-cyan-500 shadow-[0_0_10px_rgba(34,211,238,0.65)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => (demoActive ? stopGuidedDemo() : startGuidedDemo())}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-300 ${
                demoActive
                  ? 'border border-cyan-400/50 bg-cyan-400/12 text-cyan-200 hover:bg-cyan-400/20'
                  : 'cwr-btn-secondary hover:border-cyan-400/45 hover:text-cyan-200'
              }`}
            >
              <Play className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              {demoActive ? 'Stop Demo' : 'Guided Demo'}
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800/80 text-slate-300 transition-colors hover:bg-slate-800/70 hover:text-white md:hidden"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile role drawer */}
        {mobileNavOpen && (
          <nav
            aria-label="Mobile role navigation"
            className="border-t border-slate-800/70 bg-[#040917] px-4 py-3 md:hidden"
          >
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const active = activeRole === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveRole(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`min-h-[44px] rounded-xl px-3 py-2.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-gradient-to-b from-cyan-400 to-cyan-500 font-semibold text-slate-950'
                        : 'border border-slate-800/80 bg-[#0b1326] text-slate-300 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        className={`mx-auto w-full max-w-[1380px] flex-1 px-4 pt-6 sm:px-6 lg:px-8 ${
          demoActive ? 'pb-44' : 'pb-16'
        }`}
      >
        <ModeAndAuthBar />
        <ErrorBoundary title="Workspace error" onReset={() => resetDemoData()}>
          <div key={`${appMode}-${activeRole}`} className="cwr-enter">
            {activeRole === 'hod' && <HodView />}
            {activeRole === 'faculty' && <FacultyView />}
            {activeRole === 'student' && <StudentView />}
            {activeRole === 'data' && <DataCsvView />}
          </div>
        </ErrorBoundary>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-800/60 py-6 text-xs text-slate-500">
        <div className="mx-auto flex max-w-[1380px] flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p className="leading-relaxed">
            {appMode === 'live'
              ? 'Crunch Week Radar · Live Data Mode (Firebase Firestore + Google Sign-In RBAC) · Use synthetic codes when testing · Advisory scheduling tool'
              : 'Crunch Week Radar · Simulation Mode (deterministic synthetic dataset, local browser storage) · Portable PostgreSQL migrations included in /database/migrations'}
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveRole('data')}
              className="transition-colors hover:text-slate-200"
            >
              Import &amp; Settings
            </button>
            <button
              type="button"
              onClick={() => resetDemoData()}
              className="transition-colors hover:text-slate-200"
            >
              Reset Simulation
            </button>
          </div>
        </div>
      </footer>

      {/* Interactive Drawers & Modals */}
      <WeekDrilldownDrawer
        weekIndex={selectedWeekIndex}
        report={activeView.report}
        tasks={activeView.tasks}
        courses={courses}
        weeklyCapHours={settings.weeklyCapHours}
        previewBanner={activeView.previewBanner}
        onClose={() => setSelectedWeekIndex(null)}
        onEditTask={(task) => loadTaskIntoDraft(task)}
        onSelectStudent={(sid) => setSelectedStudentModalId(sid)}
      />

      <StudentCurveModal
        studentSummary={selectedStudentSummary}
        rawStudent={selectedRawStudent}
        courses={courses}
        weeklyCapHours={settings.weeklyCapHours}
        dailyCapHours={settings.dailyCapHours}
        previewBanner={activeView.previewBanner}
        onClose={() => setSelectedStudentModalId(null)}
        onOpenStudentView={(sid) => {
          setActiveStudentId(sid);
          setActiveRole('student');
        }}
      />

      <SettingsModal />

      {/* 90-second Guided Demo overlay */}
      <GuidedDemoOverlay />

      {/* Refined Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`cwr-enter fixed right-5 z-50 flex max-w-sm items-start gap-3 rounded-2xl border px-4 py-3.5 text-xs shadow-2xl shadow-black/80 ${
            demoActive ? 'bottom-40' : 'bottom-5'
          } ${
            toast.tone === 'success'
              ? 'border-emerald-500/40 bg-[#051a15] text-emerald-100'
              : toast.tone === 'warning'
                ? 'border-amber-500/40 bg-[#1a1305] text-amber-100'
                : 'border-slate-700/80 bg-[#0b1326] text-slate-100'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          ) : toast.tone === 'warning' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
          )}
          <span className="flex-1 leading-relaxed">{toast.text}</span>
          <button
            type="button"
            onClick={clearToast}
            className="rounded-md p-0.5 text-slate-400 transition-colors hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
