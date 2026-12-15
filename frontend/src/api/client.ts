import axios from 'axios'
import type {
  Anomaly, Dashboard, Equipment, Field, LoginResponse, Maintenance, MaintenanceCreate,
  MaintenanceStatus, Paged, Production, RoutePlan, User, Well, WellForecast, WellUpsert,
} from './types'

// Göreli adres: hem Vite (geliştirme) hem nginx (Docker) /api isteklerini backend'e yönlendirir.
export const http = axios.create({ baseURL: '/api' })

let onUnauthorized: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

export function setAuthToken(token: string | null) {
  if (token) http.defaults.headers.common.Authorization = `Bearer ${token}`
  else delete http.defaults.headers.common.Authorization
}

http.interceptors.response.use(
  (res) => res,
  (err) => {
    const isLogin = String(err.config?.url ?? '').includes('/auth/login')
    if (err.response?.status === 401 && !isLogin) onUnauthorized?.()
    return Promise.reject(err)
  },
)

export const api = {
  login: (username: string, password: string) =>
    http.post<LoginResponse>('/auth/login', { username, password }).then((r) => r.data),

  dashboard: () => http.get<Dashboard>('/dashboard').then((r) => r.data),
  fields: () => http.get<Field[]>('/fields').then((r) => r.data),
  users: (role?: string) => http.get<User[]>('/users', { params: { role } }).then((r) => r.data),

  wells: () => http.get<Well[]>('/wells').then((r) => r.data),
  well: (id: number) => http.get<Well>(`/wells/${id}`).then((r) => r.data),
  createWell: (body: WellUpsert) => http.post<Well>('/wells', body).then((r) => r.data),
  updateWell: (id: number, body: WellUpsert) => http.put(`/wells/${id}`, body),
  deleteWell: (id: number) => http.delete(`/wells/${id}`),
  equipment: (id: number) => http.get<Equipment[]>(`/wells/${id}/equipment`).then((r) => r.data),
  forecast: (id: number, months = 12) =>
    http.get<WellForecast>(`/wells/${id}/forecast`, { params: { months } }).then((r) => r.data),
  anomalies: (id: number, lookbackDays = 365) =>
    http.get<Anomaly[]>(`/wells/${id}/anomalies`, { params: { lookbackDays } }).then((r) => r.data),

  production: (params: { wellId: number; from?: string; to?: string; page?: number; pageSize?: number; desc?: boolean }) =>
    http.get<Paged<Production>>('/production', { params }).then((r) => r.data),
  totals: (params: { granularity: 'day' | 'month'; from?: string; fieldId?: number | null }) =>
    http.get<Production[]>('/production/totals', { params }).then((r) => r.data),

  maintenance: (params: { status?: MaintenanceStatus | null; wellId?: number; page?: number; pageSize?: number }) =>
    http.get<Paged<Maintenance>>('/maintenance', { params }).then((r) => r.data),
  createMaintenance: (body: MaintenanceCreate) => http.post<{ id: number }>('/maintenance', body).then((r) => r.data),
  updateMaintenanceStatus: (id: number, status: MaintenanceStatus, assignedToUserId?: number | null) =>
    http.put(`/maintenance/${id}/status`, { status, assignedToUserId }),
  scanAnomalies: () =>
    http.post<{ created: number; ids: number[] }>('/maintenance/scan-anomalies').then((r) => r.data),
  route: (startWellId?: number | null) =>
    http.get<RoutePlan>('/maintenance/route', { params: { startWellId } }).then((r) => r.data),

  monthlyReport: (year: number, month: number) =>
    http.get<Blob>('/reports/monthly', { params: { year, month }, responseType: 'blob' }).then((r) => r.data),
}
