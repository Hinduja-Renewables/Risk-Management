import { Bell, X, Check, CheckCircle2, AlertCircle, Clock, ShieldCheck, FileText, Info, Menu as MenuIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Tooltip from '../common/Tooltip';
import { useAuth } from '../../contexts/AuthContext';
import { useUi } from '../../contexts/UiContext';
import { useToast } from '../../contexts/ToastContext';
import ProfileSettingsModal from './ProfileSettingsModal';
import clsx from 'clsx';
import { ROUTES } from '../../constants/routes';
import CompanyLogoLight from "../../utils/images/companylogo.svg";
import CompanyLogoDark from "../../utils/images/company_logo_dark.png";

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const getNotificationIcon = (title, message) => {
  const content = `${title} ${message}`.toLowerCase();
  if (content.includes('overdue') || content.includes('urgent')) return { icon: AlertCircle, color: 'text-rose-500', bg: 'bg-rose-50 dark:bg-rose-500/10' };
  if (content.includes('approve') || content.includes('accepted')) return { icon: ShieldCheck, color: 'text-emerald-500', bg: 'bg-emerald-50 dark:bg-emerald-500/10' };
  if (content.includes('reject')) return { icon: X, color: 'text-rose-500', bg: 'bg-rose-50 dark:bg-rose-500/10' };
  if (content.includes('project') || content.includes('risk')) return { icon: FileText, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-500/10' };
  if (content.includes('reminder') || content.includes('time')) return { icon: Clock, color: 'text-amber-500', bg: 'bg-amber-50 dark:bg-amber-500/10' };
  return { icon: Info, color: 'text-slate-400', bg: 'bg-slate-50 dark:bg-slate-800' };
};

const groupNotifications = (items) => {
  const groups = new Map();
  items.forEach((item) => {
    const key = item.group_key || item.project_code || item.link || `notification:${item.id}`;
    if (!groups.has(key)) {
      groups.set(key, { key, latest: item.created_at, link: item.link, items: [], projectCode: item.project_code });
    }
    const group = groups.get(key);
    group.items.push(item);
    if (new Date(item.created_at) > new Date(group.latest)) {
      group.latest = item.created_at;
      group.link = item.link || group.link;
    }
  });
  return Array.from(groups.values()).sort((a, b) => new Date(b.latest) - new Date(a.latest));
};

const isRejectionNotification = (item) => {
  const text = `${item?.title || ''} ${item?.message || ''}`.toLowerCase();
  return text.includes('reject') || text.includes('rejected');
};

const AppHeader = () => {
  const { user } = useAuth();
  const { darkMode, toggleDarkMode, sidebarCollapsed, toggleSidebar } = useUi();
  const { pushToast } = useToast();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const panelRef = useRef(null);
  const notifRef = useRef(null);
  const navigate = useNavigate();

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const res = await axios.get('/api/in-app-notifications/');
      setNotifications(res.data);
      const unreadOverdue = res.data.filter(n => !n.is_read && n.title === 'Assessment overdue');
      if (unreadOverdue.length > 0) {
        const seenOverdueIds = JSON.parse(sessionStorage.getItem('seen_overdue_ids') || '[]');
        const newOverdue = unreadOverdue.filter(n => !seenOverdueIds.includes(n.id));
        if (newOverdue.length > 0) {
          newOverdue.forEach(n => {
            pushToast({
              type: 'error',
              title: 'Assessment Overdue Alert',
              message: n.message,
              duration: 8000
            });
            seenOverdueIds.push(n.id);
          });
          sessionStorage.setItem('seen_overdue_ids', JSON.stringify(seenOverdueIds));
        }
      }
    } catch (err) {
      console.error("Failed to fetch notifications");
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000); // Check every minute
    return () => clearInterval(interval);
  }, [user]);

  const markAsRead = async (id) => {
    try {
      await axios.post(`/api/in-app-notifications/${id}/mark_read/`);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    } catch (err) {
      pushToast({ type: 'error', title: 'Error', message: 'Failed to mark as read' });
    }
  };

  const markAllAsRead = async () => {
    const unreadIds = notifications.filter(n => !n.is_read).map(n => n.id);
    for (const id of unreadIds) {
      try {
        await axios.post(`/api/in-app-notifications/${id}/mark_read/`);
      } catch (e) {}
    }
    fetchNotifications();
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;
  const notificationGroups = groupNotifications(notifications);
  const previewGroups = notificationGroups.slice(0, 5);


  useEffect(() => {
    const onDocumentClick = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };

    document.addEventListener('mousedown', onDocumentClick);
    return () => {
      document.removeEventListener('mousedown', onDocumentClick);
    };
  }, []);



  return (
    <header className="sticky top-0 z-20 h-14 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-lg dark:border-slate-800 dark:bg-slate-950/95">
      <div className="flex h-full w-full items-center justify-between gap-4 px-5">
        <div className="flex h-full min-w-0 items-center gap-3">
          <button
            onClick={toggleSidebar}
            className="p-2 hover:bg-slate-100 dark:hover:bg-white/10 rounded-sm text-slate-500 dark:text-slate-400 transition shrink-0 lg:inline-flex hidden items-center justify-center"
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <MenuIcon size={20} />
          </button>
          <img
            src={darkMode ? CompanyLogoDark : CompanyLogoLight}
            alt="HR"
            className="h-6 object-contain shrink-0 lg:block hidden mr-2"
          />
          <div className="hidden h-6 w-px bg-slate-200 dark:bg-slate-800 lg:block mx-3" />
          <div className="flex min-w-0 flex-col justify-center">
            <span className="block truncate text-[16px] font-bold tracking-tight text-slate-900 dark:text-white">
              Portfolio Risk Register
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2" ref={panelRef}>
          <div className="relative" ref={notifRef}>
            <Tooltip text="Notifications">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className={clsx(
                  "relative inline-flex h-8 w-8 items-center justify-center rounded-md border shadow-sm transition",
                  notifOpen 
                    ? "border-blue-200 bg-white text-blue-600 dark:border-blue-500/30 dark:bg-slate-800 dark:text-blue-400" 
                    : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800"
                )}
                aria-label="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white ring-2 ring-white dark:ring-slate-950">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            </Tooltip>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-[420px] bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-fade-in z-50">
                <div className="py-2.5 px-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                  <div className="flex items-center gap-2 flex-nowrap whitespace-nowrap overflow-hidden">
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm tracking-tight leading-none">Notifications</h3>
                    {unreadCount > 0 && (
                      <span className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-black px-1.5 py-0.5 rounded-sm whitespace-nowrap shrink-0 flex items-center justify-center leading-none">
                        {unreadCount} New
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button onClick={markAllAsRead} className="text-xs font-semibold text-slate-500 hover:text-blue-600 transition-colors leading-none">
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-[400px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">
                  {notifications.length === 0 ? (
                    <div className="p-10 text-center text-slate-400 flex flex-col items-center">
                      <CheckCircle2 size={32} className="mb-3 opacity-20" />
                      <p className="text-[11px] font-bold">You're all caught up!</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-50 dark:divide-slate-800/50">
                      {previewGroups.map(group => {
                        const latest = group.items[0];
                        const unreadInGroup = group.items.filter(n => !n.is_read).length;
                        const { icon: Icon, color: iconColor, bg: iconBg } = getNotificationIcon(latest.title, latest.message);
                        
                        return (
                        <div 
                          key={group.key} 
                          onClick={async () => {
                            if (unreadInGroup > 0) {
                              await axios.post('/api/in-app-notifications/mark_group_read/', { group_key: group.key });
                              fetchNotifications();
                            }
                            if (group.link) {
                              navigate(group.link);
                              setNotifOpen(false);
                            }
                          }}
                          className={clsx(
                            "p-4 transition-colors group relative",
                            group.link ? "cursor-pointer" : "",
                            unreadInGroup > 0 ? "bg-blue-50/20 dark:bg-blue-500/5" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          )}
                        >
                          <div className="flex gap-4">
                            <div className={clsx(
                              "h-10 w-10 shrink-0 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110",
                              iconBg, iconColor
                            )}>
                              <Icon size={18} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-start mb-0.5">
                                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white truncate pr-2">
                                  {latest.project_code ? `${latest.project_code}` : latest.title}
                                  {group.items.length > 1 && (
                                    <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-black text-slate-500 dark:bg-slate-800">
                                      {group.items.length}
                                    </span>
                                  )}
                                </h4>
                                <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap pt-0.5">
                                  {new Date(group.latest).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <p className="text-[12px] leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2">
                                {latest.message}
                              </p>
                              <div className="flex items-center gap-2 mt-2">
                                <span className="text-[9px] font-black text-slate-300 dark:text-slate-600">
                                  {new Date(group.latest).toLocaleDateString()}
                                </span>
                                {unreadInGroup > 0 && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]"></span>
                                )}
                              </div>
                            </div>
                            {unreadInGroup > 0 && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  axios.post('/api/in-app-notifications/mark_group_read/', { group_key: group.key }).then(fetchNotifications);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-md transition-all self-center"
                                title="Mark as read"
                              >
                                <Check size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      )})}
                    </div>
                  )}
                </div>
                <div className="border-t border-slate-100 dark:border-slate-800 p-2 bg-slate-50/60 dark:bg-slate-900 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate(ROUTES.NOTIFICATIONS);
                    }}
                    className="w-full rounded-md px-3 py-2 text-xs font-bold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors"
                  >
                    View all notifications
                  </button>
                </div>
              </div>
            )}
          </div>
          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                }}
                className="inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 align-middle shadow-sm transition hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800"
                aria-label="Open profile settings"
              >
                {user?.profile_picture ? (
                  <img 
                    src={user.profile_picture} 
                    alt="Profile" 
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-slate-900 text-[11px] font-black text-white dark:bg-slate-800">
                    {initialsFromName(user?.user?.first_name ? `${user.user.first_name} ${user.user.last_name || ''}` : user?.user?.username || '')}
                  </span>
                )}
              </button>

              <ProfileSettingsModal
                isOpen={profileOpen}
                onClose={() => setProfileOpen(false)}
                darkMode={darkMode}
                toggleDarkMode={toggleDarkMode}
              />
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
