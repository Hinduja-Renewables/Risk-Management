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
  Archive,
  Database,
  BarChart3,
  Building2 as HeadIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useUi } from "../../contexts/UiContext";
import { APP_MENU, ADMIN_MENU, ROUTES } from "../../constants/routes";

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
  "database": Database,
  "bar-chart-3": BarChart3,
};

const AppSidebar = () => {
  const { user, canView, isDepartmentHead } = useAuth();
  const [isHovered, setIsHovered] = useState(false);

  const collapsed = !isHovered;

  const filteredMenu = useMemo(() => APP_MENU.filter(m => canView(m.module)), [user]);
  const filteredAdminMenu = useMemo(() => ADMIN_MENU.filter(m => canView(m.module)), [user]);

  return (
    <aside
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={clsx(
        // z-50: the hover flyout must paint over page content, including
        // PageTitleBar's sticky z-40 header -- otherwise content slices through
        // the expanded panel and hides its own border/shadow.
        "hidden fixed left-0 top-14 bottom-10 z-50 shrink-0 border-r border-[var(--border-light)] bg-white dark:bg-slate-900 transition-all duration-300 lg:flex lg:flex-col shadow-xl",
        collapsed ? "w-14" : "w-52",
      )}
    >

      <nav className="flex-1 overflow-y-auto px-2 py-4 space-y-6">
        <div className="space-y-1">
          {filteredMenu.map(item => {
            const Icon = iconMap[item.icon];
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) => clsx(
                  "flex items-center gap-2 rounded-lg text-[13px] font-medium transition-all duration-200 group",
                  collapsed ? "justify-center w-10 h-10 mx-auto px-0" : "py-2 px-2.5",
                  isActive 
                    ? "bg-blue-600 text-white shadow-md active" 
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                {({ isActive }) => (
                  <>
                    <Icon size={18} className={clsx(
                      "transition-transform duration-300",
                      isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600",
                      !collapsed && "group-hover:scale-110"
                    )} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
          {isDepartmentHead() && (
            <NavLink
              to={ROUTES.MY_DEPARTMENT}
              className={({ isActive }) => clsx(
                "flex items-center gap-2 rounded-lg text-[13px] font-medium transition-all duration-200 group",
                collapsed ? "justify-center w-10 h-10 mx-auto px-0" : "py-2 px-2.5",
                isActive
                  ? "bg-blue-600 text-white shadow-md active"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              {({ isActive }) => (
                <>
                  <HeadIcon size={18} className={clsx(
                    "transition-transform duration-300",
                    isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600",
                    !collapsed && "group-hover:scale-110"
                  )} />
                  {!collapsed && <span className="truncate">My Department</span>}
                </>
              )}
            </NavLink>
          )}
        </div>

        {filteredAdminMenu.length > 0 && (
          <div className="space-y-1">
            {!collapsed && <p className="px-3 text-[11px] font-bold text-slate-500 mb-2">Settings</p>}
            {filteredAdminMenu.map(item => {
              const Icon = iconMap[item.icon];
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) => clsx(
                    "flex items-center gap-2 rounded-lg text-[13px] font-medium transition-all duration-200 group",
                    collapsed ? "justify-center w-10 h-10 mx-auto px-0" : "py-2 px-2.5",
                    isActive
                      ? "bg-blue-600 text-white shadow-md active" 
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  {({ isActive }) => (
                    <>
                      <Icon size={18} className={clsx(
                        "transition-transform duration-300",
                        isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600",
                        !collapsed && "group-hover:scale-110"
                      )} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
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
        collapsed ? "items-center" : "items-start"
      )}>
        <p className={clsx(
          "text-[10px] font-bold text-slate-400 dark:text-slate-500 leading-tight",
          collapsed && "text-center"
        )}>
        </p>
      </div>
    </aside>
  );
};

export default AppSidebar;
