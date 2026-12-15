import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setAuthToken, setUnauthorizedHandler } from '../api/client'
import type { Role } from '../api/types'
import { loadSession, saveSession, toSession, type Session } from './session'

interface AuthValue {
  session: Session | null
  login: (username: string, password: string) => Promise<void>
  logout: () => void
  hasRole: (...roles: Role[]) => boolean
}

const AuthContext = createContext<AuthValue | null>(null)

function initialSession() {
  const s = loadSession()
  setAuthToken(s?.token ?? null) // alt bileşenlerin effect'leri istek atmadan önce ayarlanır
  return s
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(initialSession)

  const logout = useCallback(() => {
    setAuthToken(null)
    saveSession(null)
    setSession(null)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const s = toSession(await api.login(username, password))
    setAuthToken(s.token)
    saveSession(s)
    setSession(s)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const value = useMemo<AuthValue>(() => ({
    session,
    login,
    logout,
    hasRole: (...roles) => !!session && roles.includes(session.role),
  }), [session, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
