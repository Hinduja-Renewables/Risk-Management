import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Check, CheckCircle2, AlertCircle, Clock, ShieldCheck, FileText, Info, Mail } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import clsx from 'clsx';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import { useToast } from '../contexts/ToastContext';
import { useLiveRefresh } from '../contexts/RealtimeContext';

const getNotificationIcon = (title, message) => {
  const content = `${title} ${message}`.toLowerCase();
  if (content.includes('overdue') || content.includes('urgent')) return { icon: AlertCircle, color: 'text-rose-500', bg: 'bg-rose-50 dark:bg-rose-500/10' };
  if (content.includes('approve') || content.includes('accepted')) return { icon: ShieldCheck, color: 'text-emerald-500', bg: 'bg-emerald-50 dark:bg-emerald-500/10' };
  if (content.includes('reject')) return { icon: CheckCircle2, color: 'text-rose-500', bg: 'bg-rose-50 dark:bg-rose-500/10' };
  if (content.includes('project') || content.includes('risk')) return { icon: FileText, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-500/10' };
  if (content.includes('reminder') || content.includes('time')) return { icon: Clock, color: 'text-amber-500', bg: 'bg-amber-50 dark:bg-amber-500/10' };
  return { icon: Info, color: 'text-slate-400', bg: 'bg-slate-50 dark:bg-slate-800' };
};

// Approval/rejection emails append " Comment: <text>" / " Reason: <text>" to the
// message (see email_utils.py notify_approval_to_requester / notify_rejection) --
// pull that out so it can be rendered as its own highlighted block instead of
// blending into the paragraph.
const splitReviewComment = (message) => {
  const match = /^(.*?)\s+(Comment|Reason):\s*(.+)$/s.exec(message || '');
  if (!match) return { base: message, label: null, comment: null };
  return { base: match[1], label: match[2], comment: match[3] };
};

const groupNotifications = (notifications) => {
  const groups = new Map();
  notifications.forEach((notification) => {
    const key = notification.group_key || notification.project_code || notification.link || `notification:${notification.id}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        title: notification.project_code ? `${notification.project_code} notifications` : notification.title,
        link: notification.link,
        projectName: notification.project_name,
        items: [],
        latest: notification.created_at,
      });
    }
    const group = groups.get(key);
    group.items.push(notification);
    if (new Date(notification.created_at) > new Date(group.latest)) {
      group.latest = notification.created_at;
      group.link = notification.link || group.link;
    }
  });
  return Array.from(groups.values()).sort((a, b) => new Date(b.latest) - new Date(a.latest));
};

const NotificationsPage = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('unread'); // 'unread' | 'all'
  const [emailingSummary, setEmailingSummary] = useState(false);
  const { pushToast } = useToast();
  const navigate = useNavigate();
  // Mount fetch + the live-refresh resync fetch on first socket connect land
  // within milliseconds of each other -- collapse concurrent calls into one.
  const fetchInFlightRef = useRef(null);

  const fetchNotifications = (silent = false) => {
    if (fetchInFlightRef.current) return fetchInFlightRef.current;
    if (!silent) setLoading(true);
    fetchInFlightRef.current = axios.get('/api/in-app-notifications/')
      .then((res) => setNotifications(res.data))
      .catch(() => pushToast({ type: 'error', title: 'Error', message: 'Failed to load notifications.' }))
      .finally(() => {
        setLoading(false);
        fetchInFlightRef.current = null;
      });
    return fetchInFlightRef.current;
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  useLiveRefresh('notifications', () => fetchNotifications(true));

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const filteredNotifications = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n) => !n.is_read);
    }
    return notifications;
  }, [notifications, filter]);

  const grouped = useMemo(() => groupNotifications(filteredNotifications), [filteredNotifications]);

  const markAsRead = async (id) => {
    setNotifications((prev) => prev.map((item) => (item.id === id ? { ...item, is_read: true } : item)));
    try {
      await axios.post(`/api/in-app-notifications/${id}/mark_read/`);
    } catch (err) {
      fetchNotifications();
      pushToast({ type: 'error', title: 'Error', message: 'Failed to mark notification as read.' });
    }
  };

  const markGroupAsRead = async (group) => {
    const itemIds = new Set(group.items.map((n) => n.id));
    setNotifications((prev) => prev.map((item) => (itemIds.has(item.id) ? { ...item, is_read: true } : item)));
    try {
      await axios.post('/api/in-app-notifications/mark_group_read/', { group_key: group.key });
    } catch (err) {
      console.error('Failed to mark group read', err);
      fetchNotifications();
    }
  };

  const emailMySummary = async () => {
    setEmailingSummary(true);
    try {
      const res = await axios.post('/api/in-app-notifications/email_me_summary/');
      pushToast({
        type: res.data.sent ? 'success' : 'info',
        title: res.data.sent ? 'Summary sent' : 'Nothing to send',
        message: res.data.detail,
      });
    } catch (err) {
      pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to email your summary.' });
    } finally {
      setEmailingSummary(false);
    }
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
    try {
      await axios.post('/api/in-app-notifications/mark_all_read/');
    } catch (e) {}
    fetchNotifications();
  };

  return (
    <div className="space-y-4 animate-slide-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageTitleBar title="Notifications" subtitle="Project alerts, approvals, and overdue assessments" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={emailMySummary}
            disabled={emailingSummary}
            className="inline-flex items-center gap-1.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
          >
            {emailingSummary ? (
              <div className="h-3.5 w-3.5 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin" />
            ) : (
              <Mail size={14} className="text-blue-600 dark:text-blue-400" />
            )}
            Email me my summary
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="inline-flex items-center gap-1.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <Check size={14} className="text-blue-600 dark:text-blue-400" />
              Mark all as read
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={clsx(
            'inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-bold transition-colors',
            filter === 'unread'
              ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          )}
        >
          <span>Unread</span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-blue-600 px-1.5 py-0.2 text-[10px] font-black text-white">
              {unreadCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={clsx(
            'inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-bold transition-colors',
            filter === 'all'
              ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          )}
        >
          <span>All</span>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 text-[10px] font-black text-slate-500">
            {notifications.length}
          </span>
        </button>
      </div>

      <SectionCard
        title={filter === 'unread' ? 'Unread Notifications' : 'All Notifications'}
        noPadding
        className="border border-enterprise-line shadow-sm rounded-md"
      >
        {loading ? (
          <div className="p-8 text-sm font-bold text-slate-400">Loading notifications...</div>
        ) : grouped.length === 0 ? (
          <div className="p-10 text-center text-slate-400 flex flex-col items-center">
            <CheckCircle2 size={28} className="mb-2 opacity-30 text-emerald-500" />
            <p className="text-[12px] font-bold">
              {filter === 'unread' ? "You're all caught up! No unread notifications." : 'No notifications'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {grouped.map((group) => {
              const unreadInGroup = group.items.filter((item) => !item.is_read).length;
              return (
                <div key={group.key} className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={async () => {
                        if (unreadInGroup > 0) {
                          await markGroupAsRead(group);
                        }
                        if (group.link) navigate(group.link);
                      }}
                      className="flex min-w-0 items-center gap-4 text-left group cursor-pointer"
                    >
                      <div
                        className={clsx(
                          'h-12 w-12 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 shadow-sm',
                          unreadInGroup
                            ? getNotificationIcon(group.items[0].title, group.items[0].message).bg
                            : 'bg-slate-100 dark:bg-slate-800'
                        )}
                      >
                        {(() => {
                          const { icon: Icon, color: iconColor } = getNotificationIcon(
                            group.items[0].title,
                            group.items[0].message
                          );
                          return <Icon size={20} className={unreadInGroup ? iconColor : 'text-slate-400'} />;
                        })()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <h3 className="text-[15px] font-black text-slate-900 dark:text-white truncate tracking-tight">
                            {group.title}
                          </h3>
                          {group.items.length > 1 && (
                            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-black text-slate-500">
                              {group.items.length}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {group.projectName && (
                            <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500">
                              {group.projectName}
                            </p>
                          )}
                          {unreadInGroup > 0 && <span className="h-1 w-1 rounded-full bg-blue-500"></span>}
                          {unreadInGroup > 0 && (
                            <span className="text-[11px] font-black text-blue-600 dark:text-blue-400 tracking-tight">
                              {unreadInGroup} new alert{unreadInGroup > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </div>
                  <div className="mt-4 space-y-3 pl-14">
                    {group.items.map((notification) => {
                      const { icon: Icon, color: iconColor, bg: iconBg } = getNotificationIcon(
                        notification.title,
                        notification.message
                      );
                      const itemLink = notification.link || group.link;
                      const { base: messageBase, label: commentLabel, comment: reviewComment } = splitReviewComment(notification.message);

                      return (
                        <div
                          key={notification.id}
                          onClick={async () => {
                            if (!notification.is_read) {
                              await markAsRead(notification.id);
                            }
                            if (itemLink) {
                              navigate(itemLink);
                            }
                          }}
                          className={clsx(
                            'rounded-lg border p-4 flex items-start justify-between gap-4 transition-all hover:shadow-sm',
                            itemLink || !notification.is_read ? 'cursor-pointer' : '',
                            notification.is_read
                              ? 'border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900/50'
                              : 'border-blue-100 bg-blue-50/30 dark:border-blue-500/10 dark:bg-blue-500/5'
                          )}
                        >
                          <div className="flex gap-4">
                            <div
                              className={clsx(
                                'h-10 w-10 shrink-0 rounded-lg flex items-center justify-center',
                                iconBg,
                                iconColor
                              )}
                            >
                              <Icon size={18} />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <p className="text-[13px] font-bold text-slate-800 dark:text-slate-100">
                                  {notification.title}
                                </p>
                                {!notification.is_read && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]"></span>
                                )}
                              </div>
                              <p className="text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
                                {messageBase}
                              </p>
                              {reviewComment && (
                                <div
                                  className={clsx(
                                    'mt-2 rounded-md border-l-4 px-3 py-2 text-[12px] leading-relaxed',
                                    commentLabel === 'Reason'
                                      ? 'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-500/60 dark:bg-rose-500/10 dark:text-rose-300'
                                      : 'border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500/60 dark:bg-emerald-500/10 dark:text-emerald-300'
                                  )}
                                >
                                  <span className="font-black uppercase tracking-wide text-[10px]">{commentLabel}: </span>
                                  {reviewComment}
                                </div>
                              )}
                              <p className="mt-2 text-[10px] font-bold text-slate-400">
                                {new Date(notification.created_at).toLocaleString()}
                              </p>
                            </div>
                          </div>
                          {!notification.is_read && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markAsRead(notification.id);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-blue-600 shadow-sm hover:bg-blue-50 dark:bg-slate-800 dark:border-slate-700 dark:text-blue-400 dark:hover:bg-slate-700 transition-colors shrink-0"
                            >
                              <Check size={13} /> Mark as read
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default NotificationsPage;

