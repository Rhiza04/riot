import type { SafetyLevel } from '../../types'

const SAFETY_STYLES: Record<
  SafetyLevel,
  { bg: string; text: string; activeBorder: string; dot: string }
> = {
  AMAN: {
    bg: 'bg-ok-bg',
    text: 'text-ok',
    activeBorder: 'border-ok/85 ring-1 ring-ok/35',
    dot: 'bg-ok',
  },
  WASPADA: {
    bg: 'bg-warn-bg',
    text: 'text-warn',
    activeBorder: 'border-warn/85 ring-1 ring-warn/35',
    dot: 'bg-warn',
  },
  BAHAYA: {
    bg: 'bg-bad-bg',
    text: 'text-bad',
    activeBorder: 'border-bad/85 ring-1 ring-bad/35',
    dot: 'bg-bad',
  },
}

const MONOTONE_PILL_STYLE = 'border-line bg-page/50 text-muted/75 opacity-60'
const MONOTONE_DOT_STYLE = 'bg-muted/50'

const LEVELS: SafetyLevel[] = ['AMAN', 'WASPADA', 'BAHAYA']

export function SafetyBadge({
  level,
  withDot = false,
  fallback = 'NULL',
}: {
  level: SafetyLevel | null
  withDot?: boolean
  fallback?: string
}) {
  if (!level) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-page/60 px-2.5 py-1 text-[11px] font-semibold text-muted">
        {withDot && <span aria-hidden className={`size-1.5 rounded-full ${MONOTONE_DOT_STYLE}`} />}
        {fallback}
      </span>
    )
  }

  const style = SAFETY_STYLES[level]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${style.bg} ${style.text}`}
    >
      {withDot && <span aria-hidden className={`size-1.5 rounded-full ${style.dot}`} />}
      {level}
    </span>
  )
}

export function StatusPillGrid({
  activeLevel,
  compact = false,
  showLabel = true,
}: {
  activeLevel: SafetyLevel | null
  compact?: boolean
  showLabel?: boolean
}) {
  return (
    <div className="space-y-1.5">
      {showLabel && (
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="text-muted">Status</span>
          {activeLevel === null && <span className="text-muted">NULL</span>}
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        {LEVELS.map((level) => {
          const style = SAFETY_STYLES[level]
          const isActive = activeLevel === level
          return (
            <div
              key={level}
              className={`flex items-center justify-center rounded-lg border font-semibold whitespace-nowrap transition-all ${compact ? 'gap-1 px-1.5 py-1.5 text-[10px] 2xl:text-[11px]' : 'gap-1.5 px-2.5 py-2 text-[11px]'
                } ${isActive ? `${style.bg} ${style.text} ${style.activeBorder}` : MONOTONE_PILL_STYLE}`}
            >
              <span
                aria-hidden
                className={`size-1.5 shrink-0 rounded-full ${isActive ? style.dot : MONOTONE_DOT_STYLE}`}
              />
              <span>{level}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
