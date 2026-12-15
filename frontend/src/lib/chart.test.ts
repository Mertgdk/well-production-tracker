import { describe, expect, it } from 'vitest'
import type { DeclineFit } from '../api/types'
import { buildWellChartRows, fittedRate, isoToMs, lastNDaysIso, monthlyAverages } from './chart'

const fit: DeclineFit = { qi: 500, dailyDecline: 0.001, annualDecline: 0.306, rSquared: 0.95, startDate: '2026-01-01' }
const prod = (date: string, oil: number) => ({ date, oilBbl: oil, gasMcf: oil, waterBbl: oil / 2 })

describe('chart helpers', () => {
  it('evaluates the Arps exponential curve', () => {
    expect(fittedRate(fit, '2026-01-01')).toBeCloseTo(500)
    expect(fittedRate(fit, '2026-01-11')).toBeCloseTo(500 * Math.exp(-0.01))
  })

  it('merges actual, fitted, anomaly and forecast rows in time order', () => {
    const rows = buildWellChartRows(
      [prod('2026-01-02', 480), prod('2026-01-01', 510)],
      fit,
      [{ month: '2026-02-01', oilBbl: 14000, avgRateBblPerDay: 470 }],
      [{ date: '2026-01-02', value: 480, mean: 600, std: 20, z: -6 }],
    )

    expect(rows.map((r) => r.t)).toEqual([isoToMs('2026-01-01'), isoToMs('2026-01-02'), isoToMs('2026-02-15')])
    expect(rows[0]).toMatchObject({ actual: 510, fitted: 500 })
    expect(rows[0].anomaly).toBeUndefined()
    expect(rows[1].anomaly).toBe(480)
    // köprü: tahmin çizgisi son oturtulan değerden başlar
    expect(rows[1].forecast).toBe(rows[1].fitted)
    expect(rows[2]).toEqual({ t: isoToMs('2026-02-15'), forecast: 470 })
  })

  it('returns only actual values when there is no fit', () => {
    const rows = buildWellChartRows([prod('2026-01-01', 100)], null, [], [])
    expect(rows).toEqual([{ t: isoToMs('2026-01-01'), actual: 100, fitted: undefined, anomaly: undefined }])
  })

  it('averages daily totals per month (partial months stay comparable)', () => {
    const out = monthlyAverages([prod('2026-01-30', 100), prod('2026-01-31', 200), prod('2026-02-01', 90)])
    expect(out).toEqual([
      { date: '2026-01-01', oilBbl: 150, gasMcf: 150, waterBbl: 75 },
      { date: '2026-02-01', oilBbl: 90, gasMcf: 90, waterBbl: 45 },
    ])
  })

  it('computes the first day of an N-day window', () => {
    expect(lastNDaysIso('2026-03-10', 10)).toBe('2026-03-01')
    expect(lastNDaysIso('2026-03-01', 1)).toBe('2026-03-01')
  })
})
