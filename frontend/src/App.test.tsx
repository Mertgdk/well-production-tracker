import { screen } from '@testing-library/react'
import { AxiosError, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import { http } from './api/client'
import App from './App'
import { saveSession } from './auth/session'
import { renderWithProviders } from './test/render'

const originalAdapter = http.defaults.adapter

describe('App routing and auth', () => {
  afterEach(() => {
    http.defaults.adapter = originalAdapter
  })

  it('redirects to the login page when there is no session', async () => {
    renderWithProviders(<App />, { route: '/maintenance' })
    expect(await screen.findByRole('button', { name: 'Giriş yap' })).toBeInTheDocument()
  })

  it('logs out automatically when the API answers 401', async () => {
    saveSession({ token: 'expired-token', username: 'engineer', role: 'Engineer', userId: 2, expiresAt: '2099-01-01T00:00:00Z' })
    // Her istek taşıma katmanında 401 ile düşer; böylece gerçek yanıt interceptor'ı çalışır.
    const reject401: AxiosAdapter = (config) => Promise.reject(
      new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null,
        { status: 401, statusText: 'Unauthorized', data: '', headers: {}, config }))
    http.defaults.adapter = reject401

    renderWithProviders(<App />, { route: '/' })

    // genel bakış sayfası tembel yüklenir (lazy), parçanın yüklenmesi için süre tanı
    expect(await screen.findByRole('button', { name: 'Giriş yap' }, { timeout: 10_000 })).toBeInTheDocument()
    expect(localStorage.getItem('wt.session')).toBeNull()
  })
})
