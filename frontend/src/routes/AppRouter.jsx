import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "../layouts/AppLayout";
import { ROUTES } from "../constants/routes";
import { useAuth } from "../contexts/AuthContext";
import LoginPage from "../pages/LoginPage";
import ForgotPasswordPage from "../pages/ForgotPasswordPage";
import ResetPasswordPage from "../pages/ResetPasswordPage";
import NotFoundPage from "../pages/NotFoundPage";
import ProtectedRoute from "./ProtectedRoute";
import RiskDashboard from "../pages/RiskDashboard";
import ProjectListPage from "../pages/ProjectListPage";
import ProjectConfigurationPage from "../pages/ProjectConfigurationPage";
import ProjectRiskSheet from "../pages/ProjectRiskSheet";
import AdminSettingsPage from "../pages/AdminSettingsPage";
import MasterDataPage from "../pages/admin/MasterDataPage";
import AuditLogsPage from "../pages/AuditLogsPage";
import HistoricalRepositoryPage from "../pages/HistoricalRepositoryPage";
import NotificationsPage from "../pages/NotificationsPage";
import EnterpriseRisksPage from "../pages/EnterpriseRisksPage";

const AppRouter = () => {
  const { isAuthenticated, canView } = useAuth();

  return (
    <Routes>
      <Route path={ROUTES.LOGIN} element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path={ROUTES.DASHBOARD} element={<RiskDashboard />} />
        <Route path={ROUTES.PROJECTS} element={<ProjectListPage />} />
        <Route path={ROUTES.ENTERPRISE_RISKS} element={<EnterpriseRisksPage />} />
        <Route path={ROUTES.PROJECT_CONFIG} element={<ProjectConfigurationPage />} />
        <Route path="/projects/:id/risks" element={<ProjectRiskSheet />} />
        <Route path={ROUTES.HISTORICAL_REPOSITORY} element={<HistoricalRepositoryPage />} />
        <Route path={ROUTES.NOTIFICATIONS} element={<NotificationsPage />} />
        
        {/* Consolidated Admin Settings */}
        <Route path={ROUTES.ADMIN_SETTINGS} element={<AdminSettingsPage />} />
        <Route path={ROUTES.MASTER_DATA} element={<MasterDataPage />} />
        
        {/* Audit Logs */}
        <Route path={ROUTES.AUDIT_LOGS} element={<AuditLogsPage />} />
      </Route>

      <Route
        path="/"
        element={
          <Navigate
            to={isAuthenticated ? (canView('dashboard') ? ROUTES.DASHBOARD : ROUTES.PROJECTS) : ROUTES.LOGIN}
            replace
          />
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};

export default AppRouter;
