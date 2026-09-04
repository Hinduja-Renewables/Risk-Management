import clsx from 'clsx';
import { Archive, BarChart3, Building2, ClipboardPenLine, Database, FolderCog, FolderKanban, LayoutDashboard, Settings, Shield, Zap, History } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { APP_MENU, ADMIN_MENU, ROUTES } from '../../constants/routes';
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
  shield: Shield,
  'folder-cog': FolderCog,
  database: Database,
};

const MobileNav = () => {
  const { canView, isDepartmentHead } = useAuth();
  const menu = [
    ...APP_MENU.filter((item) => canView(item.module)),
    ...(isDepartmentHead() ? [{ label: 'My Department', path: ROUTES.MY_DEPARTMENT, icon: 'building-2' }] : []),
    ...ADMIN_MENU.filter((item) => canView(item.module)),
  ];

  return (
    <nav
      className="shrink-0 z-30 flex overflow-x-auto border-t border-enterprise-line dark:border-slate-800 bg-white dark:bg-slate-950 pb-[env(safe-area-inset-bottom)] lg:hidden"
      aria-label="Mobile navigation"
    >
      {menu.map((item) => {
        const Icon = item.icon === 'building-2' ? Building2 : (iconMap[item.icon] || LayoutDashboard);

        return (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              clsx(
                'flex flex-1 basis-0 min-w-[76px] flex-col items-center justify-center gap-1 py-1.5 text-[9px] font-bold leading-tight',
                isActive
                  ? 'text-brand-900 dark:text-emerald-400'
                  : 'text-enterprise-muted dark:text-slate-500',
              )
            }
          >
            <Icon size={20} />
            <span className="text-center px-0.5 break-words">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
};

export default MobileNav;
