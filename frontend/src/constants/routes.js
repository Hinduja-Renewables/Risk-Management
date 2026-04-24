export const ROUTES = {
  LOGIN: '/login',
  DASHBOARD: '/dashboard',
  NEW_RISK: '/risk/new',
  RISK_LIST: '/risks',
  RISK_DETAIL: '/risk/:id',
};

export const APP_MENU = [
  { label: 'Dashboard', path: ROUTES.DASHBOARD, permission: 'Dashboard', icon: 'layout-dashboard' },
  { label: 'Capture New Risk', path: ROUTES.NEW_RISK, permission: 'NewRisk', icon: 'alert-triangle' },
  { label: 'Risk Register', path: ROUTES.RISK_LIST, permission: 'Risks', icon: 'clipboard-list' },
];
