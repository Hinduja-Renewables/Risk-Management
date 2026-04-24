import clsx from "clsx";
import {
  AlertTriangle,
  ClipboardList,
  LayoutDashboard,
  Menu as MenuIcon,
  LogOut,
  Settings,
} from "lucide-react";
import { useMemo } from "react";
import { NavLink } from "react-router-dom";
import Tooltip from "../common/Tooltip";
import { useAuth } from "../../contexts/AuthContext";
import { useUi } from "../../contexts/UiContext";
import { APP_MENU } from "../../constants/routes";
import { useToast } from "../../contexts/ToastContext";

const iconMap = {
  "layout-dashboard": LayoutDashboard,
  "alert-triangle": AlertTriangle,
  "clipboard-list": ClipboardList,
  settings: Settings,
};

const hasPermissionAccess = (user, permissionName) => {
  return true; // Simplified for MVP
};

const AppSidebar = () => {
  const { user, logout } = useAuth();
  const { sidebarCollapsed, toggleSidebar } = useUi();
  const { addToast } = useToast();

  const handleLogout = () => {
    logout();
    addToast("Logged out successfully.", "info");
  };

  const menu = useMemo(
    () => APP_MENU.filter((item) => hasPermissionAccess(user, item.permission)),
    [user?.permissions, user?.isCEO],
  );

  const initialsFromName = (name = "") =>
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("");

  return (
    <aside
      className={clsx(
        "hidden h-screen shrink-0 border-r border-enterprise-line bg-white/90 backdrop-blur-lg transition-all duration-300 dark:bg-slate-900/90 lg:flex lg:flex-col",
        sidebarCollapsed ? "w-16" : "w-64",
      )}
    >
      <div className={clsx(
        "flex h-16 items-center border-b border-enterprise-line px-3",
        sidebarCollapsed ? "justify-center" : "justify-between"
      )}>
        {!sidebarCollapsed && (
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-widest text-enterprise-muted uppercase">
            <MenuIcon size={14} />
            <span>Menu</span>
          </div>
        )}
        <button
          type="button"
          onClick={toggleSidebar}
          className="inline-flex rounded-md border border-enterprise-line bg-slate-50 p-1.5 text-enterprise-muted transition hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700"
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? <MenuIcon size={14} /> : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          )}
        </button>
      </div>

      <nav
        className="flex-1 space-y-1 overflow-y-auto overflow-x-visible px-2 py-3 scrollbar-hide"
        aria-label="Main navigation"
      >
        {menu.map((item) => {
          const Icon = iconMap[item.icon] || LayoutDashboard;

          const content = (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-3 rounded-md px-3 py-2.5 text-[13px] font-medium transition-all group",
                  isActive
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                    : "text-enterprise-muted hover:bg-slate-100 hover:text-enterprise-text dark:hover:bg-slate-800",
                  sidebarCollapsed && "justify-center px-2",
                )
              }
            >
              <Icon size={18} className={clsx("transition-transform group-hover:scale-110")} />
              <span
                className={clsx(
                  "transition-all duration-200",
                  sidebarCollapsed ? "hidden opacity-0" : "inline-block opacity-100",
                )}
              >
                {item.label}
              </span>
            </NavLink>
          );

          if (sidebarCollapsed) {
            return (
              <Tooltip key={item.path} text={item.label} placement="right">
                {content}
              </Tooltip>
            );
          }

          return content;
        })}
      </nav>

      {/* Profile Section */}
      <div className="border-t border-enterprise-line p-3">
        {sidebarCollapsed ? (
          <Tooltip text={user?.name || "Profile"} placement="right">
            <button
              onClick={handleLogout}
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-900 border border-enterprise-line shrink-0"
            >
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
              ) : (
                initialsFromName(user?.name)
              )}
            </button>
          </Tooltip>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border border-enterprise-line bg-slate-50/50 p-2.5 dark:bg-slate-800/30">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-900 border border-enterprise-line">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
              ) : (
                initialsFromName(user?.name)
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-bold text-enterprise-text leading-tight">{user?.name || "User"}</p>
              <p className="truncate text-[10px] text-enterprise-muted mt-0.5">
                {Array.isArray(user?.role) && user.role.length > 0 
                  ? user.role.map(r => r.charAt(0).toUpperCase() + r.slice(1)).join(', ') 
                  : "Evaluator"}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="rounded-md p-1.5 text-enterprise-muted hover:bg-white hover:text-rose-600 transition-colors border border-transparent hover:border-enterprise-line dark:hover:bg-slate-700"
              title="Logout"
            >
              <LogOut size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Version */}
      {!sidebarCollapsed && (
        <div className="px-5 pb-3">
          <p className="text-[9px] font-medium tracking-wider text-enterprise-muted/60 uppercase">
            v1.1.1 • Hinduja Renewables
          </p>
        </div>
      )}
    </aside>
  );
};

export default AppSidebar;
