import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth, ROLE_HOME } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { SupervisorDashboard } from './pages/supervisor/SupervisorDashboard';
import { ContractorDashboard } from './pages/contractor/ContractorDashboard';
import { WorkerDashboard } from './pages/worker/WorkerDashboard';
import { CampusHome } from './pages/campus/CampusHome';
import { CampusScan } from './pages/campus/CampusScan';
import { CampusReport } from './pages/campus/CampusReport';
import { CampusTrack } from './pages/campus/CampusTrack';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminResources } from './pages/admin/AdminResources';
import { AdminSchedules } from './pages/admin/AdminSchedules';
import { AdminUsers } from './pages/admin/AdminUsers';
import { AdminComplaints } from './pages/admin/AdminComplaints';
import { AdminReports } from './pages/admin/AdminReports';
import { AdminAuditTrail } from './pages/admin/AdminAuditTrail';
import { AdminSettings } from './pages/AdminSettings';

function ProtectedRoute({ allowedRoles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role] || '/'} replace />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user } = useAuth();
  if (user) return <Navigate to={ROLE_HOME[user.role] || '/'} replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />

            {/* Admin */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/zones"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminResources />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/schedules"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminSchedules />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminUsers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/complaints"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminComplaints />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/reports"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminReports />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminAuditTrail />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/settings"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminSettings />
                </ProtectedRoute>
              }
            />

            {/* Supervisor */}
            <Route
              path="/supervisor"
              element={
                <ProtectedRoute allowedRoles={['Supervisor']}>
                  <SupervisorDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/supervisor/tasks"
              element={
                <ProtectedRoute allowedRoles={['Supervisor']}>
                  <SupervisorDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/supervisor/complaints"
              element={
                <ProtectedRoute allowedRoles={['Supervisor']}>
                  <SupervisorDashboard />
                </ProtectedRoute>
              }
            />

            {/* Contractor */}
            <Route
              path="/contractor"
              element={
                <ProtectedRoute allowedRoles={['Contractor']}>
                  <ContractorDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/contractor/tasks"
              element={
                <ProtectedRoute allowedRoles={['Contractor']}>
                  <ContractorDashboard />
                </ProtectedRoute>
              }
            />

            {/* Worker */}
            <Route
              path="/worker"
              element={
                <ProtectedRoute allowedRoles={['Worker']}>
                  <WorkerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/worker/zones"
              element={
                <ProtectedRoute allowedRoles={['Worker']}>
                  <WorkerDashboard />
                </ProtectedRoute>
              }
            />

            {/* Campus (Student / Faculty / Staff) */}
            <Route
              path="/campus"
              element={
                <ProtectedRoute allowedRoles={['Campus']}>
                  <CampusHome />
                </ProtectedRoute>
              }
            />
            <Route
              path="/campus/scan"
              element={
                <ProtectedRoute allowedRoles={['Campus']}>
                  <CampusScan />
                </ProtectedRoute>
              }
            />
            <Route
              path="/campus/report"
              element={
                <ProtectedRoute allowedRoles={['Campus']}>
                  <CampusReport />
                </ProtectedRoute>
              }
            />
            <Route
              path="/campus/complaints"
              element={
                <ProtectedRoute allowedRoles={['Campus']}>
                  <CampusTrack />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
