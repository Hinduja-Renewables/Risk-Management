import { Moon, SunMedium, Bell, X, Check, CheckCircle2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Tooltip from '../common/Tooltip';
import { useAuth } from '../../contexts/AuthContext';
import { useUi } from '../../contexts/UiContext';
import { useToast } from '../../contexts/ToastContext';
import ProfileSettingsModal from './ProfileSettingsModal';
import clsx from 'clsx';

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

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
    <header className="sticky top-0 z-20 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 shadow-sm backdrop-blur-lg dark:bg-slate-950/95">
      <div className="mx-auto flex h-full w-full items-center justify-between gap-4 px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">Risk Register</h1>
              <p className="hidden text-[11px] font-bold text-slate-400 sm:block uppercase tracking-widest -mt-0.5">Enterprise Risk Management</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2" ref={panelRef}>
          <Tooltip text={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
            <button
              type="button"
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 p-2 text-slate-500 transition hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700 shadow-sm"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Enable light mode' : 'Enable dark mode'}
            >
              {darkMode ? <SunMedium size={16} /> : <Moon size={16} />}
            </button>
          </Tooltip>

          <div className="relative" ref={notifRef}>
            <Tooltip text="Notifications">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className={clsx(
                  "relative rounded-lg border p-2 transition shadow-sm",
                  notifOpen 
                    ? "bg-white dark:bg-slate-800 border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400" 
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 text-slate-500 hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700"
                )}
                aria-label="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-3 w-3 items-center justify-center rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-950 text-[8px] font-black text-white">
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
                      {notifications.map(n => (
                        <div 
                          key={n.id} 
                          onClick={() => {
                            if (n.link) {
                              navigate(n.link);
                              setNotifOpen(false);
                            }
                          }}
                          className={clsx(
                            "p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group relative",
                            n.link ? "cursor-pointer" : "",
                            !n.is_read ? "bg-blue-50/30 dark:bg-blue-500/5" : ""
                          )}
                        >
                          {!n.is_read && <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-blue-500" />}
                          <div className="flex gap-3">
                            <div className="flex-1 min-w-0">
                              <h4 className="text-[12px] font-bold text-slate-900 dark:text-white mb-0.5">{n.title}</h4>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">{n.message}</p>
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-2">
                                {new Date(n.created_at).toLocaleString()}
                              </p>
                            </div>
                            {!n.is_read && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  markAsRead(n.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-md transition-all self-start"
                                title="Mark as read"
                              >
                                <Check size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 align-middle transition hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700 overflow-hidden shadow-sm"
                aria-label="Open profile settings"
              >
                {user?.profile_picture ? (
                  <img 
                    src={user.profile_picture} 
                    alt="Profile" 
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-[11px] font-black text-white">
                    {initialsFromName(user?.user?.first_name ? `${user.user.first_name} ${user.user.last_name || ''}` : user?.user?.username || '')}
                  </span>
                )}
              </button>

              <ProfileSettingsModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
