import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth, ROLE_HOME } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { SkeletonLoader } from './components/ui';

const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const AdminResources = lazy(() => import('./pages/admin/AdminResources').then((m) => ({ default: m.AdminResources })));
const AdminSchedules = lazy(() => import('./pages/admin/AdminSchedules').then((m) => ({ default: m.AdminSchedules })));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers').then((m) => ({ default: m.AdminUsers })));
const AdminComplaints = lazy(() => import('./pages/admin/AdminComplaints').then((m) => ({ default: m.AdminComplaints })));
const AdminReports = lazy(() => import('./pages/admin/AdminReports').then((m) => ({ default: m.AdminReports })));
const AdminAuditTrail = lazy(() => import('./pages/admin/AdminAuditTrail').then((m) => ({ default: m.AdminAuditTrail })));
const AdminSettings = lazy(() => import('./pages/AdminSettings').then((m) => ({ default: m.AdminSettings })));
const SupervisorDashboard = lazy(() => import('./pages/supervisor/SupervisorDashboard').then((m) => ({ default: m.SupervisorDashboard })));
const ContractorDashboard = lazy(() => import('./pages/contractor/ContractorDashboard').then((m) => ({ default: m.ContractorDashboard })));
const WorkerDashboard = lazy(() => import('./pages/worker/WorkerDashboard').then((m) => ({ default: m.WorkerDashboard })));
const CampusHome = lazy(() => import('./pages/campus/CampusHome').then((m) => ({ default: m.CampusHome })));
const CampusScan = lazy(() => import('./pages/campus/CampusScan').then((m) => ({ default: m.CampusScan })));
const CampusReport = lazy(() => import('./pages/campus/CampusReport').then((m) => ({ default: m.CampusReport })));
const CampusTrack = lazy(() => import('./pages/campus/CampusTrack').then((m) => ({ default: m.CampusTrack })));
const LocationDetected = lazy(() => import('./pages/campus/LocationDetected').then((m) => ({ default: m.LocationDetected })));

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
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <Suspense fallback={<div className="p-6 max-w-4xl mx-auto"><SkeletonLoader rows={4} /></div>}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />

                <Route path="/admin" element={<ProtectedRoute allowedRoles={['Admin']}><AdminDashboard /></ProtectedRoute>} />
                <Route path="/admin/zones" element={<ProtectedRoute allowedRoles={['Admin']}><AdminResources /></ProtectedRoute>} />
                <Route path="/admin/schedules" element={<ProtectedRoute allowedRoles={['Admin']}><AdminSchedules /></ProtectedRoute>} />
                <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['Admin']}><AdminUsers /></ProtectedRoute>} />
                <Route path="/admin/complaints" element={<ProtectedRoute allowedRoles={['Admin']}><AdminComplaints /></ProtectedRoute>} />
                <Route path="/admin/reports" element={<ProtectedRoute allowedRoles={['Admin']}><AdminReports /></ProtectedRoute>} />
                <Route path="/admin/audit" element={<ProtectedRoute allowedRoles={['Admin']}><AdminAuditTrail /></ProtectedRoute>} />
                <Route path="/admin/settings" element={<ProtectedRoute allowedRoles={['Admin']}><AdminSettings /></ProtectedRoute>} />

                <Route path="/supervisor" element={<ProtectedRoute allowedRoles={['Supervisor']}><SupervisorDashboard /></ProtectedRoute>} />
                <Route path="/supervisor/tasks" element={<ProtectedRoute allowedRoles={['Supervisor']}><SupervisorDashboard /></ProtectedRoute>} />
                <Route path="/supervisor/complaints" element={<ProtectedRoute allowedRoles={['Supervisor']}><SupervisorDashboard /></ProtectedRoute>} />

                <Route path="/contractor" element={<ProtectedRoute allowedRoles={['Contractor']}><ContractorDashboard /></ProtectedRoute>} />
                <Route path="/contractor/tasks" element={<ProtectedRoute allowedRoles={['Contractor']}><ContractorDashboard /></ProtectedRoute>} />

                <Route path="/worker" element={<ProtectedRoute allowedRoles={['Worker']}><WorkerDashboard /></ProtectedRoute>} />
                <Route path="/worker/zones" element={<ProtectedRoute allowedRoles={['Worker']}><WorkerDashboard /></ProtectedRoute>} />

                <Route path="/campus" element={<ProtectedRoute allowedRoles={['Campus']}><CampusHome /></ProtectedRoute>} />
                <Route path="/campus/scan" element={<ProtectedRoute allowedRoles={['Campus']}><CampusScan /></ProtectedRoute>} />
                <Route path="/campus/report" element={<ProtectedRoute allowedRoles={['Campus']}><CampusReport /></ProtectedRoute>} />
                <Route path="/campus/complaints" element={<ProtectedRoute allowedRoles={['Campus']}><CampusTrack /></ProtectedRoute>} />
                <Route path="/s/:qrCode" element={<LocationDetected />} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
