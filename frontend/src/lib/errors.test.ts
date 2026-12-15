import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'
import { getErrorMessage } from './errors'

function axiosError(status?: number, data?: unknown) {
  const response = status
    ? ({ status, data, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } } as AxiosResponse)
    : undefined
  return new AxiosError('failed', 'ERR', undefined, undefined, response)
}

describe('getErrorMessage', () => {
  it('joins ASP.NET validation errors', () => {
    const err = axiosError(400, { title: 'One or more validation errors occurred.', errors: { Title: ['Title is required.'], Priority: ['Invalid.'] } })
    expect(getErrorMessage(err)).toBe('Title is required. Invalid.')
  })

  it('uses ProblemDetails detail', () => {
    expect(getErrorMessage(axiosError(409, { title: 'Conflict', detail: 'A well with this name already exists.' })))
      .toBe('A well with this name already exists.')
  })

  it('maps bare status codes to Turkish messages', () => {
    expect(getErrorMessage(axiosError(403))).toBe('Bu işlem için yetkiniz yok.')
    expect(getErrorMessage(axiosError(404))).toBe('Kayıt bulunamadı.')
    expect(getErrorMessage(axiosError(500))).toBe('İstek başarısız (HTTP 500).')
  })

  it('reports network errors', () => {
    expect(getErrorMessage(axiosError())).toMatch(/Sunucuya ulaşılamadı/)
  })

  it('handles blob bodies (file downloads) by status', () => {
    expect(getErrorMessage(axiosError(400, new Blob(['x'])))).toBe('İstek başarısız (HTTP 400).')
  })

  it('handles plain errors and unknown values', () => {
    expect(getErrorMessage(new Error('boom'))).toBe('boom')
    expect(getErrorMessage(42)).toBe('Beklenmeyen bir hata oluştu.')
  })
})
