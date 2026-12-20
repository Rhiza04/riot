import { ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SafetyLevel } from '../../types'
import { StatusPillGrid } from './StatusPillGrid'

interface ShellProps {
  title: string
  subtitle: string
  footerHint: string
  onClick: () => void
  children: ReactNode
  bottomContent: ReactNode
}

function SensorCardShell({ title, subtitle, footerHint, onClick, children, bottomContent }: ShellProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex h-full w-full cursor-pointer flex-col justify-between gap-4 rounded-[14px] border border-line bg-page/45 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/80 hover:bg-surface/65 hover:shadow-[0_10px_30px_rgba(17,51,240,0.2)] focus-visible:outline-2 focus-visible:outline-accent"
    >
      <div className="flex w-full items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-ink">{title}</h3>
          <p className="text-xs text-muted">{subtitle}</p>
        </div>
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-lg border border-line bg-page/60 text-muted transition-colors duration-200 group-hover:border-accent/70 group-hover:bg-accent-soft/70 group-hover:text-ink"
        >
          <ArrowUpRight size={15} />
        </span>
      </div>

      <div className="w-full">{children}</div>

      <div className="w-full space-y-2.5">
        {bottomContent}
        <div className="flex w-full items-center justify-between gap-2 rounded-lg bg-info-bg/55 px-2.5 py-2 text-[11px] transition-colors duration-200 group-hover:bg-info-bg/90">
          <span className="text-muted">{footerHint}</span>
          <span className="shrink-0 font-semibold text-accent transition-transform duration-200 group-hover:translate-x-0.5">
            Buka Detail →
          </span>
        </div>
      </div>
    </button>
  )
}

export function Dht22OverviewCard({
  temperature,
  humidity,
  statusOk,
  onClick,
}: {
  temperature?: number
  humidity?: number
  statusOk: boolean
  onClick: () => void
}) {
  return (
    <SensorCardShell
      title="DHT22"
      subtitle="Suhu & Humidity"
      footerHint="History & analisis"
      onClick={onClick}
      bottomContent={
        <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-page/60 px-2.5 py-2 text-[11px]">
          <span className="text-muted">Status</span>
          <span className={`font-semibold ${statusOk ? 'text-ok' : 'text-muted'}`}>
            {statusOk ? '● Aktif  •  °C & %' : '● Menunggu data'}
          </span>
        </div>
      }
    >
      <div className="grid grid-cols-[1fr_1px_1fr] items-center gap-3">
        <div>
          <p className="text-xs text-muted">Suhu</p>
          <p className="mt-1 text-[26px] font-bold leading-tight text-ink 2xl:text-[30px]">
            {typeof temperature === 'number' ? `${temperature.toFixed(1)}°C` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted">Derajat Celcius (°C)</p>
        </div>
        <div aria-hidden className="h-14 w-px bg-line" />
        <div>
          <p className="text-xs text-muted">Humidity</p>
          <p className="mt-1 text-[26px] font-bold leading-tight text-ink 2xl:text-[30px]">
            {typeof humidity === 'number' ? `${Math.round(humidity)}%` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted">Kelembapan (%)</p>
        </div>
      </div>
    </SensorCardShell>
  )
}

export function Mq2OverviewCard({
  ppm,
  adc,
  safetyLevel,
  onClick,
}: {
  ppm?: number
  adc?: number
  safetyLevel: SafetyLevel | null
  onClick: () => void
}) {
  return (
    <SensorCardShell
      title="MQ-2"
      subtitle="Gas & Asap"
      footerHint="History & analisis"
      onClick={onClick}
      bottomContent={<StatusPillGrid activeLevel={safetyLevel} compact />}
    >
      <div className="grid grid-cols-[1fr_1px_1fr] items-center gap-3">
        <div>
          <p className="text-xs text-muted">PPM</p>
          <p className="mt-1 text-[26px] font-bold leading-tight text-ink 2xl:text-[30px]">
            {typeof ppm === 'number' ? Math.round(ppm) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted">300 – 10.000 ppm</p>
        </div>
        <div aria-hidden className="h-14 w-px bg-line" />
        <div>
          <p className="text-xs text-muted">ADC (12-bit)</p>
          <p className="mt-1 text-[26px] font-bold leading-tight text-ink 2xl:text-[30px]">
            {typeof adc === 'number' ? Math.round(adc) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-muted">0 – 4095</p>
        </div>
      </div>
    </SensorCardShell>
  )
}

export function Ky026OverviewCard({
  adc,
  safetyLevel,
  onClick,
}: {
  adc?: number
  safetyLevel: SafetyLevel | null
  onClick: () => void
}) {
  return (
    <SensorCardShell
      title="KY-026"
      subtitle="Detektor Api"
      footerHint="History & analisis"
      onClick={onClick}
      bottomContent={<StatusPillGrid activeLevel={safetyLevel} compact />}
    >
      <div>
        <p className="text-xs text-muted">ADC (12-bit)</p>
        <p className="mt-1 text-[26px] font-bold leading-tight text-ink 2xl:text-[30px]">
          {typeof adc === 'number' ? Math.round(adc) : '—'}
        </p>
        <p className="mt-1 text-[11px] text-muted">Rentang 0 – 4095</p>
      </div>
    </SensorCardShell>
  )
}
