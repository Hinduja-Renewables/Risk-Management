import { Bell, X, Check, CheckCircle2, AlertCircle, Clock, ShieldCheck, FileText, Info, Menu as MenuIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import Tooltip from '../common/Tooltip';
import { useAuth } from '../../contexts/AuthContext';
import { useUi } from '../../contexts/UiContext';
import { useToast } from '../../contexts/ToastContext';
import { useLiveRefresh } from '../../contexts/RealtimeContext';
import ProfileSettingsModal from './ProfileSettingsModal';
import PortfolioSwitcher from './PortfolioSwitcher';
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

// Overdue alerts arrive one per project. They collapse into a single entry
// rather than one row per project, both in the bell and in the toast.
const OVERDUE_GROUP_KEY = 'assessment-overdue';
const isOverdueNotification = (item) =>
  `${item?.title || ''}`.toLowerCase().includes('assessment overdue');

const overdueProjectCodes = (items) =>
  [...new Set(items.map((item) => item.project_code).filter(Boolean))];

const overdueSummary = (items) => {
  const codes = overdueProjectCodes(items);
  if (codes.length === 0) return `${items.length} assessments are past their due date.`;
  const shown = codes.slice(0, 8).join(', ');
  const rest = codes.length > 8 ? ` and ${codes.length - 8} more` : '';
  return `${codes.length} project${codes.length === 1 ? '' : 's'} past the assessment date: ${shown}${rest}.`;
};

const groupNotifications = (items) => {
  const groups = new Map();
  items.forEach((item) => {
    const key = isOverdueNotification(item)
      ? OVERDUE_GROUP_KEY
      : item.group_key || item.project_code || item.link || `notification:${item.id}`;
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
  const notifPanelRef = useRef(null);
  const navigate = useNavigate();
  // The mount fetch and the "socket just connected" resync fetch (useLiveRefresh
  // fires one on first connect too, not just reconnects) land within
  // milliseconds of each other -- collapse concurrent calls into one request
  // so the badge doesn't visibly flicker between two near-simultaneous fetches.
  const fetchInFlightRef = useRef(null);

  const fetchNotifications = () => {
    if (!user) return Promise.resolve();
    if (fetchInFlightRef.current) return fetchInFlightRef.current;
    fetchInFlightRef.current = doFetchNotifications().finally(() => {
      fetchInFlightRef.current = null;
    });
    return fetchInFlightRef.current;
  };

  const doFetchNotifications = async () => {
    try {
      const res = await axios.get('/api/in-app-notifications/');
      setNotifications(res.data);
      // One toast for the whole batch, and localStorage (not sessionStorage) so a
      // fresh login doesn't re-announce alerts this user has already been shown.
      // The full list always stays available under the bell.
      const unreadOverdue = res.data.filter(n => !n.is_read && isOverdueNotification(n));
      if (unreadOverdue.length > 0) {
        const storageKey = `seen_overdue_ids:${user?.user?.id ?? user?.id ?? 'me'}`;
        const seenOverdueIds = JSON.parse(localStorage.getItem(storageKey) || '[]');
        const newOverdue = unreadOverdue.filter(n => !seenOverdueIds.includes(n.id));
        if (newOverdue.length > 0) {
          pushToast({
            type: 'error',
            title: 'Assessment Overdue Alert',
            message: overdueSummary(newOverdue),
            duration: 2000,
          });
          localStorage.setItem(
            storageKey,
            // Cap the ledger so it can't grow without bound.
            JSON.stringify([...seenOverdueIds, ...newOverdue.map(n => n.id)].slice(-500)),
          );
        }
      }
    } catch (err) {
      console.error("Failed to fetch notifications");
    }
  };

  const [ringing, setRinging] = useState(false);

  useEffect(() => {
    fetchNotifications();
  }, [user]);

  // Pushed the moment the backend creates a notification -- no 60s wait.
  useLiveRefresh('notifications', (events) => {
    fetchNotifications();
    if (events.some((event) => event.created)) {
      setRinging(true);
      window.setTimeout(() => setRinging(false), 900);
    }
  });

  const markAsRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    try {
      await axios.post(`/api/in-app-notifications/${id}/mark_read/`);
    } catch (err) {
      fetchNotifications();
      pushToast({ type: 'error', title: 'Error', message: 'Failed to mark as read' });
    }
  };

  const markGroupAsRead = async (group) => {
    const groupItemIds = new Set(group.items.map((n) => n.id));
    setNotifications((prev) => prev.map((n) => (groupItemIds.has(n.id) ? { ...n, is_read: true } : n)));
    try {
      if (group.key === OVERDUE_GROUP_KEY) {
        await Promise.all(
          group.items
            .filter((n) => !n.is_read)
            .map((n) => axios.post(`/api/in-app-notifications/${n.id}/mark_read/`).catch(() => {}))
        );
      } else {
        await axios.post('/api/in-app-notifications/mark_group_read/', { group_key: group.key });
      }
    } catch (err) {
      console.error("Failed to mark group as read", err);
      fetchNotifications();
    }
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await axios.post('/api/in-app-notifications/mark_all_read/');
    } catch (e) {}
    fetchNotifications();
  };

  const unreadNotifications = notifications.filter((n) => !n.is_read);
  const unreadCount = unreadNotifications.length;
  const notificationGroups = groupNotifications(unreadNotifications);
  const previewGroups = notificationGroups.slice(0, 5);


  useEffect(() => {
    const onDocumentClick = (event) => {
      if (
        panelRef.current && !panelRef.current.contains(event.target) &&
        !event.target.closest?.('[data-profile-panel]')
      ) {
        setProfileOpen(false);
      }
      if (
        notifRef.current && !notifRef.current.contains(event.target) &&
        !(notifPanelRef.current && notifPanelRef.current.contains(event.target))
      ) {
        setNotifOpen(false);
      }
    };

    document.addEventListener('mousedown', onDocumentClick);
    return () => {
      document.removeEventListener('mousedown', onDocumentClick);
    };
  }, []);



  return (
    <header className="sticky top-0 z-[45] h-14 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-lg dark:border-slate-800 dark:bg-slate-950/95">
      <div className="flex h-full w-full items-center justify-between gap-4 px-5">
        <div className="flex h-full min-w-0 items-center">
          {/* Fixed width matches the sidebar's expanded width (w-52) minus this
              header's own left padding (px-5), so the separator below lines up
              exactly with the sidebar's right edge. */}
          <Link to="/" className="flex items-center shrink-0 lg:w-[188px]">
            <img
              src={darkMode ? CompanyLogoDark : CompanyLogoLight}
              alt="HR"
              className="h-8 object-contain shrink-0 mr-2"
            />
          </Link>
          <div className="hidden h-6 w-px bg-slate-200 dark:bg-slate-800 lg:block" />
          <div className="flex min-w-0 flex-col justify-center ml-3">
            <span className="hidden lg:block truncate text-[16px] font-bold tracking-tight text-slate-900 dark:text-white">
              Portfolio Risk Register
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2" ref={panelRef}>
          <PortfolioSwitcher />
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
                <Bell size={16} className={clsx(ringing && 'animate-bell-ring')} />
                {unreadCount > 0 && (
                  <span className={clsx(
                    "absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white ring-2 ring-white dark:ring-slate-950",
                    ringing && 'animate-badge-pop',
                  )}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            </Tooltip>

            {notifOpen && createPortal(
              <div
                ref={notifPanelRef}
                className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-900 animate-fade-in lg:inset-auto lg:top-16 lg:right-5 lg:w-[420px] lg:rounded-xl lg:shadow-2xl lg:border lg:border-slate-100 lg:dark:border-slate-800 lg:overflow-hidden"
              >
                <div className="py-2.5 px-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                  <div className="flex items-center gap-2 flex-nowrap whitespace-nowrap overflow-hidden">
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm tracking-tight leading-none">Notifications</h3>
                    {unreadCount > 0 && (
                      <span className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-black px-1.5 py-0.5 rounded-sm whitespace-nowrap shrink-0 flex items-center justify-center leading-none">
                        {unreadCount} New
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {unreadCount > 0 && (
                      <button onClick={markAllAsRead} className="text-xs font-semibold text-slate-500 hover:text-blue-600 transition-colors leading-none">
                        Mark all read
                      </button>
                    )}
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="lg:hidden p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                      aria-label="Close notifications"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
                <div className="flex-1 flex flex-col lg:max-h-[400px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">
                  {previewGroups.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-8 py-16">
                      <CheckCircle2 size={64} className="text-emerald-500 opacity-25" />
                      <p className="text-base font-black text-slate-500 dark:text-slate-300">You're all caught up!</p>
                      <p className="text-xs font-medium text-slate-400">No new notifications right now.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-50 dark:divide-slate-800/50">
                      {previewGroups.map((group) => {
                        const latest = group.items[0];
                        const isOverdue = group.key === OVERDUE_GROUP_KEY;
                        const { icon: Icon, color: iconColor, bg: iconBg } = getNotificationIcon(latest.title, latest.message);
                        
                        return (
                        <div 
                          key={group.key} 
                          onClick={async () => {
                            await markGroupAsRead(group);
                            if (group.link) {
                              navigate(group.link);
                              setNotifOpen(false);
                            }
                          }}
                          className="p-4 transition-colors group relative cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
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
                                  {isOverdue ? 'Assessment Overdue' : (latest.project_code ? `${latest.project_code}` : latest.title)}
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
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-[9px] font-black text-slate-300 dark:text-slate-600">
                                  {new Date(group.latest).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                markGroupAsRead(group);
                              }}
                              className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-md transition-all self-center"
                              title="Mark as read"
                            >
                              <Check size={14} />
                            </button>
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
              </div>,
              document.body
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
