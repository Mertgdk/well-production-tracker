import type { Anomaly, DeclineFit, ForecastPoint, Production } from '../api/types'

export interface WellChartRow {
  t: number // UTC milisaniye
  actual?: number
  fitted?: number
  forecast?: number
  anomaly?: number
}

const DAY_MS = 86_400_000

export function isoToMs(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function fittedRate(fit: DeclineFit, iso: string): number {
  const t = (isoToMs(iso) - isoToMs(fit.startDate)) / DAY_MS
  return fit.qi * Math.exp(-fit.dailyDecline * t)
}

// Gerçek günlük üretimi, oturtulan Arps eğrisini, aylık tahmini ve anomali günlerini
// grafiğin tek bir x eksenini paylaşabileceği, zamana göre sıralı tek bir dizide birleştirir.
export function buildWellChartRows(
  production: Production[],
  fit: DeclineFit | null,
  forecast: ForecastPoint[],
  anomalies: Anomaly[],
): WellChartRow[] {
  const anomalyByDate = new Map(anomalies.map((a) => [a.date, a.value]))
  const rows: WellChartRow[] = production.map((p) => ({
    t: isoToMs(p.date),
    actual: p.oilBbl,
    fitted: fit ? round(fittedRate(fit, p.date)) : undefined,
    anomaly: anomalyByDate.get(p.date),
  }))
  rows.sort((a, b) => a.t - b.t)

  if (fit && forecast.length > 0 && rows.length > 0) {
    // Köprü noktası: tahmin çizgisi, oturtulan eğrinin bittiği yerden başlasın.
    const last = rows[rows.length - 1]
    last.forecast = last.fitted
    for (const f of forecast) {
      rows.push({ t: isoToMs(f.month) + 14 * DAY_MS, forecast: f.avgRateBblPerDay })
    }
  }
  return rows
}

function round(v: number): number {
  return Math.round(v * 100) / 100
}

// Günlük toplamları, ortalama günlük debiyi taşıyan aylık tek noktaya indirir.
// Toplamak yerine ortalama almak, içinde bulunulan ay gibi yarım ayları karşılaştırılabilir tutar.
export function monthlyAverages(daily: Production[]): Production[] {
  const groups = new Map<string, Production[]>()
  for (const p of daily) {
    const key = `${p.date.slice(0, 7)}-01`
    const g = groups.get(key)
    if (g) g.push(p)
    else groups.set(key, [p])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, g]) => ({
      date,
      oilBbl: round(g.reduce((s, p) => s + p.oilBbl, 0) / g.length),
      gasMcf: round(g.reduce((s, p) => s + p.gasMcf, 0) / g.length),
      waterBbl: round(g.reduce((s, p) => s + p.waterBbl, 0) / g.length),
    }))
}

export function lastNDaysIso(latestIso: string, days: number): string {
  return new Date(isoToMs(latestIso) - (days - 1) * DAY_MS).toISOString().slice(0, 10)
}
