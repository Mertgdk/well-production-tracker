import { describe, expect, it } from 'vitest'
import { fmtDate, fmtMonth, fmtNumber, fmtPct } from './format'

describe('format', () => {
  it('formats numbers with Turkish separators', () => {
    expect(fmtNumber(12345.678, 1)).toBe('12.345,7')
    expect(fmtNumber(0)).toBe('0')
    expect(fmtNumber(null)).toBe('-')
    expect(fmtNumber(Number.NaN)).toBe('-')
  })

  it('formats signed percentages', () => {
    expect(fmtPct(4.25)).toBe('+4,3%')
    expect(fmtPct(-4)).toBe('-4,0%')
    expect(fmtPct(null)).toBe('-')
  })

  it('formats ISO dates without time zone shifts', () => {
    expect(fmtDate('2026-01-01')).toBe('01.01.2026')
    expect(fmtDate('2026-12-31T23:59:59Z')).toBe('31.12.2026')
    expect(fmtDate(null)).toBe('-')
  })

  it('formats months from ISO strings and UTC milliseconds', () => {
    expect(fmtMonth('2026-02-01')).toBe('Şub 26')
    expect(fmtMonth(Date.UTC(2025, 11, 15))).toBe('Ara 25')
  })
})
