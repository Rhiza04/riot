import { useEffect, useState } from 'react'
import { CompanionSensorCard } from '../components/dashboard/CompanionSensorCard'
import { ExpandedSensorDetail } from '../components/dashboard/ExpandedSensorDetail'
import {
  Dht22OverviewCard,
  Ky026OverviewCard,
  Mq2OverviewCard,
} from '../components/dashboard/SensorOverviewCard'
import { StatusBadge } from '../components/StatusBadge'
import { getKy026SafetyLevel, getMq2SafetyLevel } from '../lib/dapur'
import { formatRelative } from '../lib/format'
import type { DapurReading, LatestDapurData, LatestSensorData, Reading, SelectedSensorId } from '../types'

const MINUTE = 60 * 1000
const ACTIVE_WINDOW = 20 * MINUTE

interface Props {
  readings: Reading[]
  latest: LatestSensorData | null
  dapurReadings: DapurReading[]
  dapurLatest: LatestDapurData | null
  now: number
  loading: boolean
}

function latestUnixMs(latest: LatestSensorData | null, dapurLatest: LatestDapurData | null): number | null {
  const mejaTs = typeof latest?.TimestampUnixMs === 'number' ? latest.TimestampUnixMs : null
  const dapurTs =
    typeof dapurLatest?.TimestampUnixMs === 'number'
      ? dapurLatest.TimestampUnixMs
      : typeof dapurLatest?.TImestampUnixMs === 'number'
        ? dapurLatest.TImestampUnixMs
        : null
  if (mejaTs !== null && dapurTs !== null) return Math.max(mejaTs, dapurTs)
  return mejaTs ?? dapurTs
}

function isOnline(ts: number | null, now: number): boolean {
  return typeof ts === 'number' && ts <= now && now - ts <= ACTIVE_WINDOW
}

export function Home({ readings, latest, dapurReadings, dapurLatest, now, loading }: Props) {
  const [selectedSensor, setSelectedSensor] = useState<SelectedSensorId | null>(null)

  useEffect(() => {
    if (!selectedSensor) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedSensor(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedSensor])

  const lastTs = latestUnixMs(latest, dapurLatest)
  const lastUpdated = lastTs ? formatRelative(lastTs, now) : null

  const latestMejaReading = readings[readings.length - 1]
  const latestDapurReading = dapurReadings[dapurReadings.length - 1]

  const mejaDhtOk = latest?.DHT22?.Status === undefined || latest.DHT22.Status === 'OK'
  const mejaLive = {
    temp: mejaDhtOk && typeof latest?.DHT22?.Temperature === 'number' ? latest.DHT22.Temperature : latestMejaReading?.temp,
    rh: mejaDhtOk && typeof latest?.DHT22?.Humidity === 'number' ? latest.DHT22.Humidity : latestMejaReading?.rh,
  }

  const dapurDhtOk = dapurLatest?.DHT22?.Status === undefined || dapurLatest.DHT22.Status === 'OK'
  const dapurMq2Ok = dapurLatest?.['MQ-2']?.Status === undefined || dapurLatest['MQ-2'].Status === 'OK'
  const dapurKyOk = dapurLatest?.['KY-026']?.Status === undefined || dapurLatest['KY-026'].Status === 'OK'

  const dapurLive = {
    temp:
      dapurDhtOk && typeof dapurLatest?.DHT22?.Temperature === 'number'
        ? dapurLatest.DHT22.Temperature
        : latestDapurReading?.temp,
    rh:
      dapurDhtOk && typeof dapurLatest?.DHT22?.Humidity === 'number'
        ? dapurLatest.DHT22.Humidity
        : latestDapurReading?.rh,
    mq2Ppm:
      dapurMq2Ok && typeof dapurLatest?.['MQ-2']?.PPM === 'number'
        ? dapurLatest['MQ-2'].PPM
        : latestDapurReading?.mq2Ppm,
    mq2Adc:
      dapurMq2Ok && typeof dapurLatest?.['MQ-2']?.ADC === 'number'
        ? dapurLatest['MQ-2'].ADC
        : latestDapurReading?.mq2Adc,
    ky026Adc:
      dapurKyOk && typeof dapurLatest?.['KY-026']?.ADC === 'number'
        ? dapurLatest['KY-026'].ADC
        : latestDapurReading?.ky026Adc,
  }

  const mq2Safety = getMq2SafetyLevel(dapurLive.mq2Ppm)
  const ky026Safety = getKy026SafetyLevel(dapurLive.ky026Adc)
  const dapurDhtHasData = typeof dapurLive.temp === 'number' && typeof dapurLive.rh === 'number'
  const mejaDhtHasData = typeof mejaLive.temp === 'number' && typeof mejaLive.rh === 'number'

  const dapurExpanded = selectedSensor !== null && selectedSensor !== 'meja-dht22'
  const mejaExpanded = selectedSensor === 'meja-dht22'

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight text-ink">Main Dashboard</h1>
          <p className="mt-1 text-[13px] text-muted">
            {lastUpdated ? `Last updated ${lastUpdated}` : 'Waiting for sensor data'}
            {'  •  '}
            Klik kartu sensor untuk detail history & analisis
          </p>
        </div>
        <StatusBadge online={isOnline(lastTs, now)} />
      </header>

      {loading && (
        <p role="status" className="text-sm text-muted">
          Connecting to sensor database…
        </p>
      )}

      {/* Default View: 2 Main Grids Only (Dapur + Meja) */}
      {selectedSensor === null && (
        <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(290px,1fr)]">
          {/* Grid Dapur */}
          <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface/80 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-ink">Dapur</h2>
              <span className="rounded-full border border-line bg-page/60 px-2.5 py-1 text-xs text-muted">
                3 Sensors • Klik untuk detail
              </span>
            </div>

            <div className="grid flex-1 gap-3.5 md:grid-cols-3">
              <Dht22OverviewCard
                temperature={dapurLive.temp}
                humidity={dapurLive.rh}
                statusOk={dapurDhtHasData}
                onClick={() => setSelectedSensor('dapur-dht22')}
              />
              <Mq2OverviewCard
                ppm={dapurLive.mq2Ppm}
                adc={dapurLive.mq2Adc}
                safetyLevel={mq2Safety}
                onClick={() => setSelectedSensor('dapur-mq2')}
              />
              <Ky026OverviewCard
                adc={dapurLive.ky026Adc}
                safetyLevel={ky026Safety}
                onClick={() => setSelectedSensor('dapur-ky026')}
              />
            </div>
          </section>

          {/* Grid Meja (DHT22 identical to Dapur) */}
          <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface/80 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-ink">Meja</h2>
              <span className="rounded-full border border-line bg-page/60 px-2.5 py-1 text-xs text-muted">
                1 Sensor • Klik untuk detail
              </span>
            </div>

            <div className="flex flex-1">
              <Dht22OverviewCard
                temperature={mejaLive.temp}
                humidity={mejaLive.rh}
                statusOk={mejaDhtHasData}
                onClick={() => setSelectedSensor('meja-dht22')}
              />
            </div>
          </section>
        </div>
      )}

      {/* Expanded Dapur Sensor Case (Dapur expanded left + Meja compact right) */}
      {dapurExpanded && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_428px]">
          <ExpandedSensorDetail
            selected={selectedSensor}
            onSelect={setSelectedSensor}
            onClose={() => setSelectedSensor(null)}
            mejaReadings={readings}
            dapurReadings={dapurReadings}
            dapurLive={dapurLive}
            mejaLive={mejaLive}
          />

          <section className="flex flex-col gap-3.5 rounded-xl border border-line bg-surface/80 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-ink">Meja</h2>
              <span className="rounded-full bg-page/60 px-2.5 py-1 text-xs text-muted">1 Sensor</span>
            </div>

            <CompanionSensorCard
              title="DHT22"
              subtitle="Suhu (°C) & Humidity (%)"
              valueText={
                mejaDhtHasData ? `${mejaLive.temp!.toFixed(1)}°C   •   ${Math.round(mejaLive.rh!)}%` : '—   •   —'
              }
              okBadgeText={mejaDhtHasData ? 'OK' : undefined}
              onClick={() => setSelectedSensor('meja-dht22')}
            />
          </section>
        </div>
      )}

      {/* Expanded Meja DHT22 Case (Dapur compact left + Meja expanded right) */}
      {mejaExpanded && (
        <div className="grid items-start gap-6 xl:grid-cols-[320px_minmax(0,1fr)] 2xl:grid-cols-[428px_minmax(0,1fr)]">
          <section className="flex flex-col gap-3.5 rounded-xl border border-line bg-surface/80 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-ink">Dapur</h2>
              <span className="rounded-full bg-page/60 px-2.5 py-1 text-xs text-muted">3 Sensors</span>
            </div>

            <CompanionSensorCard
              title="DHT22"
              subtitle="Suhu (°C) & Humidity (%)"
              valueText={
                dapurDhtHasData
                  ? `${dapurLive.temp!.toFixed(1)}°C   •   ${Math.round(dapurLive.rh!)}%`
                  : '—   •   —'
              }
              okBadgeText={dapurDhtHasData ? 'OK' : undefined}
              onClick={() => setSelectedSensor('dapur-dht22')}
            />
            <CompanionSensorCard
              title="MQ-2"
              subtitle="PPM 300–10.000 • ADC 0–4095"
              valueText={
                typeof dapurLive.mq2Ppm === 'number' || typeof dapurLive.mq2Adc === 'number'
                  ? `${typeof dapurLive.mq2Ppm === 'number' ? `${Math.round(dapurLive.mq2Ppm)} ppm` : '—'}  •  ${
                      typeof dapurLive.mq2Adc === 'number' ? `${Math.round(dapurLive.mq2Adc)} ADC` : '—'
                    }`
                  : '—  •  —'
              }
              badgeLevel={mq2Safety}
              onClick={() => setSelectedSensor('dapur-mq2')}
            />
            <CompanionSensorCard
              title="KY-026"
              subtitle="Detektor Api • ADC 0–4095"
              valueText={typeof dapurLive.ky026Adc === 'number' ? `${Math.round(dapurLive.ky026Adc)} ADC` : '—'}
              badgeLevel={ky026Safety}
              onClick={() => setSelectedSensor('dapur-ky026')}
            />
          </section>

          <ExpandedSensorDetail
            selected="meja-dht22"
            onSelect={setSelectedSensor}
            onClose={() => setSelectedSensor(null)}
            mejaReadings={readings}
            dapurReadings={dapurReadings}
            dapurLive={dapurLive}
            mejaLive={mejaLive}
          />
        </div>
      )}
    </div>
  )
}
