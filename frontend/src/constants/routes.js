export const ROUTES = {
  LOGIN: '/login',
  DASHBOARD: '/dashboard',
  PROJECTS: '/projects',
  ADMIN_SETTINGS: '/admin/settings',
  AUDIT_LOGS: '/audit-logs',
};

export const APP_MENU = [
  { label: 'Dashboard', path: ROUTES.DASHBOARD, module: 'dashboard', icon: 'layout-dashboard' },
  { label: 'Projects', path: ROUTES.PROJECTS, module: 'projects', icon: 'zap' },
  { label: 'Audit Logs', path: ROUTES.AUDIT_LOGS, module: 'audit_logs', icon: 'history' },
];

export const ADMIN_MENU = [
  { label: 'System Settings', path: ROUTES.ADMIN_SETTINGS, module: 'system_settings', icon: 'settings' },
];
