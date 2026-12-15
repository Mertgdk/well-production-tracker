import axios from 'axios'

interface ProblemDetails {
  title?: string
  detail?: string
  errors?: Record<string, string[]>
}

// Fırlatılan her değeri (ProblemDetails içeren axios hatası, ağ hatası, düz Error) okunabilir tek bir satıra çevirir.
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status
    const data = err.response?.data as ProblemDetails | string | undefined

    if (data && typeof data === 'object' && !(data instanceof Blob)) {
      if (data.errors) return Object.values(data.errors).flat().join(' ')
      if (data.detail) return data.detail
    }
    if (typeof data === 'string' && data.trim()) return data
    if (!err.response) return 'Sunucuya ulaşılamadı. API çalışıyor mu?'
    if (status === 401) return 'Oturum süresi doldu, lütfen tekrar giriş yapın.'
    if (status === 403) return 'Bu işlem için yetkiniz yok.'
    if (status === 404) return 'Kayıt bulunamadı.'
    if (data && typeof data === 'object' && 'title' in data && data.title) return data.title
    return `İstek başarısız (HTTP ${status}).`
  }
  if (err instanceof Error) return err.message
  return 'Beklenmeyen bir hata oluştu.'
}
