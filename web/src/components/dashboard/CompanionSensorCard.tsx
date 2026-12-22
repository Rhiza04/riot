import type { SafetyLevel } from '../../types'
import { SafetyBadge } from './StatusPillGrid'

export function CompanionSensorCard({
  title,
  subtitle,
  valueText,
  badgeLevel,
  okBadgeText,
  morphId,
  onClick,
}: {
  title: string
  subtitle: string
  valueText: string
  badgeLevel?: SafetyLevel | null
  okBadgeText?: string
  morphId?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-morph-id={morphId}
      style={morphId ? { viewTransitionName: morphId } : undefined}
      className="group flex w-full cursor-pointer flex-col gap-2.5 rounded-[14px] border border-line bg-page/45 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/80 hover:bg-surface/65 hover:shadow-[0_8px_24px_rgba(17,51,240,0.18)] focus-visible:outline-2 focus-visible:outline-accent"
    >
      <div className="flex w-full items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink">{title}</h3>
          <p className="truncate text-xs text-muted">{subtitle}</p>
        </div>
        {okBadgeText ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ok-bg px-2.5 py-1 text-[11px] font-semibold text-ok">
            <span aria-hidden className="size-1.5 rounded-full bg-ok" />
            {okBadgeText}
          </span>
        ) : (
          <SafetyBadge level={badgeLevel ?? null} withDot />
        )}
      </div>

      <p className="text-[22px] font-bold leading-tight text-ink">{valueText}</p>

      <div className="flex w-full items-center justify-between gap-2 rounded-lg bg-info-bg/50 px-2.5 py-1.5 text-[11px] transition-colors duration-200 group-hover:bg-info-bg/85">
        <span className="text-muted">Klik untuk memperbesar</span>
        <span className="font-semibold text-accent transition-transform duration-200 group-hover:translate-x-0.5">
          Detail →
        </span>
      </div>
    </button>
  )
}
