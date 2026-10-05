import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "../layouts/AppLayout";
import { ROUTES, APP_MENU } from "../constants/routes";
import { useAuth } from "../contexts/AuthContext";
import Skeleton from "../components/common/Skeleton";
import DesktopOnly from "../components/common/DesktopOnly";
import LoginPage from "../pages/LoginPage";
import ForgotPasswordPage from "../pages/ForgotPasswordPage";
import ResetPasswordPage from "../pages/ResetPasswordPage";
import NotFoundPage from "../pages/NotFoundPage";
import ProtectedRoute from "./ProtectedRoute";

// Signed-in pages are split out of the initial bundle: landing on /login should
// not cost the download and parse of every chart, table and admin screen.
const RiskDashboard = lazy(() => import("../pages/RiskDashboard"));
const ProjectListPage = lazy(() => import("../pages/ProjectListPage"));
const ProjectConfigurationPage = lazy(() => import("../pages/ProjectConfigurationPage"));
const ProjectRiskSheet = lazy(() => import("../pages/ProjectRiskSheet"));
const FinancialExposurePage = lazy(() => import("../pages/FinancialExposurePage"));
const AdminSettingsPage = lazy(() => import("../pages/AdminSettingsPage"));
const MasterDataPage = lazy(() => import("../pages/admin/MasterDataPage"));
const AuditLogsPage = lazy(() => import("../pages/AuditLogsPage"));
const HistoricalRepositoryPage = lazy(() => import("../pages/HistoricalRepositoryPage"));
const HistoricalRepositoryDetailPage = lazy(() => import("../pages/HistoricalRepositoryDetailPage"));
const NotificationsPage = lazy(() => import("../pages/NotificationsPage"));
const EnterpriseRisksPage = lazy(() => import("../pages/EnterpriseRisksPage"));
const EnterpriseRiskDetailPage = lazy(() => import("../pages/EnterpriseRiskDetailPage"));
const DepartmentHeadPage = lazy(() => import("../pages/DepartmentHeadPage"));

const PageFallback = () => (
  <div className="space-y-4 p-8">
    <Skeleton className="h-10 w-1/4" />
    <Skeleton className="h-32 rounded-2xl" />
    <Skeleton className="h-64 rounded-2xl" />
  </div>
);

const AppRouter = () => {
  const { isAuthenticated, canView } = useAuth();
  // Dashboard is no longer unconditionally reachable (it's a real permission
  // now, like every other module) -- land on the first module this user can
  // actually see instead of a hardcoded page they might not have access to.
  const landingRoute = APP_MENU.find(m => canView(m.module))?.path || ROUTES.DASHBOARD;

  return (
    <Suspense fallback={<PageFallback />}>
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
          <Route path="/enterprise-risks/:id" element={<EnterpriseRiskDetailPage />} />
          <Route path="/enterprise-risks/:id/edit" element={<EnterpriseRisksPage />} />
          <Route path={ROUTES.FINANCIAL_EXPOSURE} element={<FinancialExposurePage />} />
          <Route path={ROUTES.PROJECT_CONFIG} element={<DesktopOnly><ProjectConfigurationPage /></DesktopOnly>} />
          <Route path="/projects/:id/risks" element={<ProjectRiskSheet />} />
          <Route path="/projects/:id/risks/:riskId" element={<ProjectRiskSheet />} />
          <Route path="/projects/:id/risks/:riskId/edit" element={<ProjectRiskSheet />} />
          <Route path={ROUTES.HISTORICAL_REPOSITORY} element={<HistoricalRepositoryPage />} />
          <Route path="/historical-repository/:id" element={<HistoricalRepositoryDetailPage />} />
          <Route path={ROUTES.NOTIFICATIONS} element={<NotificationsPage />} />
          <Route path={ROUTES.MY_DEPARTMENT} element={<DepartmentHeadPage />} />

          {/* Consolidated Admin Settings */}
          <Route path={ROUTES.ADMIN_SETTINGS} element={<DesktopOnly><AdminSettingsPage /></DesktopOnly>} />
          <Route path={ROUTES.MASTER_DATA} element={<DesktopOnly><MasterDataPage /></DesktopOnly>} />

          {/* Audit Logs */}
          <Route path={ROUTES.AUDIT_LOGS} element={<DesktopOnly><AuditLogsPage /></DesktopOnly>} />
        </Route>

        <Route
          path="/"
          element={
            <Navigate
              to={isAuthenticated ? landingRoute : ROUTES.LOGIN}
              replace
            />
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
};

export default AppRouter;
