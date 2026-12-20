import type { DapurReading, Reading, SafetyLevel } from '../types'
import { isComfortable } from './climate'
import { formatClock } from './format'

export const MQ2_THRESHOLDS = {
  minPpm: 300,
  waspadaMin: 1000,
  bahayaMin: 3001,
  maxPpm: 10000,
  maxAdc: 4095,
} as const

export const KY026_THRESHOLDS = {
  minAdc: 0,
  bahayaMax: 1499,
  waspadaMax: 3000,
  maxAdc: 4095,
} as const

export function getMq2SafetyLevel(ppm?: number): SafetyLevel | null {
  if (typeof ppm !== 'number' || !Number.isFinite(ppm)) return null
  if (ppm >= MQ2_THRESHOLDS.bahayaMin) return 'BAHAYA'
  if (ppm >= MQ2_THRESHOLDS.waspadaMin) return 'WASPADA'
  return 'AMAN'
}

export function getKy026SafetyLevel(adc?: number): SafetyLevel | null {
  if (typeof adc !== 'number' || !Number.isFinite(adc)) return null
  if (adc <= KY026_THRESHOLDS.bahayaMax) return 'BAHAYA'
  if (adc <= KY026_THRESHOLDS.waspadaMax) return 'WASPADA'
  return 'AMAN'
}

export function extractDapurDhtReadings(dapurReadings: DapurReading[]): Reading[] {
  return dapurReadings.flatMap((item) => {
    if (typeof item.temp !== 'number' || typeof item.rh !== 'number') return []
    return [{ ts: item.ts, temp: item.temp, rh: item.rh, readableTs: item.readableTs }]
  })
}

export function filterBySpan<T extends { ts: number }>(items: T[], spanMs: number): T[] {
  if (items.length === 0) return []
  const end = items[items.length - 1].ts
  return items.filter((item) => item.ts >= end - spanMs)
}

export function dhtStats(items: Reading[]) {
  if (items.length === 0) {
    return { tempMin: null, tempAvg: null, tempMax: null, rhAvg: null, comfortPct: 0 }
  }
  let tempMin = Infinity
  let tempMax = -Infinity
  let tempSum = 0
  let rhSum = 0
  let comfortableCount = 0

  for (const item of items) {
    if (item.temp < tempMin) tempMin = item.temp
    if (item.temp > tempMax) tempMax = item.temp
    tempSum += item.temp
    rhSum += item.rh
    if (isComfortable(item)) comfortableCount++
  }

  return {
    tempMin,
    tempAvg: tempSum / items.length,
    tempMax,
    rhAvg: rhSum / items.length,
    comfortPct: Math.round((comfortableCount / items.length) * 100),
  }
}

export function dhtInsightText(zone: 'Dapur' | 'Meja', items: Reading[]): string {
  if (items.length === 0) {
    return `Belum ada data riwayat DHT22 ${zone.toLowerCase()} pada rentang waktu ini.`
  }
  const stats = dhtStats(items)
  const latest = items[items.length - 1]
  const minStr = stats.tempMin !== null ? `${stats.tempMin.toFixed(1)}°C` : '—'
  const maxStr = stats.tempMax !== null ? `${stats.tempMax.toFixed(1)}°C` : '—'
  const rhAvgStr = stats.rhAvg !== null ? `${stats.rhAvg.toFixed(1)}%` : '—'

  if (zone === 'Dapur') {
    return `Suhu dapur berada di rentang ${minStr} hingga ${maxStr} dengan pembacaan terkini ${latest.temp.toFixed(1)}°C. Kelembapan rata-rata terjaga pada ${rhAvgStr} dengan tingkat kenyamanan ${stats.comfortPct}%.`
  }
  return `Suhu area meja terpantau stabil antara ${minStr} hingga ${maxStr} (terkini ${latest.temp.toFixed(1)}°C) dengan kelembapan rata-rata ${rhAvgStr}. Tingkat kenyamanan ruangan mencapai ${stats.comfortPct}%.`
}

export interface Mq2Point {
  ts: number
  ppm: number
  adc: number
  readableTs?: string
}

export function extractMq2Points(dapurReadings: DapurReading[]): Mq2Point[] {
  return dapurReadings.flatMap((item) => {
    if (typeof item.mq2Ppm !== 'number' && typeof item.mq2Adc !== 'number') return []
    return [
      {
        ts: item.ts,
        ppm: item.mq2Ppm ?? 0,
        adc: item.mq2Adc ?? 0,
        readableTs: item.readableTs,
      },
    ]
  })
}

export function mq2Stats(points: Mq2Point[]) {
  if (points.length === 0) {
    return { ppmMin: null, ppmAvg: null, ppmMax: null, adcAvg: null, safePct: 0, peakPoint: null as Mq2Point | null }
  }
  let ppmMin = Infinity
  let ppmMax = -Infinity
  let ppmSum = 0
  let adcSum = 0
  let safeCount = 0
  let peakPoint = points[0]

  for (const pt of points) {
    if (pt.ppm < ppmMin) ppmMin = pt.ppm
    if (pt.ppm > ppmMax) {
      ppmMax = pt.ppm
      peakPoint = pt
    }
    ppmSum += pt.ppm
    adcSum += pt.adc
    if (getMq2SafetyLevel(pt.ppm) === 'AMAN') safeCount++
  }

  return {
    ppmMin,
    ppmAvg: ppmSum / points.length,
    ppmMax,
    adcAvg: adcSum / points.length,
    safePct: Math.round((safeCount / points.length) * 100),
    peakPoint,
  }
}

export function mq2InsightText(points: Mq2Point[]): string {
  if (points.length === 0) {
    return 'Belum ada data riwayat gas & asap MQ-2 pada rentang waktu ini.'
  }
  const st = mq2Stats(points)
  const latest = points[points.length - 1]
  const currentLevel = getMq2SafetyLevel(latest.ppm) ?? 'AMAN'
  const peakTime = st.peakPoint ? formatClock(st.peakPoint.ts) : '—'
  const peakVal = st.ppmMax !== null ? `${Math.round(st.ppmMax)} ppm` : '—'

  if (currentLevel === 'BAHAYA') {
    return `PERINGATAN: Konsentrasi gas saat ini ${Math.round(latest.ppm)} ppm berada pada level BAHAYA (> 3.000 ppm). Segera periksa sumber kebocoran gas atau asap di dapur dan buka ventilasi.`
  }
  if (currentLevel === 'WASPADA') {
    return `Konsentrasi gas meningkat hingga ${Math.round(latest.ppm)} ppm (level WASPADA). Puncak terpantau ${peakVal} pukul ${peakTime}. Pastikan ventilasi dapur aktif.`
  }
  return `Kualitas udara dapur berada pada status AMAN (${st.safePct}% pembacaan di bawah 1.000 ppm). Puncak konsentrasi tercatat ${peakVal} pukul ${peakTime} dengan rata-rata ADC ${st.adcAvg !== null ? Math.round(st.adcAvg) : '—'}.`
}

export interface Ky026Point {
  ts: number
  adc: number
  readableTs?: string
}

export function extractKy026Points(dapurReadings: DapurReading[]): Ky026Point[] {
  return dapurReadings.flatMap((item) => {
    if (typeof item.ky026Adc !== 'number') return []
    return [{ ts: item.ts, adc: item.ky026Adc, readableTs: item.readableTs }]
  })
}

export function ky026Stats(points: Ky026Point[]) {
  if (points.length === 0) {
    return { adcMin: null, adcAvg: null, adcMax: null, safePct: 0, alertEvents: 0 }
  }
  let adcMin = Infinity
  let adcMax = -Infinity
  let adcSum = 0
  let safeCount = 0
  let alertEvents = 0

  for (const pt of points) {
    if (pt.adc < adcMin) adcMin = pt.adc
    if (pt.adc > adcMax) adcMax = pt.adc
    adcSum += pt.adc
    const lvl = getKy026SafetyLevel(pt.adc)
    if (lvl === 'AMAN') safeCount++
    else alertEvents++
  }

  return {
    adcMin,
    adcAvg: adcSum / points.length,
    adcMax,
    safePct: Math.round((safeCount / points.length) * 100),
    alertEvents,
  }
}

export function ky026InsightText(points: Ky026Point[]): string {
  if (points.length === 0) {
    return 'Belum ada data riwayat detektor api KY-026 pada rentang waktu ini.'
  }
  const st = ky026Stats(points)
  const latest = points[points.length - 1]
  const currentLevel = getKy026SafetyLevel(latest.adc) ?? 'AMAN'

  if (currentLevel === 'BAHAYA') {
    return `PERINGATAN API: Nilai ADC turun ke ${Math.round(latest.adc)} (level BAHAYA ≤ 1499), mengindikasikan deteksi radiasi inframerah kuat / nyala api di area dapur.`
  }
  if (currentLevel === 'WASPADA') {
    return `Sensor KY-026 mencatat nilai ADC ${Math.round(latest.adc)} (level WASPADA, rentang 1500–3000). Periksa sumber panas atau nyala api di sekitar kompor.`
  }
  return `Sensor inframerah KY-026 stabil di nilai ADC tinggi (~${Math.round(latest.adc)}) yang menandakan tidak ada nyala api abnormal di area dapur (${st.safePct}% durasi aman, ${st.alertEvents} kejadian peringatan).`
}

export function tempDeltaLabel(items: Reading[], current?: Reading): string {
  if (!current || items.length < 2) return 'Derajat Celcius (°C)'
  const target = current.ts - 60 * 60 * 1000
  const past = items.find((r) => r.ts <= target)
  if (!past) return 'Derajat Celcius (°C)'
  const delta = current.temp - past.temp
  return `Derajat Celcius • ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}°/jam`
}
