export const ROUTES = {
  LOGIN: '/login',
  DASHBOARD: '/dashboard',
  PROJECTS: '/projects',
  ENTERPRISE_RISKS: '/enterprise-risks',
  FINANCIAL_EXPOSURE: '/financial-exposure',
  PROJECT_CONFIG: '/admin/project-config',
  ADMIN_SETTINGS: '/admin/settings',
  MASTER_DATA: '/admin/master-data',
  AUDIT_LOGS: '/audit-logs',
  HISTORICAL_REPOSITORY: '/historical-repository',
  ENTERPRISE_RISK_DETAIL: '/enterprise-risks/:id',
  HISTORICAL_REPOSITORY_DETAIL: '/historical-repository/:id',
  NOTIFICATIONS: '/notifications',
  MY_DEPARTMENT: '/my-department',
};

export const APP_MENU = [
  { label: 'Dashboard', path: ROUTES.DASHBOARD, module: 'dashboard', icon: 'layout-dashboard' },
  { label: 'Projects', path: ROUTES.PROJECTS, module: 'projects', icon: 'zap' },
  { label: 'Enterprise Risks', path: ROUTES.ENTERPRISE_RISKS, module: 'enterprise_risk', icon: 'shield' },
  { label: 'Financial Exposure', path: ROUTES.FINANCIAL_EXPOSURE, module: 'financial_exposure', icon: 'bar-chart-3' },
  { label: 'Historical Repository', path: ROUTES.HISTORICAL_REPOSITORY, module: 'projects', icon: 'archive' },
  { label: 'Audit Logs', path: ROUTES.AUDIT_LOGS, module: 'audit_logs', icon: 'history' },
];

export const ADMIN_MENU = [
  { label: 'Project Configuration', path: ROUTES.PROJECT_CONFIG, module: 'system_settings', icon: 'folder-cog' },
  { label: 'System Settings', path: ROUTES.ADMIN_SETTINGS, module: 'system_settings', icon: 'settings' },
  { label: 'Master Data', path: ROUTES.MASTER_DATA, module: 'system_approvals', icon: 'database' },
];
