export type Role = 'Admin' | 'Engineer' | 'Technician'
export type WellStatus = 'Active' | 'ShutIn'
export type Priority = 'Low' | 'Medium' | 'High' | 'Critical'
export type MaintenanceStatus = 'Open' | 'InProgress' | 'Done'
export type MaintenanceSource = 'Manual' | 'Anomaly'

export interface LoginResponse {
  token: string
  expiresAt: string
  username: string
  role: Role
}

export interface Paged<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
}

export interface Field {
  id: number
  name: string
  region: string
  wellCount: number
}

export interface Well {
  id: number
  name: string
  fieldId: number
  fieldName: string
  latitude: number
  longitude: number
  spudDate: string
  status: WellStatus
}

export interface WellUpsert {
  name: string
  fieldId: number
  latitude: number
  longitude: number
  spudDate: string
  status: WellStatus
}

export interface Equipment {
  id: number
  type: string
  serialNo: string
  installedAt: string
}

export interface Production {
  date: string
  oilBbl: number
  gasMcf: number
  waterBbl: number
}

export interface DeclineFit {
  qi: number
  dailyDecline: number
  annualDecline: number
  rSquared: number
  startDate: string
}

export interface ForecastPoint {
  month: string
  oilBbl: number
  avgRateBblPerDay: number
}

export interface WellForecast {
  wellId: number
  fit: DeclineFit
  points: ForecastPoint[]
}

export interface Anomaly {
  date: string
  value: number
  mean: number
  std: number
  z: number
}

export interface Maintenance {
  id: number
  wellId: number
  wellName: string
  title: string
  description: string | null
  status: MaintenanceStatus
  priority: Priority
  source: MaintenanceSource
  createdAt: string
  completedAt: string | null
  assignedToUserId: number | null
  assignedTo: string | null
}

export interface MaintenanceCreate {
  wellId: number
  title: string
  description?: string
  priority: Priority
  equipmentId?: number | null
}

export interface RouteStop {
  requestId: number
  wellId: number
  priority: Priority
  legKm: number
  path: number[]
}

export interface RoutePlan {
  startWellId: number
  stops: RouteStop[]
  totalKm: number
  unreachableRequestIds: number[]
}

export interface Dashboard {
  latestDate: string | null
  oilBbl: number
  gasMcf: number
  waterBbl: number
  oilChangePct: number | null
  wellCount: number
  activeWellCount: number
  openRequests: number
  criticalRequests: number
  anomalyRequests: number
}

export interface User {
  id: number
  username: string
  role: Role
}
