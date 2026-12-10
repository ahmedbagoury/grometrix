import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { SessionProvider, useSession } from '@/app/session'
import { ToastProvider } from '@/components/ui/Toast'
import { AppShell } from '@/layout/AppShell'
import { adminNav, clientNav } from '@/layout/nav'
import { LoginPage } from '@/features/shared/LoginPage'
import { LoadingBlock } from '@/components/ui/States'
const ScanPage = lazy(() => import('@/features/scan/ScanPage').then((m) => ({ default: m.ScanPage })))
const SharedReportPage = lazy(
  () => import('@/features/scan/SharedReportPage').then((module) => ({ default: module.SharedReportPage })),
)
const ScanReportPage = lazy(() => import('@/features/scan/ScanReportPage').then((m) => ({ default: m.ScanReportPage })))
const AdminOverview = lazy(() => import('@/features/admin/AdminOverview').then((m) => ({ default: m.AdminOverview })))
const AdminClients = lazy(() => import('@/features/admin/AdminClients').then((m) => ({ default: m.AdminClients })))
const AdminBusinesses = lazy(() => import('@/features/admin/AdminBusinesses').then((m) => ({ default: m.AdminBusinesses })))
const AdminBusinessDetail = lazy(() => import('@/features/admin/AdminBusinessDetail').then((m) => ({ default: m.AdminBusinessDetail })))
const AdminAudits = lazy(() => import('@/features/admin/AdminAudits').then((m) => ({ default: m.AdminAudits })))
const AdminAuditDetail = lazy(() => import('@/features/admin/AdminAuditDetail').then((m) => ({ default: m.AdminAuditDetail })))
const AdminActionPlans = lazy(() => import('@/features/admin/AdminActionPlans').then((m) => ({ default: m.AdminActionPlans })))
const AdminReports = lazy(() => import('@/features/admin/AdminReports').then((m) => ({ default: m.AdminReports })))
const AdminActivity = lazy(() => import('@/features/admin/AdminActivity').then((m) => ({ default: m.AdminActivity })))
const AdminSettings = lazy(() => import('@/features/admin/AdminSettings').then((m) => ({ default: m.AdminSettings })))
const ClientOverview = lazy(() => import('@/features/client/ClientOverview').then((m) => ({ default: m.ClientOverview })))
const ClientProfile = lazy(() => import('@/features/client/ClientProfile').then((m) => ({ default: m.ClientProfile })))
const ClientAudits = lazy(() => import('@/features/client/ClientAudits').then((m) => ({ default: m.ClientAudits })))
const ClientAuditDetail = lazy(() => import('@/features/client/ClientAuditDetail').then((m) => ({ default: m.ClientAuditDetail })))
const ClientRecommendations = lazy(() => import('@/features/client/ClientRecommendations').then((m) => ({ default: m.ClientRecommendations })))
const ClientActionPlan = lazy(() => import('@/features/client/ClientActionPlan').then((m) => ({ default: m.ClientActionPlan })))
const ClientCompetitors = lazy(() => import('@/features/client/ClientCompetitors').then((m) => ({ default: m.ClientCompetitors })))
const ClientDocuments = lazy(() => import('@/features/client/ClientDocuments').then((m) => ({ default: m.ClientDocuments })))
const ClientMessages = lazy(() => import('@/features/client/ClientMessages').then((m) => ({ default: m.ClientMessages })))
const ClientReports = lazy(() => import('@/features/client/ClientReports').then((m) => ({ default: m.ClientReports })))

function AdminArea() {
  return (
    <AppShell nav={adminNav} title="Consultant workspace">
      <Suspense fallback={<LoadingBlock rows={5} />}>
        <Outlet />
      </Suspense>
    </AppShell>
  )
}

function ClientArea() {
  return (
    <AppShell nav={clientNav} title="Client workspace">
      <Suspense fallback={<LoadingBlock rows={5} />}>
        <Outlet />
      </Suspense>
    </AppShell>
  )
}

function RequireRole({ role }: { role: 'admin' | 'client' }) {
  const { user, loading } = useSession()
  if (loading) return <LoadingBlock />
  if (!user) return <Navigate to="/" replace />
  if (user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/workspace'} replace />
  return <Outlet />
}

function Root() {
  const { user, loading } = useSession()
  if (loading) return <LoadingBlock />
  if (!user) return <LoginPage />
  // The front door is one field: paste a website and read the report.
  return <Navigate to={user.role === 'admin' ? '/scan' : '/workspace'} replace />
}

export default function App() {
  return (
    <SessionProvider>
      <ToastProvider>
        <HashRouter>
          <Routes>
            <Route path="/" element={<Root />} />
            {/* The client's link. Public on purpose: no session, no navigation. */}
            <Route
              path="/r/:slug"
              element={
                <Suspense fallback={<LoadingBlock rows={6} />}>
                  <SharedReportPage />
                </Suspense>
              }
            />
            <Route element={<RequireRole role="admin" />}>
              <Route
                path="/scan"
                element={
                  <Suspense fallback={<LoadingBlock rows={4} />}>
                    <ScanPage />
                  </Suspense>
                }
              />
              <Route
                path="/scan/:scanId"
                element={
                  <Suspense fallback={<LoadingBlock rows={6} />}>
                    <ScanReportPage />
                  </Suspense>
                }
              />
              <Route path="/admin" element={<AdminArea />}>
                <Route index element={<AdminOverview />} />
                <Route path="clients" element={<AdminClients />} />
                <Route path="businesses" element={<AdminBusinesses />} />
                <Route path="businesses/:businessId" element={<AdminBusinessDetail />} />
                <Route path="audits" element={<AdminAudits />} />
                <Route path="audits/:auditId" element={<AdminAuditDetail />} />
                <Route path="action-plans" element={<AdminActionPlans />} />
                <Route path="reports" element={<AdminReports />} />
                <Route path="activity" element={<AdminActivity />} />
                <Route path="settings" element={<AdminSettings />} />
              </Route>
            </Route>
            <Route element={<RequireRole role="client" />}>
              <Route path="/workspace" element={<ClientArea />}>
                <Route index element={<ClientOverview />} />
                <Route path="profile" element={<ClientProfile />} />
                <Route path="audits" element={<ClientAudits />} />
                <Route path="audits/:auditId" element={<ClientAuditDetail />} />
                <Route path="recommendations" element={<ClientRecommendations />} />
                <Route path="action-plan" element={<ClientActionPlan />} />
                <Route path="competitors" element={<ClientCompetitors />} />
                <Route path="documents" element={<ClientDocuments />} />
                <Route path="messages" element={<ClientMessages />} />
                <Route path="reports" element={<ClientReports />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </HashRouter>
      </ToastProvider>
    </SessionProvider>
  )
}
