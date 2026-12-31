import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, getDashboardPath, useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import HealthPage from '@/pages/HealthPage';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import AdminDashboard from '@/pages/AdminDashboard';
import AdminProjectsPage from '@/pages/AdminProjectsPage';
import AdminProjectDetailPage from '@/pages/AdminProjectDetailPage';
import AdminWorkersPage from '@/pages/AdminWorkersPage';
import AdminWorkerDetailPage from '@/pages/AdminWorkerDetailPage';
import AdminUsersPage from '@/pages/AdminUsersPage';
import AttendanceManagePage from '@/pages/AttendanceManagePage';
import TasksManagePage from '@/pages/TasksManagePage';
import InventoryPage from '@/pages/InventoryPage';
import ProgressPage from '@/pages/ProgressPage';
import SafetyPage from '@/pages/SafetyPage';
import ProblemsManagePage from '@/pages/ProblemsManagePage';
import LeaveRequestsPage from '@/pages/LeaveRequestsPage';
import ReportsPage from '@/pages/ReportsPage';
import AdminAiAssistantPage from '@/pages/AdminAiAssistantPage';
import AdminPayrollPage from '@/pages/AdminPayrollPage';
import AdminPayrollDetailPage from '@/pages/AdminPayrollDetailPage';
import AdminAdvancesPage from '@/pages/AdminAdvancesPage';
import SiteManagerDashboard from '@/pages/SiteManagerDashboard';
import ManagerSitesPage from '@/pages/ManagerSitesPage';
import ManagerWorkersPage from '@/pages/ManagerWorkersPage';
import WorkerDashboard from '@/pages/WorkerDashboard';
import WorkerProfilePage from '@/pages/WorkerProfilePage';
import WorkerAttendancePage from '@/pages/WorkerAttendancePage';
import WorkerTasksPage from '@/pages/WorkerTasksPage';
import WorkerProblemsPage from '@/pages/WorkerProblemsPage';
import WorkerLeavePage from '@/pages/WorkerLeavePage';
import WorkerPaySlipsPage from '@/pages/WorkerPaySlipsPage';
import WorkerAdvancesPage from '@/pages/WorkerAdvancesPage';
import NotFoundPage from '@/pages/NotFoundPage';

function HomeRedirect() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
          Loading ShramSetu...
        </div>
      </main>
    );
  }

  return <Navigate to={user ? getDashboardPath(user.role) : '/login'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/projects"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminProjectsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/projects/:id"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminProjectDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/workers"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminWorkersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/workers/:id"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminWorkerDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/attendance"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AttendanceManagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/tasks"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <TasksManagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/inventory"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <InventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/progress"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <ProgressPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/safety"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <SafetyPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/problems"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <ProblemsManagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/leaves"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <LeaveRequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/ai"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminAiAssistantPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/payroll"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminPayrollPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/payroll/advances"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminAdvancesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/payroll/:id"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminPayrollDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['company_admin']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <SiteManagerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/sites"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <ManagerSitesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/workers"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <ManagerWorkersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/attendance"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <AttendanceManagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/tasks"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <TasksManagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/inventory"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <InventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/progress"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <ProgressPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/safety"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <SafetyPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/problems"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <ProblemsManagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/leaves"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <LeaveRequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/reports"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manager/ai"
            element={
              <ProtectedRoute allowedRoles={['site_manager']}>
                <AdminAiAssistantPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker"
            element={
              <ProtectedRoute allowedRoles={['worker']}>
                <WorkerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/attendance"
            element={
              <ProtectedRoute allowedRoles={['worker']}>
                <WorkerAttendancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/tasks"
            element={
              <ProtectedRoute allowedRoles={['worker']}>
                <WorkerTasksPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/problems"
            element={
              <ProtectedRoute allowedRoles={['worker']}>
                <WorkerProblemsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/leaves"
            element={
              <ProtectedRoute allowedRoles={['worker']}>
                <WorkerLeavePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/advances"
            element={
              <ProtectedRoute allowedRoles={['worker']}>
                <WorkerAdvancesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/slips"
            element={
              <ProtectedRoute allowedRoles={['worker']}>
                <WorkerPaySlipsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/worker/profile"
            element={
              <ProtectedRoute allowedRoles={['worker']}>
                <WorkerProfilePage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
