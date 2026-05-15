import clsx from "clsx";
import {
  LayoutDashboard,
  Zap,
  Users,
  Building2,
  Shield,
  Menu as MenuIcon,
  History,
  Settings,
  FolderCog,
  Archive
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
  "folder-cog": FolderCog,
  "archive": Archive,
};

const AppSidebar = () => {
  const { user, canView } = useAuth();
  const { sidebarCollapsed, toggleSidebar, darkMode } = useUi();

  const filteredMenu = useMemo(() => APP_MENU.filter(m => canView(m.module)), [user]);
  const filteredAdminMenu = useMemo(() => ADMIN_MENU.filter(m => canView(m.module)), [user]);

  return (
    <aside
      className={clsx(
        "hidden h-full shrink-0 border-r border-[var(--border-light)] bg-white dark:bg-slate-900 transition-all duration-300 lg:flex lg:flex-col shadow-xl",
        sidebarCollapsed ? "w-20" : "w-64",
      )}
    >
      <div className={clsx(
        "flex h-16 items-center gap-4 border-b border-slate-100 dark:border-slate-800",
        sidebarCollapsed ? "justify-center px-0" : "justify-start px-6"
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
            alt="HR"
            className="h-6 object-contain"
          />
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div className="space-y-1">
          {filteredMenu.map(item => {
            const Icon = iconMap[item.icon];
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) => clsx(
                  "flex items-center gap-3 py-2 rounded-lg text-[13px] font-medium transition-all duration-200 group",
                  sidebarCollapsed ? "justify-center px-0" : "px-3",
                  isActive 
                    ? "bg-emerald-50/80 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shadow-sm border border-emerald-100 dark:border-emerald-500/20" 
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                {({ isActive }) => (
                  <>
                    <Icon size={18} className={clsx(
                      "transition-transform duration-300",
                      isActive ? "text-emerald-600" : "text-slate-400 group-hover:text-slate-600",
                      !sidebarCollapsed && "group-hover:scale-110"
                    )} />
                    {!sidebarCollapsed && <span>{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </div>

        {filteredAdminMenu.length > 0 && (
          <div className="space-y-1">
            {!sidebarCollapsed && <p className="px-4 text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-2">Settings</p>}
            {filteredAdminMenu.map(item => {
              const Icon = iconMap[item.icon];
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) => clsx(
                    "flex items-center gap-3 py-2 rounded-lg text-[13px] font-medium transition-all duration-200 group",
                    sidebarCollapsed ? "justify-center px-0" : "px-3",
                    isActive 
                      ? "bg-emerald-50/80 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shadow-sm border border-emerald-100 dark:border-emerald-500/20" 
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  {({ isActive }) => (
                    <>
                      <Icon size={18} className={clsx(
                        "transition-transform duration-300",
                        isActive ? "text-emerald-600" : "text-slate-400 group-hover:text-slate-600",
                        !sidebarCollapsed && "group-hover:scale-110"
                      )} />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        )}
      </nav>


      <div className={clsx(
        "p-4 border-t border-slate-100 dark:border-slate-800 transition-all duration-300 bg-slate-50/50 dark:bg-slate-800/30",
        sidebarCollapsed ? "items-center" : "items-start"
      )}>
        <p className={clsx(
          "text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-tight",
          sidebarCollapsed && "text-center"
        )}>
          {sidebarCollapsed ? "HR ©" : "All rights reserved © Hinduja Renewables"}
        </p>
        {!sidebarCollapsed && <p className="text-[9px] font-black text-slate-300 dark:text-slate-600 uppercase mt-1">v1.0.0</p>}
      </div>
    </aside>
  );
};

export default AppSidebar;
