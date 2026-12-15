import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, http } from '../api/client'
import { renderWithProviders } from '../test/render'
import { LoginPage } from './LoginPage'

const fakeToken = `${btoa('{}')}.${btoa(JSON.stringify({ sub: '2' }))}.sig`

function renderLogin() {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<div>dashboard</div>} />
    </Routes>,
    { route: '/login' },
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    delete http.defaults.headers.common.Authorization
  })

  it('logs in, stores the token and redirects', async () => {
    const login = vi.spyOn(api, 'login').mockResolvedValue({ token: fakeToken, username: 'engineer', role: 'Engineer', expiresAt: '2099-01-01T00:00:00Z' })
    renderLogin()

    await userEvent.type(screen.getByLabelText('Kullanıcı adı'), 'engineer')
    await userEvent.type(screen.getByLabelText('Şifre'), 'Engineer123!')
    await userEvent.click(screen.getByRole('button', { name: 'Giriş yap' }))

    expect(await screen.findByText('dashboard')).toBeInTheDocument()
    expect(login).toHaveBeenCalledWith('engineer', 'Engineer123!')
    expect(http.defaults.headers.common.Authorization).toBe(`Bearer ${fakeToken}`)
    expect(JSON.parse(localStorage.getItem('wt.session')!)).toMatchObject({ username: 'engineer', userId: 2 })
  })

  it('shows a clear message on wrong credentials', async () => {
    const response = { status: 401, data: '', statusText: '', headers: {}, config: { headers: new AxiosHeaders() } } as AxiosResponse
    vi.spyOn(api, 'login').mockRejectedValue(new AxiosError('401', 'ERR', undefined, undefined, response))
    renderLogin()

    await userEvent.type(screen.getByLabelText('Kullanıcı adı'), 'engineer')
    await userEvent.type(screen.getByLabelText('Şifre'), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Giriş yap' }))

    expect(await screen.findByText('Kullanıcı adı veya şifre hatalı.')).toBeInTheDocument()
    expect(localStorage.getItem('wt.session')).toBeNull()
  })

  it('validates empty fields without calling the API', async () => {
    const login = vi.spyOn(api, 'login')
    renderLogin()

    await userEvent.click(screen.getByRole('button', { name: 'Giriş yap' }))

    expect(screen.getByText('Kullanıcı adı ve şifre gerekli.')).toBeInTheDocument()
    expect(login).not.toHaveBeenCalled()
  })

  it('demo buttons log in with the seeded accounts', async () => {
    const login = vi.spyOn(api, 'login').mockResolvedValue({ token: fakeToken, username: 'tech', role: 'Technician', expiresAt: '2099-01-01T00:00:00Z' })
    renderLogin()

    await userEvent.click(screen.getByRole('button', { name: 'Teknisyen' }))

    await waitFor(() => expect(login).toHaveBeenCalledWith('tech', 'Tech123!'))
    expect(await screen.findByText('dashboard')).toBeInTheDocument()
  })
})
