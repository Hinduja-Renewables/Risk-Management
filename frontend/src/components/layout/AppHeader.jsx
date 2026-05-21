import { Bell, X, Check, CheckCircle2 } from 'lucide-react';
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

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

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
  const { darkMode, toggleDarkMode } = useUi();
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
        <div className="flex h-full min-w-0 items-center">
          <div className="flex min-w-0 flex-col justify-center gap-1">
            <span className="block truncate text-[14px] font-black leading-none tracking-normal text-slate-900 dark:text-white">
              Portfolio Risk Register
            </span>
            <span className="hidden text-[9px] font-black leading-none tracking-widest text-slate-400 sm:block">
              Enterprise Risk Management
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
              <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-fade-in z-50">
                <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-tight">Notifications</h3>
                    {unreadCount > 0 && <span className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-black px-1.5 py-0.5 rounded-sm">{unreadCount} New</span>}
                  </div>
                  {unreadCount > 0 && (
                    <button onClick={markAllAsRead} className="text-[10px] font-bold text-slate-400 hover:text-blue-600 uppercase tracking-widest transition">
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-[300px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 flex flex-col items-center">
                      <CheckCircle2 size={24} className="mb-2 opacity-20" />
                      <p className="text-[11px] font-bold uppercase tracking-widest">You're all caught up!</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-50 dark:divide-slate-800/50">
                      {previewGroups.map(group => {
                        const latest = group.items[0];
                        const unreadInGroup = group.items.filter(n => !n.is_read).length;
                        const isRejectGroup = group.items.some(isRejectionNotification);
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
                            "p-3 transition-colors group relative",
                            group.link ? "cursor-pointer" : "",
                            isRejectGroup
                              ? "bg-rose-50/70 hover:bg-rose-50 dark:bg-rose-950/20 dark:hover:bg-rose-950/30"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/50",
                            unreadInGroup && !isRejectGroup ? "bg-blue-50/30 dark:bg-blue-500/5" : ""
                          )}
                        >
                          {unreadInGroup > 0 && (
                            <div className={clsx(
                              "absolute left-0 top-0 bottom-0 w-0.5",
                              isRejectGroup ? "bg-rose-500" : "bg-blue-500"
                            )} />
                          )}
                          <div className="flex gap-3">
                            <div className="flex-1 min-w-0">
                              <h4 className={clsx(
                                "text-[12px] font-bold mb-0.5",
                                isRejectGroup ? "text-rose-700 dark:text-rose-300" : "text-slate-900 dark:text-white"
                              )}>
                                {latest.project_code ? `${latest.project_code} notifications` : latest.title}
                                {group.items.length > 1 && (
                                  <span className="ml-1 rounded bg-slate-100 px-1 text-[9px] text-slate-500 dark:bg-slate-800">
                                    {group.items.length}
                                  </span>
                                )}
                              </h4>
                              <p className={clsx(
                                "text-[11px] leading-relaxed line-clamp-2",
                                isRejectGroup ? "text-rose-700/90 dark:text-rose-300/90" : "text-slate-500 dark:text-slate-400"
                              )}>{latest.message}</p>
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-2">
                                {new Date(group.latest).toLocaleString()}
                              </p>
                            </div>
                            {unreadInGroup > 0 && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  axios.post('/api/in-app-notifications/mark_group_read/', { group_key: group.key }).then(fetchNotifications);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-md transition-all self-start"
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
                <div className="border-t border-slate-100 dark:border-slate-800 p-2 bg-slate-50/60 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate(ROUTES.NOTIFICATIONS);
                    }}
                    className="w-full rounded-md px-3 py-2 text-[11px] font-black uppercase tracking-widest text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                  >
                    Show all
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
