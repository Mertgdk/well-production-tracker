import { describe, expect, it } from 'vitest'
import { isExpired, loadSession, saveSession, toSession, userIdFromToken } from './session'

const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const token = (payload: object) => `${b64url({ alg: 'HS256' })}.${b64url(payload)}.sig`

describe('session', () => {
  it('reads the user id from the JWT sub claim', () => {
    expect(userIdFromToken(token({ sub: '7', role: 'Engineer' }))).toBe(7)
    expect(userIdFromToken('garbage')).toBe(0)
  })

  it('builds a session from the login response', () => {
    const s = toSession({ token: token({ sub: '3' }), username: 'tech', role: 'Technician', expiresAt: '2099-01-01T00:00:00Z' })
    expect(s).toMatchObject({ username: 'tech', role: 'Technician', userId: 3 })
  })

  it('persists and drops expired sessions', () => {
    const valid = toSession({ token: token({ sub: '1' }), username: 'admin', role: 'Admin', expiresAt: '2099-01-01T00:00:00Z' })
    saveSession(valid)
    expect(loadSession()).toEqual(valid)

    saveSession({ ...valid, expiresAt: '2000-01-01T00:00:00Z' })
    expect(loadSession()).toBeNull()

    saveSession(null)
    expect(loadSession()).toBeNull()
  })

  it('detects expiry against a given clock', () => {
    const s = toSession({ token: token({ sub: '1' }), username: 'a', role: 'Admin', expiresAt: '2026-01-01T00:00:00Z' })
    expect(isExpired(s, Date.parse('2025-12-31T23:59:59Z'))).toBe(false)
    expect(isExpired(s, Date.parse('2026-01-01T00:00:00Z'))).toBe(true)
  })

  it('survives corrupt storage', () => {
    localStorage.setItem('wt.session', '{not json')
    expect(loadSession()).toBeNull()
  })
})
