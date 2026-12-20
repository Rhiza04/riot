import { useState } from 'react'
import { X } from 'lucide-react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { DapurReading, Reading, SafetyLevel, SelectedSensorId } from '../../types'
import { condensationRisk, dewPoint, heatIndex, humidityLabel } from '../../lib/climate'
import {
  dhtInsightText,
  dhtStats,
  extractDapurDhtReadings,
  extractKy026Points,
  extractMq2Points,
  filterBySpan,
  getKy026SafetyLevel,
  getMq2SafetyLevel,
  KY026_THRESHOLDS,
  ky026InsightText,
  ky026Stats,
  MQ2_THRESHOLDS,
  mq2InsightText,
  mq2Stats,
  tempDeltaLabel,
} from '../../lib/dapur'
import { formatClock, formatDay, formatTableTimestamp } from '../../lib/format'
import { SafetyBadge, StatusPillGrid } from './StatusPillGrid'

type Range = '1h' | '24h' | '7d'
const HOUR = 60 * 60 * 1000
const SPAN: Record<Range, number> = { '1h': HOUR, '24h': 24 * HOUR, '7d': 7 * 24 * HOUR }
const RANGES: { id: Range; label: string }[] = [
  { id: '1h', label: '1 h' },
  { id: '24h', label: '24 h' },
  { id: '7d', label: '7 d' },
]

const AXIS_STYLE = { fontSize: 11, fill: '#9aa6d6' }

interface Props {
  selected: SelectedSensorId
  onSelect: (sensor: SelectedSensorId) => void
  onClose: () => void
  mejaReadings: Reading[]
  dapurReadings: DapurReading[]
  dapurLive: {
    temp?: number
    rh?: number
    mq2Ppm?: number
    mq2Adc?: number
    ky026Adc?: number
  }
  mejaLive: {
    temp?: number
    rh?: number
  }
}

function RangeButtons({ range, onChange }: { range: Range; onChange: (r: Range) => void }) {
  return (
    <div role="group" aria-label="Rentang waktu" className="flex gap-1.5">
      {RANGES.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={range === item.id}
          onClick={() => onChange(item.id)}
          className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs transition-colors ${
            range === item.id
              ? 'bg-accent-soft font-semibold text-ink'
              : 'bg-page/60 text-muted hover:bg-surface hover:text-ink'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

function StatSummaryRow({ stats }: { stats: { label: string; value: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {stats.map((st) => (
        <div
          key={st.label}
          className="flex items-center justify-between gap-2 rounded-lg bg-page/65 px-3 py-2 text-xs"
        >
          <span className="truncate text-[11px] text-muted">{st.label}</span>
          <span className="shrink-0 font-semibold text-ink">{st.value}</span>
        </div>
      ))}
    </div>
  )
}

function ThresholdLegend({
  items,
}: {
  items: { level: SafetyLevel; range: string; classes: string; labelClass: string }[]
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.level} className={`rounded-lg border px-2.5 py-2 ${item.classes}`}>
          <p className={`text-[11px] font-bold ${item.labelClass}`}>{item.level}</p>
          <p className="mt-0.5 text-[11px] text-ink">{item.range}</p>
        </div>
      ))}
    </div>
  )
}

export function ExpandedSensorDetail({
  selected,
  onSelect,
  onClose,
  mejaReadings,
  dapurReadings,
  dapurLive,
  mejaLive,
}: Props) {
  const [range, setRange] = useState<Range>('24h')

  const isDapur = selected !== 'meja-dht22'
  const zoneName = isDapur ? 'Dapur' : 'Meja'
  const sensorTitle =
    selected === 'dapur-mq2' ? 'MQ-2' : selected === 'dapur-ky026' ? 'KY-026' : 'DHT22'

  const dapurDhtAll = extractDapurDhtReadings(dapurReadings)
  const mq2All = extractMq2Points(dapurReadings)
  const ky026All = extractKy026Points(dapurReadings)

  const tickFormatter = (timestamp: number) =>
    range === '7d' ? formatDay(timestamp) : formatClock(timestamp)

  const mq2CurrentLevel = getMq2SafetyLevel(dapurLive.mq2Ppm)
  const ky026CurrentLevel = getKy026SafetyLevel(dapurLive.ky026Adc)

  // Render DHT22 expanded content (identical structure for both Dapur and Meja)
  const renderDht22Detail = (zone: 'Dapur' | 'Meja') => {
    const allReadings = zone === 'Dapur' ? dapurDhtAll : mejaReadings
    const shown = filterBySpan(allReadings, SPAN[range])
    const stats = dhtStats(shown)
    const liveTemp = zone === 'Dapur' ? dapurLive.temp : mejaLive.temp
    const liveRh = zone === 'Dapur' ? dapurLive.rh : mejaLive.rh
    const latestPoint = allReadings[allReadings.length - 1]
    const hasLive = typeof liveTemp === 'number' && typeof liveRh === 'number'
    const recentRows = [...allReadings].slice(-5).reverse()

    return (
      <div className="space-y-3.5 rounded-[14px] border-[1.5px] border-accent-soft bg-page/45 p-4">
        {/* Row A: Hero Live Readings */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-3">
            <p className="text-xs text-muted">Suhu Saat Ini</p>
            <p className="mt-1 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
              {typeof liveTemp === 'number' ? `${liveTemp.toFixed(1)}°C` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-muted">{tempDeltaLabel(allReadings, latestPoint)}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-3">
            <p className="text-xs text-muted">Humidity Saat Ini</p>
            <p className="mt-1 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
              {typeof liveRh === 'number' ? `${Math.round(liveRh)}%` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-ok">
              {typeof liveRh === 'number' ? humidityLabel(liveRh) : 'Menunggu data DHT22'}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-3">
            <p className="text-xs text-muted">Feels Like</p>
            <p className="mt-1 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
              {hasLive ? `${heatIndex(liveTemp, liveRh).toFixed(1)}°C` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-muted">Estimasi Indeks Panas</p>
          </div>
          <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-3">
            <p className="text-xs text-muted">Dew Point</p>
            <p className="mt-1 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
              {hasLive ? `${dewPoint(liveTemp, liveRh).toFixed(1)}°C` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {typeof liveRh === 'number' ? condensationRisk(liveRh) : 'Menunggu data'}
            </p>
          </div>
        </div>

        {/* Row B: Dual History Chart */}
        <div className="space-y-3 rounded-xl border border-line bg-page/55 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-base font-bold text-ink">
                Riwayat Suhu & Humidity {zone} ({range === '1h' ? '1 Jam' : range === '7d' ? '7 Hari' : '24 Jam'})
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-info-bg px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                <span aria-hidden className="size-1.5 rounded-full bg-accent" />
                Suhu (°C)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-bg px-2.5 py-0.5 text-[11px] font-semibold text-ok">
                <span aria-hidden className="size-1.5 rounded-full bg-ok" />
                Humidity (%)
              </span>
            </div>
            <RangeButtons range={range} onChange={setRange} />
          </div>

          <div className="h-[210px] w-full">
            {shown.length === 0 ? (
              <div className="grid h-full place-items-center rounded-lg border border-dashed border-line text-sm text-muted">
                Belum ada riwayat DHT22 {zone.toLowerCase()} pada rentang waktu ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={shown} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid vertical={false} stroke="#0a2472" />
                  <XAxis
                    dataKey="ts"
                    type="number"
                    scale="time"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={tickFormatter}
                    tick={AXIS_STYLE}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={48}
                  />
                  <YAxis
                    yAxisId="temp"
                    domain={['auto', 'auto']}
                    tickFormatter={(v: number) => `${v.toFixed(0)}°`}
                    tick={AXIS_STYLE}
                    tickLine={false}
                    axisLine={false}
                    width={42}
                  />
                  <YAxis
                    yAxisId="rh"
                    orientation="right"
                    domain={[0, 100]}
                    tickFormatter={(v: number) => `${v}%`}
                    tick={AXIS_STYLE}
                    tickLine={false}
                    axisLine={false}
                    width={40}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#00072d',
                      border: '1px solid #0a2472',
                      borderRadius: 8,
                      color: '#e0e6f8',
                      fontSize: 12,
                    }}
                    labelStyle={{ color: '#9aa6d6' }}
                    labelFormatter={(label) =>
                      typeof label === 'number' ? `${formatDay(label)}, ${formatClock(label)}` : String(label ?? '')
                    }
                    formatter={(value, name) => {
                      const num = typeof value === 'number' ? value.toFixed(1) : String(value ?? '')
                      return name === 'temp' ? [`${num}°C`, 'Suhu'] : [`${num}%`, 'Humidity']
                    }}
                  />
                  <Area
                    yAxisId="temp"
                    type="monotone"
                    dataKey="temp"
                    stroke="#8fa4ff"
                    strokeWidth={2.5}
                    fill="#1133f0"
                    fillOpacity={0.22}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="rh"
                    type="monotone"
                    dataKey="rh"
                    stroke="#86e0a5"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          <StatSummaryRow
            stats={[
              { label: 'Suhu Min', value: stats.tempMin !== null ? `${stats.tempMin.toFixed(1)}°C` : '—' },
              { label: 'Suhu Rata-rata', value: stats.tempAvg !== null ? `${stats.tempAvg.toFixed(1)}°C` : '—' },
              { label: 'Suhu Maks', value: stats.tempMax !== null ? `${stats.tempMax.toFixed(1)}°C` : '—' },
              { label: 'Humidity Rata-rata', value: stats.rhAvg !== null ? `${stats.rhAvg.toFixed(1)}%` : '—' },
            ]}
          />
        </div>

        {/* Row C: Analisis & History Split */}
        <div className="grid gap-3.5 lg:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-page/55 p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-ink">Analisis & Insight DHT22</h3>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-bg px-2.5 py-1 text-[11px] font-semibold text-ok">
                  <span aria-hidden className="size-1.5 rounded-full bg-ok" />
                  {hasLive ? 'Status: OK' : 'Menunggu Data'}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Tingkat Kenyamanan</span>
                  <span className="font-bold text-accent">{stats.comfortPct}%</span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-page/80"
                  role="progressbar"
                  aria-valuenow={stats.comfortPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-300"
                    style={{ width: `${stats.comfortPct}%` }}
                  />
                </div>
              </div>

              <p className="text-xs leading-relaxed text-ink">{dhtInsightText(zone, shown)}</p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {['Controller: ESP32', 'Pin: GPIO 27', 'Interval: 5 menit'].map((chip) => (
                <span key={chip} className="rounded-full bg-page/60 px-2.5 py-1 text-[11px] text-muted">
                  {chip}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-page/55 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-ink">Riwayat Data Terbaru</h3>
              <span className="rounded-full bg-info-bg px-2.5 py-1 text-[11px] font-semibold text-accent">
                {zone === 'Dapur' ? '/DapurHistory' : '/SensorHistory'}
              </span>
            </div>

            {recentRows.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted">Belum ada catatan riwayat di Firebase.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-[11px] font-semibold text-muted">
                      <th className="py-1.5 pr-2">Timestamp</th>
                      <th className="py-1.5 px-2">Suhu</th>
                      <th className="py-1.5 px-2">Humidity</th>
                      <th className="py-1.5 pl-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/50">
                    {recentRows.map((row) => (
                      <tr key={row.ts}>
                        <td className="py-2 pr-2 text-muted">
                          {formatTableTimestamp(row.ts, row.readableTs)}
                        </td>
                        <td className="py-2 px-2 font-semibold text-ink">{row.temp.toFixed(1)}°C</td>
                        <td className="py-2 px-2 font-semibold text-ink">{row.rh.toFixed(1)}%</td>
                        <td className="py-2 pl-2 text-right">
                          <span className="inline-block rounded-full bg-ok-bg px-2 py-0.5 text-[11px] font-semibold text-ok">
                            OK
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Render MQ-2 expanded content
  const renderMq2Detail = () => {
    const shown = filterBySpan(mq2All, SPAN[range])
    const stats = mq2Stats(shown)
    const recentRows = [...mq2All].slice(-5).reverse()

    return (
      <div className="space-y-3.5 rounded-[14px] border-[1.5px] border-accent-soft bg-page/45 p-4">
        {/* Row A: Hero Metrics + Status 3-Color Grid */}
        <div className="grid gap-3 lg:grid-cols-12">
          <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-3 lg:col-span-3">
            <p className="text-xs text-muted">Konsentrasi Gas (PPM)</p>
            <p className="mt-1 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
              {typeof dapurLive.mq2Ppm === 'number' ? `${Math.round(dapurLive.mq2Ppm)} ppm` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-muted">Rentang 300 – 10.000 ppm</p>
          </div>
          <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-3 lg:col-span-3">
            <p className="text-xs text-muted">Nilai ADC (12-bit)</p>
            <p className="mt-1 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
              {typeof dapurLive.mq2Adc === 'number' ? Math.round(dapurLive.mq2Adc) : '—'}
            </p>
            <p className="mt-1 text-[11px] text-muted">Rentang 0 – 4095 • ADC1</p>
          </div>
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-line bg-surface/70 px-3.5 py-3 lg:col-span-6">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-muted">Keterangan Status</span>
              <span
                className={`font-semibold ${
                  mq2CurrentLevel === 'BAHAYA'
                    ? 'text-bad'
                    : mq2CurrentLevel === 'WASPADA'
                      ? 'text-warn'
                      : mq2CurrentLevel === 'AMAN'
                        ? 'text-ok'
                        : 'text-muted'
                }`}
              >
                {mq2CurrentLevel ? `Kondisi: ${mq2CurrentLevel}` : 'Menunggu Data'}
              </span>
            </div>
            <StatusPillGrid activeLevel={mq2CurrentLevel} showLabel={false} />
          </div>
        </div>

        {/* Row B: History Chart with Waspada & Bahaya Reference Lines */}
        <div className="space-y-3 rounded-xl border border-line bg-page/55 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-ink">
                Riwayat Gas & Asap MQ-2 ({range === '1h' ? '1 Jam' : range === '7d' ? '7 Hari' : '24 Jam'})
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warn-bg px-2.5 py-0.5 text-[11px] font-semibold text-warn">
                <span aria-hidden className="size-1.5 rounded-full bg-warn" />
                Waspada (1000)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-bad-bg px-2.5 py-0.5 text-[11px] font-semibold text-bad">
                <span aria-hidden className="size-1.5 rounded-full bg-bad" />
                Bahaya (3000)
              </span>
            </div>
            <RangeButtons range={range} onChange={setRange} />
          </div>

          <div className="h-[210px] w-full">
            {shown.length === 0 ? (
              <div className="grid h-full place-items-center rounded-lg border border-dashed border-line text-sm text-muted">
                Belum ada riwayat MQ-2 pada rentang waktu ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={shown} margin={{ top: 8, right: 12, bottom: 0, left: -4 }}>
                  <CartesianGrid vertical={false} stroke="#0a2472" />
                  <XAxis
                    dataKey="ts"
                    type="number"
                    scale="time"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={tickFormatter}
                    tick={AXIS_STYLE}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={48}
                  />
                  <YAxis
                    domain={[0, (max: number) => Math.max(3500, Math.ceil(max * 1.15))]}
                    tick={AXIS_STYLE}
                    tickLine={false}
                    axisLine={false}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#00072d',
                      border: '1px solid #0a2472',
                      borderRadius: 8,
                      color: '#e0e6f8',
                      fontSize: 12,
                    }}
                    labelStyle={{ color: '#9aa6d6' }}
                    labelFormatter={(label) =>
                      typeof label === 'number' ? `${formatDay(label)}, ${formatClock(label)}` : String(label ?? '')
                    }
                    formatter={(value, name) => {
                      const num = typeof value === 'number' ? Math.round(value) : String(value ?? '')
                      return name === 'ppm' ? [`${num} ppm`, 'PPM'] : [num, 'ADC']
                    }}
                  />
                  <ReferenceLine
                    y={MQ2_THRESHOLDS.waspadaMin}
                    stroke="#f5d06b"
                    strokeDasharray="6 4"
                    strokeOpacity={0.75}
                  />
                  <ReferenceLine
                    y={MQ2_THRESHOLDS.bahayaMin}
                    stroke="#ff7b9c"
                    strokeDasharray="6 4"
                    strokeOpacity={0.75}
                  />
                  <Area
                    type="monotone"
                    dataKey="ppm"
                    stroke="#86e0a5"
                    strokeWidth={2.5}
                    fill="#86e0a5"
                    fillOpacity={0.2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          <StatSummaryRow
            stats={[
              { label: 'PPM Min', value: stats.ppmMin !== null ? `${Math.round(stats.ppmMin)} ppm` : '—' },
              { label: 'PPM Rata-rata', value: stats.ppmAvg !== null ? `${Math.round(stats.ppmAvg)} ppm` : '—' },
              { label: 'PPM Puncak', value: stats.ppmMax !== null ? `${Math.round(stats.ppmMax)} ppm` : '—' },
              { label: 'ADC Rata-rata', value: stats.adcAvg !== null ? `${Math.round(stats.adcAvg)}` : '—' },
            ]}
          />
        </div>

        {/* Row C: Analisis & History Split */}
        <div className="grid gap-3.5 lg:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-page/55 p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-ink">Analisis Gas & Asap (MQ-2)</h3>
                <SafetyBadge level={mq2CurrentLevel} withDot />
              </div>

              <ThresholdLegend
                items={[
                  { level: 'AMAN', range: '300 – 999 ppm', classes: 'border-ok/40 bg-ok-bg', labelClass: 'text-ok' },
                  {
                    level: 'WASPADA',
                    range: '1.000 – 3.000 ppm',
                    classes: 'border-warn/40 bg-warn-bg',
                    labelClass: 'text-warn',
                  },
                  {
                    level: 'BAHAYA',
                    range: '> 3.000 – 10.000 ppm',
                    classes: 'border-bad/40 bg-bad-bg',
                    labelClass: 'text-bad',
                  },
                ]}
              />

              <p className="text-xs leading-relaxed text-ink">{mq2InsightText(shown)}</p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {['Controller: ESP32', 'Pin: GPIO 34 (ADC1)', 'Interval: 5 menit'].map((chip) => (
                <span key={chip} className="rounded-full bg-page/60 px-2.5 py-1 text-[11px] text-muted">
                  {chip}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-page/55 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-ink">Riwayat Data Terbaru</h3>
              <span className="rounded-full bg-info-bg px-2.5 py-1 text-[11px] font-semibold text-accent">
                /DapurHistory
              </span>
            </div>

            {recentRows.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted">Belum ada catatan MQ-2 di /DapurHistory.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-[11px] font-semibold text-muted">
                      <th className="py-1.5 pr-2">Timestamp</th>
                      <th className="py-1.5 px-2">PPM</th>
                      <th className="py-1.5 px-2">ADC</th>
                      <th className="py-1.5 pl-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/50">
                    {recentRows.map((row) => (
                      <tr key={row.ts}>
                        <td className="py-2 pr-2 text-muted">
                          {formatTableTimestamp(row.ts, row.readableTs)}
                        </td>
                        <td className="py-2 px-2 font-semibold text-ink">{Math.round(row.ppm)} ppm</td>
                        <td className="py-2 px-2 font-semibold text-ink">{Math.round(row.adc)}</td>
                        <td className="py-2 pl-2 text-right">
                          <SafetyBadge level={getMq2SafetyLevel(row.ppm)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Render KY-026 expanded content
  const renderKy026Detail = () => {
    const shown = filterBySpan(ky026All, SPAN[range])
    const stats = ky026Stats(shown)
    const recentRows = [...ky026All].slice(-5).reverse()

    return (
      <div className="space-y-3.5 rounded-[14px] border-[1.5px] border-accent-soft bg-page/45 p-4">
        {/* Row A: Hero Metrics + Status 3-Color Grid */}
        <div className="grid gap-3 lg:grid-cols-12">
          <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-3 lg:col-span-3">
            <p className="text-xs text-muted">Nilai ADC (12-bit)</p>
            <p className="mt-1 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
              {typeof dapurLive.ky026Adc === 'number' ? Math.round(dapurLive.ky026Adc) : '—'}
            </p>
            <p className="mt-1 text-[11px] text-muted">Rentang 0 – 4095 • IR Flame</p>
          </div>
          <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-3 lg:col-span-3">
            <p className="text-xs text-muted">Deteksi Peringatan</p>
            <p className="mt-1 text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
              {shown.length > 0 ? `${stats.alertEvents} Kejadian` : '—'}
            </p>
            <p className={`mt-1 text-[11px] ${stats.alertEvents > 0 ? 'text-warn' : 'text-ok'}`}>
              {shown.length > 0 ? `${stats.safePct}% kondisi aman terpantau` : 'Menunggu data KY-026'}
            </p>
          </div>
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-line bg-surface/70 px-3.5 py-3 lg:col-span-6">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-muted">Keterangan Status</span>
              <span
                className={`font-semibold ${
                  ky026CurrentLevel === 'BAHAYA'
                    ? 'text-bad'
                    : ky026CurrentLevel === 'WASPADA'
                      ? 'text-warn'
                      : ky026CurrentLevel === 'AMAN'
                        ? 'text-ok'
                        : 'text-muted'
                }`}
              >
                {ky026CurrentLevel ? `Kondisi: ${ky026CurrentLevel}` : 'Menunggu Data'}
              </span>
            </div>
            <StatusPillGrid activeLevel={ky026CurrentLevel} showLabel={false} />
          </div>
        </div>

        {/* Row B: History Chart */}
        <div className="space-y-3 rounded-xl border border-line bg-page/55 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-ink">
                Riwayat KY-026 ADC ({range === '1h' ? '1 Jam' : range === '7d' ? '7 Hari' : '24 Jam'})
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warn-bg px-2.5 py-0.5 text-[11px] font-semibold text-warn">
                <span aria-hidden className="size-1.5 rounded-full bg-warn" />
                Waspada (3000)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-bad-bg px-2.5 py-0.5 text-[11px] font-semibold text-bad">
                <span aria-hidden className="size-1.5 rounded-full bg-bad" />
                Bahaya (1500)
              </span>
            </div>
            <RangeButtons range={range} onChange={setRange} />
          </div>

          <div className="h-[210px] w-full">
            {shown.length === 0 ? (
              <div className="grid h-full place-items-center rounded-lg border border-dashed border-line text-sm text-muted">
                Belum ada riwayat KY-026 pada rentang waktu ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={shown} margin={{ top: 8, right: 12, bottom: 0, left: -4 }}>
                  <CartesianGrid vertical={false} stroke="#0a2472" />
                  <XAxis
                    dataKey="ts"
                    type="number"
                    scale="time"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={tickFormatter}
                    tick={AXIS_STYLE}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={48}
                  />
                  <YAxis
                    domain={[0, KY026_THRESHOLDS.maxAdc]}
                    ticks={[0, 1500, 3000, 4095]}
                    tick={AXIS_STYLE}
                    tickLine={false}
                    axisLine={false}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#00072d',
                      border: '1px solid #0a2472',
                      borderRadius: 8,
                      color: '#e0e6f8',
                      fontSize: 12,
                    }}
                    labelStyle={{ color: '#9aa6d6' }}
                    labelFormatter={(label) =>
                      typeof label === 'number' ? `${formatDay(label)}, ${formatClock(label)}` : String(label ?? '')
                    }
                    formatter={(value) => [typeof value === 'number' ? Math.round(value) : String(value ?? ''), 'ADC']}
                  />
                  <ReferenceLine
                    y={KY026_THRESHOLDS.waspadaMax}
                    stroke="#f5d06b"
                    strokeDasharray="6 4"
                    strokeOpacity={0.75}
                  />
                  <ReferenceLine
                    y={KY026_THRESHOLDS.bahayaMax}
                    stroke="#ff7b9c"
                    strokeDasharray="6 4"
                    strokeOpacity={0.75}
                  />
                  <Area
                    type="monotone"
                    dataKey="adc"
                    stroke="#8fa4ff"
                    strokeWidth={2.5}
                    fill="#1133f0"
                    fillOpacity={0.22}
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          <StatSummaryRow
            stats={[
              { label: 'ADC Min', value: stats.adcMin !== null ? `${Math.round(stats.adcMin)}` : '—' },
              { label: 'ADC Rata-rata', value: stats.adcAvg !== null ? `${Math.round(stats.adcAvg)}` : '—' },
              { label: 'ADC Maks', value: stats.adcMax !== null ? `${Math.round(stats.adcMax)}` : '—' },
              { label: 'Durasi Aman', value: shown.length > 0 ? `${stats.safePct}%` : '—' },
            ]}
          />
        </div>

        {/* Row C: Analisis & History Split */}
        <div className="grid gap-3.5 lg:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-page/55 p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-ink">Analisis Detektor Api (KY-026)</h3>
                <SafetyBadge level={ky026CurrentLevel} withDot />
              </div>

              <ThresholdLegend
                items={[
                  { level: 'AMAN', range: 'ADC 3001 – 4095', classes: 'border-ok/40 bg-ok-bg', labelClass: 'text-ok' },
                  {
                    level: 'WASPADA',
                    range: 'ADC 1500 – 3000',
                    classes: 'border-warn/40 bg-warn-bg',
                    labelClass: 'text-warn',
                  },
                  {
                    level: 'BAHAYA',
                    range: 'ADC 0 – 1499',
                    classes: 'border-bad/40 bg-bad-bg',
                    labelClass: 'text-bad',
                  },
                ]}
              />

              <p className="text-xs leading-relaxed text-ink">{ky026InsightText(shown)}</p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {['Controller: ESP32', 'Pin: GPIO 35 (ADC1)', 'Interval: 5 menit'].map((chip) => (
                <span key={chip} className="rounded-full bg-page/60 px-2.5 py-1 text-[11px] text-muted">
                  {chip}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-page/55 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-ink">Riwayat Data Terbaru</h3>
              <span className="rounded-full bg-info-bg px-2.5 py-1 text-[11px] font-semibold text-accent">
                /DapurHistory
              </span>
            </div>

            {recentRows.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted">Belum ada catatan KY-026 di /DapurHistory.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-[11px] font-semibold text-muted">
                      <th className="py-1.5 pr-2">Timestamp</th>
                      <th className="py-1.5 px-2">ADC (12-bit)</th>
                      <th className="py-1.5 pl-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/50">
                    {recentRows.map((row) => (
                      <tr key={row.ts}>
                        <td className="py-2 pr-2 text-muted">
                          {formatTableTimestamp(row.ts, row.readableTs)}
                        </td>
                        <td className="py-2 px-2 font-semibold text-ink">{Math.round(row.adc)}</td>
                        <td className="py-2 pl-2 text-right">
                          <SafetyBadge level={getKy026SafetyLevel(row.adc)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <section className="flex flex-col gap-3.5 rounded-xl border-[1.5px] border-accent-soft bg-surface/80 p-5 transition-all duration-300">
      {/* Zone Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-bold text-ink">{zoneName}</h2>
          <span className="rounded-full bg-info-bg px-3 py-1 text-xs font-semibold text-accent">
            Detail Sensor: {sensorTitle}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-accent-soft bg-page/70 px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-accent hover:bg-accent-soft/60 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X size={14} aria-hidden />
          Perkecil Grid
        </button>
      </div>

      {/* Sensor Switcher Tabs */}
      {isDapur ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              {
                id: 'dapur-dht22' as const,
                title: 'DHT22',
                summary:
                  typeof dapurLive.temp === 'number' && typeof dapurLive.rh === 'number'
                    ? `${dapurLive.temp.toFixed(1)}°C  •  ${Math.round(dapurLive.rh)}%`
                    : 'Suhu & Humidity',
                summaryClass: 'text-muted',
              },
              {
                id: 'dapur-mq2' as const,
                title: 'MQ-2',
                summary:
                  typeof dapurLive.mq2Ppm === 'number'
                    ? `${Math.round(dapurLive.mq2Ppm)} ppm  •  ${mq2CurrentLevel ?? '—'}`
                    : 'Gas & Asap',
                summaryClass:
                  mq2CurrentLevel === 'BAHAYA'
                    ? 'text-bad'
                    : mq2CurrentLevel === 'WASPADA'
                      ? 'text-warn'
                      : 'text-ok',
              },
              {
                id: 'dapur-ky026' as const,
                title: 'KY-026',
                summary:
                  typeof dapurLive.ky026Adc === 'number'
                    ? `${Math.round(dapurLive.ky026Adc)} ADC  •  ${ky026CurrentLevel ?? '—'}`
                    : 'Detektor Api',
                summaryClass:
                  ky026CurrentLevel === 'BAHAYA'
                    ? 'text-bad'
                    : ky026CurrentLevel === 'WASPADA'
                      ? 'text-warn'
                      : 'text-ok',
              },
            ] as const
          ).map((tab) => {
            const active = selected === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelect(tab.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? 'border-accent/85 bg-info-bg/90 shadow-[0_0_0_1px_rgba(143,164,255,0.25)]'
                    : 'border-line bg-page/45 hover:border-accent/60 hover:bg-surface/65'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">{tab.title}</p>
                  <p className={`truncate text-xs ${tab.summaryClass}`}>{tab.summary}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    active ? 'bg-accent-soft text-ink' : 'bg-page/60 text-muted'
                  }`}
                >
                  {active ? 'Dipilih' : 'Buka →'}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-accent/85 bg-info-bg/90 px-3.5 py-2.5">
          <div>
            <p className="text-sm font-bold text-ink">DHT22</p>
            <p className="text-xs text-muted">
              {typeof mejaLive.temp === 'number' && typeof mejaLive.rh === 'number'
                ? `${mejaLive.temp.toFixed(1)}°C  •  ${Math.round(mejaLive.rh)}%  •  Sama persis dengan DHT22 Dapur`
                : 'Suhu (°C) & Humidity (%)  •  Sama persis dengan DHT22 Dapur'}
            </p>
          </div>
          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-ink">
            Dipilih
          </span>
        </div>
      )}

      {/* Expanded Detail Body */}
      {selected === 'dapur-dht22' && renderDht22Detail('Dapur')}
      {selected === 'meja-dht22' && renderDht22Detail('Meja')}
      {selected === 'dapur-mq2' && renderMq2Detail()}
      {selected === 'dapur-ky026' && renderKy026Detail()}
    </section>
  )
}
