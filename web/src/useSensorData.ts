import { useEffect, useState } from 'react'
import { limitToLast, onValue, orderByKey, query, ref } from '@firebase/database'
import { db, firebaseConfigured } from './firebase'
import type {
  DapurHistoryEntry,
  DapurReading,
  DashboardState,
  HistoryEntry,
  LatestDapurData,
  LatestSensorData,
  Reading,
} from './types'

const HISTORY_LIMIT = 7 * 24 * 4

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function getTimestamp(entry: { TimestampUnixMs?: number; TImestampUnixMs?: number }): number | null {
  if (isFiniteNum(entry.TimestampUnixMs)) return entry.TimestampUnixMs
  if (isFiniteNum(entry.TImestampUnixMs)) return entry.TImestampUnixMs
  return null
}

function parseLatest(value: unknown): LatestSensorData | null {
  if (!isRecord(value)) return null
  return value as LatestSensorData
}

function parseLatestDapur(value: unknown): LatestDapurData | null {
  if (!isRecord(value)) return null
  return value as LatestDapurData
}

function parseHistory(value: unknown): HistoryEntry[] {
  if (!isRecord(value)) return []

  return Object.entries(value)
    .filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]))
    .map(([key, entry]) => ({ key, ...entry }) as HistoryEntry)
    .sort((a, b) => (a.TimestampUnixMs ?? 0) - (b.TimestampUnixMs ?? 0))
}

function parseDapurHistory(value: unknown): DapurHistoryEntry[] {
  if (!isRecord(value)) return []

  return Object.entries(value)
    .filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]))
    .map(([key, entry]) => ({ key, ...entry }) as DapurHistoryEntry)
    .sort((a, b) => (getTimestamp(a) ?? 0) - (getTimestamp(b) ?? 0))
}

function toReading(entry: LatestSensorData): Reading | null {
  const timestamp = entry.TimestampUnixMs
  const dht = entry.DHT22
  if (
    !isFiniteNum(timestamp) ||
    (dht?.Status !== undefined && dht.Status !== 'OK') ||
    !isFiniteNum(dht?.Temperature) ||
    !isFiniteNum(dht?.Humidity)
  ) {
    return null
  }

  return {
    ts: timestamp,
    temp: dht.Temperature,
    rh: dht.Humidity,
    readableTs: entry.TimestampReadable,
  }
}

function toReadings(history: HistoryEntry[], latest: LatestSensorData | null): Reading[] {
  const readings = history.flatMap((entry) => {
    const reading = toReading(entry)
    return reading ? [reading] : []
  })
  const latestReading = latest ? toReading(latest) : null

  if (latestReading && !readings.some((reading) => reading.ts === latestReading.ts)) {
    readings.push(latestReading)
  }

  return readings.sort((a, b) => a.ts - b.ts)
}

function toDapurReading(entry: LatestDapurData): DapurReading | null {
  const timestamp = getTimestamp(entry)
  if (!isFiniteNum(timestamp)) return null

  const dht = entry.DHT22
  const mq2 = entry['MQ-2']
  const ky026 = entry['KY-026']

  const dhtOk = dht?.Status === undefined || dht.Status === 'OK'
  const mq2Ok = mq2?.Status === undefined || mq2.Status === 'OK'
  const ky026Ok = ky026?.Status === undefined || ky026.Status === 'OK'

  const reading: DapurReading = {
    ts: timestamp,
    readableTs: entry.TimestampReadable,
    dhtStatus: dht?.Status,
    mq2Status: mq2?.Status,
    ky026Status: ky026?.Status,
    temp: dhtOk && isFiniteNum(dht?.Temperature) ? dht.Temperature : undefined,
    rh: dhtOk && isFiniteNum(dht?.Humidity) ? dht.Humidity : undefined,
    mq2Ppm: mq2Ok && isFiniteNum(mq2?.PPM) ? mq2.PPM : undefined,
    mq2Adc: mq2Ok && isFiniteNum(mq2?.ADC) ? mq2.ADC : undefined,
    ky026Adc: ky026Ok && isFiniteNum(ky026?.ADC) ? ky026.ADC : undefined,
  }

  const hasAnyMetric =
    reading.temp !== undefined ||
    reading.rh !== undefined ||
    reading.mq2Ppm !== undefined ||
    reading.mq2Adc !== undefined ||
    reading.ky026Adc !== undefined

  return hasAnyMetric ? reading : null
}

function toDapurReadings(history: DapurHistoryEntry[], latest: LatestDapurData | null): DapurReading[] {
  const readings = history.flatMap((entry) => {
    const reading = toDapurReading(entry)
    return reading ? [reading] : []
  })
  const latestReading = latest ? toDapurReading(latest) : null

  if (latestReading && !readings.some((reading) => reading.ts === latestReading.ts)) {
    readings.push(latestReading)
  }

  return readings.sort((a, b) => a.ts - b.ts)
}

export function useSensorData(): DashboardState {
  const [latest, setLatest] = useState<LatestSensorData | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [dapurLatest, setDapurLatest] = useState<LatestDapurData | null>(null)
  const [dapurHistory, setDapurHistory] = useState<DapurHistoryEntry[]>([])
  const [loading, setLoading] = useState(firebaseConfigured)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!firebaseConfigured || !db) return

    let sensorsLoaded = false
    let dapurLoaded = false
    const finishIfReady = () => {
      if (sensorsLoaded || dapurLoaded) setLoading(false)
    }

    const unsubscribeSensors = onValue(
      ref(db, 'Sensors'),
      (snapshot) => {
        setLatest(parseLatest(snapshot.val()))
        sensorsLoaded = true
        finishIfReady()
      },
      (readError) => {
        setError(readError.message)
        sensorsLoaded = true
        finishIfReady()
      },
    )

    const historyQuery = query(ref(db, 'SensorHistory'), orderByKey(), limitToLast(HISTORY_LIMIT))
    const unsubscribeHistory = onValue(
      historyQuery,
      (snapshot) => setHistory(parseHistory(snapshot.val())),
      (readError) => setError(readError.message),
    )

    const unsubscribeDapur = onValue(
      ref(db, 'Dapur'),
      (snapshot) => {
        setDapurLatest(parseLatestDapur(snapshot.val()))
        dapurLoaded = true
        finishIfReady()
      },
      (readError) => {
        setError(readError.message)
        dapurLoaded = true
        finishIfReady()
      },
    )

    const dapurHistoryQuery = query(ref(db, 'DapurHistory'), orderByKey(), limitToLast(HISTORY_LIMIT))
    const unsubscribeDapurHistory = onValue(
      dapurHistoryQuery,
      (snapshot) => setDapurHistory(parseDapurHistory(snapshot.val())),
      (readError) => setError(readError.message),
    )

    return () => {
      unsubscribeSensors()
      unsubscribeHistory()
      unsubscribeDapur()
      unsubscribeDapurHistory()
    }
  }, [])

  return {
    latest,
    readings: toReadings(history, latest),
    dapurLatest,
    dapurReadings: toDapurReadings(dapurHistory, dapurLatest),
    loading,
    error,
  }
}
