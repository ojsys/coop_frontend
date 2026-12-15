import type { ReactNode } from 'react'
import { Icon } from './Icon'

export function StatTile({
  label,
  value,
  icon,
  iconTone = 'green',
  trend,
  trendUp,
  foot,
}: {
  label: string
  value: ReactNode
  icon?: string
  iconTone?: 'green' | 'gold' | 'danger' | 'neutral'
  trend?: string
  trendUp?: boolean
  foot?: ReactNode
}) {
  const iconToneCls = {
    green: 'bg-green-50 text-green',
    gold: 'bg-gold-50 text-gold-deep',
    danger: 'bg-danger-50 text-danger',
    neutral: 'bg-sand-deep text-muted',
  }[iconTone]

  return (
    <div className="min-w-0 rounded-card border border-line bg-card p-3 shadow-soft sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-[12px] leading-snug text-muted sm:text-[13px]">{label}</span>
        {icon && (
          <span className={`hidden size-8 shrink-0 items-center justify-center rounded-md sm:flex ${iconToneCls}`}>
            <Icon name={icon} size={18} />
          </span>
        )}
      </div>
      <div className="mt-2 break-words font-display text-[20px] font-semibold leading-tight tracking-tight text-ink tnum sm:text-[26px] sm:leading-none">
        {value}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
        {trend && (
          <span
            className={`inline-flex items-center gap-0.5 font-medium ${trendUp ? 'text-green-bright' : 'text-danger'}`}
          >
            <Icon name={trendUp ? 'trending_up' : 'trending_down'} size={15} />
            {trend}
          </span>
        )}
        {foot && <span className="text-muted-2">{foot}</span>}
      </div>
    </div>
  )
}
