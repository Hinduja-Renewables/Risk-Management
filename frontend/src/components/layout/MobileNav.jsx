import clsx from 'clsx';
import { Archive, BarChart3, ClipboardPenLine, FolderKanban, LayoutDashboard, Settings, Zap, History } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { APP_MENU } from '../../constants/routes';
import { useAuth } from '../../contexts/AuthContext';

const iconMap = {
  'layout-dashboard': LayoutDashboard,
  'clipboard-pen-line': ClipboardPenLine,
  'folder-kanban': FolderKanban,
  'bar-chart-3': BarChart3,
  archive: Archive,
  zap: Zap,
  history: History,
  settings: Settings,
};

const hasPermissionAccess = (user, permissionName) => {
  if (!permissionName) return true;
  if (user?.isCEO) return true;
  
  if (!user?.permissions && user) {
    return ['Dashboard', 'Evaluations', 'Metrics'].includes(permissionName);
  }
  
  return Boolean(user?.permissions?.[permissionName]?.view);
};

const MobileNav = () => {
  const { user } = useAuth();
  const menu = APP_MENU.filter((item) => hasPermissionAccess(user, item.permission));

  return (
    <nav className="overflow-x-auto border-b border-enterprise-line dark:border-slate-800 bg-white dark:bg-slate-950 px-2 py-2 lg:hidden" aria-label="Mobile navigation">
      <div className="flex min-w-max gap-1">
        {menu.map((item) => {
          const Icon = iconMap[item.icon] || LayoutDashboard;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                clsx(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-semibold',
                  isActive 
                    ? 'bg-brand-100 text-brand-900 dark:bg-emerald-500/10 dark:text-emerald-400' 
                    : 'bg-slate-100 dark:bg-slate-800 text-enterprise-muted dark:text-slate-400',
                )
              }
            >
              <Icon size={12} />
              {item.label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

export default MobileNav;
