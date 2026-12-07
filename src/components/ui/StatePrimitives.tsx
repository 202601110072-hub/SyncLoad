import type { ReactNode } from 'react';

interface EmptyRadarStateProps {
  title: string;
  description: string;
  tone?: 'emerald' | 'cyan' | 'neutral';
  action?: ReactNode;
  compact?: boolean;
}

/**
 * Refined architectural radar empty state with inline precision SVG geometry.
 */
export function EmptyRadarState({
  title,
  description,
  tone = 'emerald',
  action,
  compact = false,
}: EmptyRadarStateProps) {
  const strokeColor =
    tone === 'emerald'
      ? '#10b981'
      : tone === 'cyan'
        ? '#22d3ee'
        : '#64748b';

  return (
    <div
      className={`flex flex-1 flex-col items-center justify-center text-center ${
        compact ? 'gap-2.5 py-8 px-4' : 'gap-3.5 py-12 px-6'
      }`}
    >
      <svg
        width={compact ? 56 : 72}
        height={compact ? 56 : 72}
        viewBox="0 0 72 72"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="36" cy="36" r="30" stroke="rgba(148,163,184,0.14)" strokeWidth="1" />
        <circle
          cx="36"
          cy="36"
          r="21"
          stroke="rgba(148,163,184,0.2)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle cx="36" cy="36" r="12" stroke={strokeColor} strokeOpacity="0.45" strokeWidth="1.25" />
        <line x1="36" y1="6" x2="36" y2="66" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
        <line x1="6" y1="36" x2="66" y2="36" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
        {tone === 'emerald' ? (
          <path
            d="M31 36.2L34.4 39.6L41.5 32.5"
            stroke="#10b981"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <circle cx="36" cy="36" r="3" fill={strokeColor} />
        )}
      </svg>
      <div className="space-y-1">
        <p className="text-sm font-semibold tracking-tight text-slate-50">{title}</p>
        <p className="mx-auto max-w-xs text-xs leading-relaxed text-slate-400">
          {description}
        </p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/**
 * Polished skyline skeleton rendered briefly while the WebGL viewport initializes.
 */
export function SkylineViewportSkeleton({ label = 'Initializing 3D radar...' }: { label?: string }) {
  const heights = [18, 34, 38, 28, 22, 74, 24, 42, 78, 18, 66, 30, 52, 20, 14, 46];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between bg-[#020617] p-6"
    >
      <div className="flex items-center justify-between">
        <div className="cwr-skeleton h-7 w-56 rounded-lg" />
        <div className="cwr-skeleton h-7 w-32 rounded-lg" />
      </div>
      <div className="mx-auto flex h-44 w-full max-w-3xl items-end gap-2.5 px-4">
        {heights.map((h, i) => (
          <div
            key={i}
            className="cwr-skeleton flex-1 rounded-t-md border border-slate-800/70"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
      <div className="flex items-center justify-center">
        <span className="font-mono text-[11px] tracking-tight text-slate-500">
          {label}
        </span>
      </div>
    </div>
  );
}
