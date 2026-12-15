import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useAuth } from './auth/AuthContext'
import { AppLayout } from './components/AppLayout'
import { LoadingBlock } from './components/common'
import { LoginPage } from './pages/LoginPage'

// Sayfalar gerektiğinde yüklenir; böylece giriş ekranı grafik ve harita kütüphanelerini indirmez.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const WellsPage = lazy(() => import('./pages/WellsPage').then((m) => ({ default: m.WellsPage })))
const WellDetailPage = lazy(() => import('./pages/WellDetailPage').then((m) => ({ default: m.WellDetailPage })))
const MaintenancePage = lazy(() => import('./pages/MaintenancePage').then((m) => ({ default: m.MaintenancePage })))

function RequireAuth({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const location = useLocation()
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

const page = (el: ReactNode) => <Suspense fallback={<LoadingBlock h={400} />}>{el}</Suspense>

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route index element={page(<DashboardPage />)} />
        <Route path="wells" element={page(<WellsPage />)} />
        <Route path="wells/:id" element={page(<WellDetailPage />)} />
        <Route path="maintenance" element={page(<MaintenancePage />)} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
