import { useCallback, useEffect, useRef, useState } from 'react'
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
import { runMorphTransition } from '../lib/morphTransition'
import type { DapurReading, LatestDapurData, LatestSensorData, Reading, SelectedSensorId } from '../types'

const MINUTE = 60 * 1000
const ACTIVE_WINDOW = 20 * MINUTE
const VALID_SENSOR_IDS: readonly SelectedSensorId[] = ['dapur-dht22', 'dapur-mq2', 'dapur-ky026', 'meja-dht22']

function isSelectedSensorId(value: unknown): value is SelectedSensorId {
  return typeof value === 'string' && (VALID_SENSOR_IDS as readonly string[]).includes(value)
}

function readSensorFromHistoryState(state: unknown): SelectedSensorId | null {
  if (typeof state !== 'object' || state === null) return null
  const candidate = (state as { riotSensor?: unknown }).riotSensor
  return isSelectedSensorId(candidate) ? candidate : null
}

interface Props {
  readings: Reading[]
  latest: LatestSensorData | null
  dapurReadings: DapurReading[]
  dapurLatest: LatestDapurData | null
  now: number
  loading: boolean
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function getZoneTimestamp(entry: { TimestampUnixMs?: number; TImestampUnixMs?: number } | null): number | null {
  if (!entry) return null
  if (typeof entry.TimestampUnixMs === 'number') return entry.TimestampUnixMs
  if (typeof entry.TImestampUnixMs === 'number') return entry.TImestampUnixMs
  return null
}

function latestUnixMs(latest: LatestSensorData | null, dapurLatest: LatestDapurData | null): number | null {
  const mejaTs = getZoneTimestamp(latest)
  const dapurTs = getZoneTimestamp(dapurLatest)
  if (mejaTs !== null && dapurTs !== null) return Math.max(mejaTs, dapurTs)
  return mejaTs ?? dapurTs
}

function isOnline(ts: number | null, now: number): boolean {
  return typeof ts === 'number' && ts <= now && now - ts <= ACTIVE_WINDOW
}

function hasLatestSensorUpdate(
  sensor: { Status?: string; TimestampUnixMs?: number } | undefined,
  zoneTs: number | null,
  anyZoneOnline: boolean,
  now: number,
): boolean {
  if (!sensor) return false
  if (sensor.Status !== undefined && sensor.Status !== 'OK') return false
  if (anyZoneOnline && !isOnline(zoneTs, now)) return false

  if (typeof sensor.TimestampUnixMs === 'number') {
    if (anyZoneOnline && !isOnline(sensor.TimestampUnixMs, now)) return false
    if (zoneTs !== null && sensor.TimestampUnixMs < zoneTs - ACTIVE_WINDOW) return false
  }

  return true
}

export function Home({ readings, latest, dapurReadings, dapurLatest, now, loading }: Props) {
  const [selectedSensor, setSelectedSensor] = useState<SelectedSensorId | null>(() =>
    typeof window !== 'undefined' ? readSensorFromHistoryState(window.history.state) : null,
  )
  const pushedHistoryRef = useRef(false)

  const handleSelectSensor = useCallback(
    (next: SelectedSensorId) => {
      if (selectedSensor === next) return

      const existingState =
        typeof window.history.state === 'object' && window.history.state !== null
          ? (window.history.state as Record<string, unknown>)
          : {}

      if (selectedSensor === null && readSensorFromHistoryState(window.history.state) === null) {
        window.history.pushState({ ...existingState, riotSensor: next }, '')
        pushedHistoryRef.current = true
      } else {
        window.history.replaceState({ ...existingState, riotSensor: next }, '')
      }

      runMorphTransition(
        () => {
          setSelectedSensor(next)
        },
        { immediateScrollZone: next === 'meja-dht22' ? 'meja' : undefined },
      )
    },
    [selectedSensor],
  )

  const handleCloseSensor = useCallback(() => {
    if (pushedHistoryRef.current && readSensorFromHistoryState(window.history.state) !== null) {
      window.history.back()
      return
    }

    if (readSensorFromHistoryState(window.history.state) !== null) {
      const nextState = { ...(window.history.state as Record<string, unknown>) }
      delete nextState.riotSensor
      window.history.replaceState(nextState, '')
    }

    pushedHistoryRef.current = false
    runMorphTransition(() => {
      setSelectedSensor(null)
    })
  }, [])

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const nextSensor = readSensorFromHistoryState(event.state)
      pushedHistoryRef.current = nextSensor !== null
      runMorphTransition(
        () => {
          setSelectedSensor(nextSensor)
        },
        { immediateScrollZone: nextSensor === 'meja-dht22' ? 'meja' : undefined },
      )
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (!selectedSensor) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleCloseSensor()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedSensor, handleCloseSensor])

  const mejaTs = getZoneTimestamp(latest)
  const dapurTs = getZoneTimestamp(dapurLatest)
  const lastTs = latestUnixMs(latest, dapurLatest)
  const anyZoneOnline = isOnline(lastTs, now)
  const lastUpdated = lastTs ? formatRelative(lastTs, now) : null

  const mejaDhtActive =
    hasLatestSensorUpdate(latest?.DHT22, mejaTs, anyZoneOnline, now) &&
    isFiniteNumber(latest?.DHT22?.Temperature) &&
    isFiniteNumber(latest?.DHT22?.Humidity)

  const mejaLive = {
    temp: mejaDhtActive ? latest!.DHT22!.Temperature : undefined,
    rh: mejaDhtActive ? latest!.DHT22!.Humidity : undefined,
  }

  const dapurDhtActive =
    hasLatestSensorUpdate(dapurLatest?.DHT22, dapurTs, anyZoneOnline, now) &&
    isFiniteNumber(dapurLatest?.DHT22?.Temperature) &&
    isFiniteNumber(dapurLatest?.DHT22?.Humidity)

  const dapurMq2Active =
    hasLatestSensorUpdate(dapurLatest?.['MQ-2'], dapurTs, anyZoneOnline, now) &&
    isFiniteNumber(dapurLatest?.['MQ-2']?.PPM)

  const dapurKyActive =
    hasLatestSensorUpdate(dapurLatest?.['KY-026'], dapurTs, anyZoneOnline, now) &&
    isFiniteNumber(dapurLatest?.['KY-026']?.ADC)

  const dapurLive = {
    temp: dapurDhtActive ? dapurLatest!.DHT22!.Temperature : undefined,
    rh: dapurDhtActive ? dapurLatest!.DHT22!.Humidity : undefined,
    mq2Ppm: dapurMq2Active ? dapurLatest!['MQ-2']!.PPM : undefined,
    mq2Adc:
      dapurMq2Active && isFiniteNumber(dapurLatest?.['MQ-2']?.ADC)
        ? dapurLatest!['MQ-2']!.ADC
        : undefined,
    ky026Adc: dapurKyActive ? dapurLatest!['KY-026']!.ADC : undefined,
  }

  const mq2Safety = dapurMq2Active ? getMq2SafetyLevel(dapurLive.mq2Ppm) : null
  const ky026Safety = dapurKyActive ? getKy026SafetyLevel(dapurLive.ky026Adc) : null
  const dapurDhtHasData = dapurDhtActive
  const mejaDhtHasData = mejaDhtActive

  const dapurExpanded = selectedSensor !== null && selectedSensor !== 'meja-dht22'
  const mejaExpanded = selectedSensor === 'meja-dht22'

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight text-ink">Main Dashboard</h1>
          <p className="mt-1 text-[13px] text-muted">
            {lastUpdated ? `Last updated ${lastUpdated}` : 'Waiting for sensor data'}
          </p>
        </div>
        <StatusBadge online={anyZoneOnline} />
      </header>

      {loading && (
        <p role="status" className="text-sm text-muted">
          Connecting to sensor database…
        </p>
      )}

      {/* Default View: 2 Main Grids Only (Dapur + Meja) */}
      {selectedSensor === null && (
        <div className="flex flex-col gap-5">
          {/* Grid Dapur */}
          <section
            data-morph-id="zone-dapur"
            style={{ viewTransitionName: 'zone-dapur' }}
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface/80 p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-ink">Dapur</h2>
              <span className="rounded-full border border-line bg-page/60 px-2.5 py-1 text-xs text-muted">
                3 Sensors
              </span>
            </div>

            <div className="grid flex-1 gap-3.5 md:grid-cols-3">
              <Dht22OverviewCard
                temperature={dapurLive.temp}
                humidity={dapurLive.rh}
                statusOk={dapurDhtHasData}
                morphId="card-dapur-dht22"
                onClick={() => handleSelectSensor('dapur-dht22')}
              />
              <Mq2OverviewCard
                ppm={dapurLive.mq2Ppm}
                adc={dapurLive.mq2Adc}
                safetyLevel={mq2Safety}
                morphId="card-dapur-mq2"
                onClick={() => handleSelectSensor('dapur-mq2')}
              />
              <Ky026OverviewCard
                adc={dapurLive.ky026Adc}
                safetyLevel={ky026Safety}
                morphId="card-dapur-ky026"
                onClick={() => handleSelectSensor('dapur-ky026')}
              />
            </div>
          </section>

          {/* Grid Meja (DHT22 identical to Dapur) */}
          <section
            data-morph-id="zone-meja"
            style={{ viewTransitionName: 'zone-meja' }}
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface/80 p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-ink">Meja</h2>
              <span className="rounded-full border border-line bg-page/60 px-2.5 py-1 text-xs text-muted">
                1 Sensor
              </span>
            </div>

            <div className="grid gap-3.5 md:grid-cols-3">
              <Dht22OverviewCard
                temperature={mejaLive.temp}
                humidity={mejaLive.rh}
                statusOk={mejaDhtHasData}
                morphId="card-meja-dht22"
                onClick={() => handleSelectSensor('meja-dht22')}
              />
            </div>
          </section>
        </div>
      )}

      {/* Expanded Dapur Sensor Case */}
      {dapurExpanded && (
        <div className="flex flex-col gap-6">
          <ExpandedSensorDetail
            selected={selectedSensor}
            onSelect={handleSelectSensor}
            onClose={handleCloseSensor}
            mejaReadings={readings}
            dapurReadings={dapurReadings}
            dapurLive={dapurLive}
            mejaLive={mejaLive}
          />

          <section
            data-morph-id="zone-meja"
            style={{ viewTransitionName: 'zone-meja' }}
            className="flex flex-col gap-3.5 rounded-xl border border-line bg-surface/80 p-5"
          >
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
              morphId="card-meja-dht22"
              onClick={() => handleSelectSensor('meja-dht22')}
            />
          </section>
        </div>
      )}

      {/* Expanded Meja DHT22 Case */}
      {mejaExpanded && (
        <div className="flex flex-col gap-6">
          <section
            data-morph-id="zone-dapur"
            style={{ viewTransitionName: 'zone-dapur' }}
            className="flex flex-col gap-3.5 rounded-xl border border-line bg-surface/80 p-5"
          >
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
              morphId="card-dapur-dht22"
              onClick={() => handleSelectSensor('dapur-dht22')}
            />
            <CompanionSensorCard
              title="MQ-2"
              subtitle="PPM 300–10.000 • ADC 0–4095"
              valueText={
                typeof dapurLive.mq2Ppm === 'number' || typeof dapurLive.mq2Adc === 'number'
                  ? `${typeof dapurLive.mq2Ppm === 'number' ? `${Math.round(dapurLive.mq2Ppm)} ppm` : '—'}  •  ${typeof dapurLive.mq2Adc === 'number' ? `${Math.round(dapurLive.mq2Adc)} ADC` : '—'
                  }`
                  : '—  •  —'
              }
              badgeLevel={mq2Safety}
              morphId="card-dapur-mq2"
              onClick={() => handleSelectSensor('dapur-mq2')}
            />
            <CompanionSensorCard
              title="KY-026"
              subtitle="Detektor Api • ADC 0–4095"
              valueText={typeof dapurLive.ky026Adc === 'number' ? `${Math.round(dapurLive.ky026Adc)} ADC` : '—'}
              badgeLevel={ky026Safety}
              morphId="card-dapur-ky026"
              onClick={() => handleSelectSensor('dapur-ky026')}
            />
          </section>

          <ExpandedSensorDetail
            selected="meja-dht22"
            onSelect={handleSelectSensor}
            onClose={handleCloseSensor}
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
