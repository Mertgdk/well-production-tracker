import type { LoginResponse, Role } from '../api/types'

export interface Session {
  token: string
  username: string
  role: Role
  userId: number
  expiresAt: string
}

const KEY = 'wt.session'

// JWT içeriğinden "sub" alanını (kullanıcı id) okur. İmzayı burası değil, API doğrular.
export function userIdFromToken(token: string): number {
  const payload = token.split('.')[1]
  if (!payload) return 0
  const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '='))
  return Number(JSON.parse(json).sub) || 0
}

export function toSession(res: LoginResponse): Session {
  return { token: res.token, username: res.username, role: res.role, userId: userIdFromToken(res.token), expiresAt: res.expiresAt }
}

export function isExpired(s: Session, now = Date.now()): boolean {
  return new Date(s.expiresAt).getTime() <= now
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Session
    return isExpired(s) ? null : s
  } catch {
    return null
  }
}

export function saveSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch {
    // depolama kullanılamıyor (gizli mod): oturum yalnızca bellekte yaşar
  }
}
