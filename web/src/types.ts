export interface Reading {
  ts: number
  temp: number
  rh: number
  readableTs?: string
}

export interface SensorReading {
  Temperature?: number
  Humidity?: number
  Status?: string
  TimestampUnixMs?: number
}

export interface Mq2Reading {
  PPM?: number
  ADC?: number
  Status?: string
  TimestampUnixMs?: number
}

export interface Ky026Reading {
  ADC?: number
  Status?: string
  TimestampUnixMs?: number
}

export interface LatestSensorData {
  TimestampUnixMs?: number
  TimestampReadable?: string
  DHT22?: SensorReading
  DS18B20?: SensorReading
}

export interface LatestDapurData {
  TimestampUnixMs?: number
  TImestampUnixMs?: number
  TimestampReadable?: string
  DHT22?: SensorReading
  'MQ-2'?: Mq2Reading
  'KY-026'?: Ky026Reading
}

export interface HistoryEntry extends LatestSensorData {
  key: string
}

export interface DapurHistoryEntry extends LatestDapurData {
  key: string
}

export interface DapurReading {
  ts: number
  readableTs?: string
  temp?: number
  rh?: number
  dhtStatus?: string
  mq2Ppm?: number
  mq2Adc?: number
  mq2Status?: string
  ky026Adc?: number
  ky026Status?: string
}

export type SafetyLevel = 'AMAN' | 'WASPADA' | 'BAHAYA'

export type SelectedSensorId = 'dapur-dht22' | 'dapur-mq2' | 'dapur-ky026' | 'meja-dht22'

export interface DashboardState {
  latest: LatestSensorData | null
  readings: Reading[]
  dapurLatest: LatestDapurData | null
  dapurReadings: DapurReading[]
  loading: boolean
  error: string | null
}

export type Page = 'home' | 'history' | 'analysis' | 'settings'
