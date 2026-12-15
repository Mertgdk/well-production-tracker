import type { MaintenanceSource, MaintenanceStatus, Priority, Role, WellStatus } from '../api/types'

const numberFormats = new Map<number, Intl.NumberFormat>()

export function fmtNumber(value: number | null | undefined, digits = 0): string {
  if (value == null || Number.isNaN(value)) return '-'
  let f = numberFormats.get(digits)
  if (!f) {
    f = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    numberFormats.set(digits, f)
  }
  return f.format(value)
}

export function fmtPct(value: number | null | undefined, digits = 1): string {
  if (value == null) return '-'
  const sign = value > 0 ? '+' : ''
  return `${sign}${fmtNumber(value, digits)}%`
}

// API tarihleri ISO "yyyy-MM-dd" (DateOnly) biçimindedir. Parçalar doğrudan okunur; böylece saat dilimi günü kaydıramaz.
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '-'
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}.${m}.${y}`
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })
}

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
export const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']

export function fmtMonth(isoOrMs: string | number): string {
  const d = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(`${isoOrMs.slice(0, 10)}T00:00:00Z`)
  return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`
}

export function fmtDayFromMs(ms: number): string {
  return fmtDate(new Date(ms).toISOString())
}

export const PRIORITY_LABEL: Record<Priority, string> = { Low: 'Düşük', Medium: 'Orta', High: 'Yüksek', Critical: 'Kritik' }
export const PRIORITY_COLOR: Record<Priority, string> = { Low: 'gray', Medium: 'blue', High: 'orange', Critical: 'red' }
export const PRIORITIES: Priority[] = ['Critical', 'High', 'Medium', 'Low']

export const STATUS_LABEL: Record<MaintenanceStatus, string> = { Open: 'Açık', InProgress: 'Devam ediyor', Done: 'Tamamlandı' }
export const STATUS_COLOR: Record<MaintenanceStatus, string> = { Open: 'yellow', InProgress: 'blue', Done: 'teal' }

export const SOURCE_LABEL: Record<MaintenanceSource, string> = { Manual: 'Manuel', Anomaly: 'Anomali' }
export const ROLE_LABEL: Record<Role, string> = { Admin: 'Yönetici', Engineer: 'Mühendis', Technician: 'Teknisyen' }
export const WELL_STATUS_LABEL: Record<WellStatus, string> = { Active: 'Aktif', ShutIn: 'Kapalı' }
