import clsx from "clsx";
import {
  LayoutDashboard,
  Zap,
  Users,
  Building2,
  Shield,
  Menu as MenuIcon,
  History,
  Settings
} from "lucide-react";
import { useMemo } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useUi } from "../../contexts/UiContext";
import { APP_MENU, ADMIN_MENU } from "../../constants/routes";
import CompanyLogoLight from "../../utils/images/companylogo.svg";
import CompanyLogoDark from "../../utils/images/company_logo_dark.png";

const iconMap = {
  "layout-dashboard": LayoutDashboard,
  "zap": Zap,
  "users": Users,
  "building-2": Building2,
  "shield": Shield,
  "history": History,
  "settings": Settings,
};

const AppSidebar = () => {
  const { user, canView } = useAuth();
  const { sidebarCollapsed, toggleSidebar, darkMode } = useUi();

  const filteredMenu = useMemo(() => APP_MENU.filter(m => canView(m.module)), [user]);
  const filteredAdminMenu = useMemo(() => ADMIN_MENU.filter(m => canView(m.module)), [user]);

  return (
    <aside
      className={clsx(
        "hidden h-screen shrink-0 border-r border-[var(--border-light)] bg-white dark:bg-slate-900 transition-all duration-300 lg:flex lg:flex-col shadow-xl",
        sidebarCollapsed ? "w-20" : "w-64",
      )}
    >
      <div className={clsx(
        "flex h-20 items-center px-6 gap-3",
        sidebarCollapsed ? "justify-center" : "justify-start"
      )}>
        <button
          onClick={toggleSidebar}
          className="p-2 hover:bg-slate-100 dark:hover:bg-white/10 rounded-sm text-slate-500 dark:text-slate-400 transition shrink-0"
        >
          <MenuIcon size={20} />
        </button>
        {!sidebarCollapsed && (
          <img
            src={darkMode ? CompanyLogoDark : CompanyLogoLight}
            alt="Hinduja Renewables"
            className="h-8 object-contain"
          />
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        <div className="space-y-1">
          {filteredMenu.map(item => {
            const Icon = iconMap[item.icon];
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) => clsx(
                  "flex items-center gap-3 px-4 py-2 rounded-md text-[13px] font-semibold transition-all duration-200 group",
                  isActive 
                    ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" 
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <Icon size={20} className={clsx(
                  "transition-transform duration-300",
                  !sidebarCollapsed && "group-hover:scale-110"
                )} />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </div>

        {filteredAdminMenu.length > 0 && (
          <div className="space-y-1">
            {!sidebarCollapsed && <p className="px-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Settings</p>}
            {filteredAdminMenu.map(item => {
              const Icon = iconMap[item.icon];
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) => clsx(
                    "flex items-center gap-3 px-4 py-2 rounded-md text-[13px] font-semibold transition-all duration-200 group",
                    isActive 
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" 
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  <Icon size={20} className={clsx(
                    "transition-transform duration-300",
                    !sidebarCollapsed && "group-hover:scale-110"
                  )} />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        )}
      </nav>


    </aside>
  );
};

export default AppSidebar;
