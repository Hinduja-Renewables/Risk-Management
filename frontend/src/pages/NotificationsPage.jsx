import { useEffect, useMemo, useState } from 'react';
import { Bell, Check, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import clsx from 'clsx';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import { useToast } from '../contexts/ToastContext';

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
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/in-app-notifications/');
      setNotifications(res.data);
    } catch (err) {
      pushToast({ type: 'error', title: 'Error', message: 'Failed to load notifications.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const grouped = useMemo(() => groupNotifications(notifications), [notifications]);

  const markAsRead = async (id) => {
    try {
      await axios.post(`/api/in-app-notifications/${id}/mark_read/`);
      setNotifications((prev) => prev.map((item) => item.id === id ? { ...item, is_read: true } : item));
    } catch (err) {
      pushToast({ type: 'error', title: 'Error', message: 'Failed to mark notification as read.' });
    }
  };

  return (
    <div className="space-y-4 animate-slide-in">
      <PageTitleBar title="Notifications" subtitle="Project alerts, approvals, and overdue assessments" />
      <SectionCard title="All Notifications" noPadding className="border border-slate-200 shadow-sm rounded-md">
        {loading ? (
          <div className="p-8 text-sm font-bold text-slate-400">Loading notifications...</div>
        ) : grouped.length === 0 ? (
          <div className="p-10 text-center text-slate-400 flex flex-col items-center">
            <CheckCircle2 size={28} className="mb-2 opacity-30" />
            <p className="text-[12px] font-bold uppercase tracking-widest">No notifications</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {grouped.map((group) => {
              const unreadCount = group.items.filter((item) => !item.is_read).length;
              return (
                <div key={group.key} className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => group.link && navigate(group.link)}
                      className="flex min-w-0 items-center gap-3 text-left"
                    >
                      <div className={clsx(
                        "h-10 w-10 rounded-lg flex items-center justify-center shrink-0",
                        unreadCount ? "bg-blue-100 text-blue-600" : "bg-slate-100 text-slate-400"
                      )}>
                        <Bell size={17} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">{group.title}</h3>
                          {group.items.length > 1 && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-500">
                              {group.items.length}
                            </span>
                          )}
                          {unreadCount > 0 && (
                            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-black text-blue-600">
                              {unreadCount} new
                            </span>
                          )}
                        </div>
                        {group.projectName && <p className="text-[11px] font-bold text-slate-400">{group.projectName}</p>}
                      </div>
                    </button>
                  </div>
                  <div className="mt-3 space-y-2">
                    {group.items.map((notification) => (
                      <div
                        key={notification.id}
                        className={clsx(
                          "rounded-md border p-3 flex items-start justify-between gap-3",
                          notification.is_read
                            ? "border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900"
                            : "border-blue-100 bg-blue-50/60 dark:border-blue-500/20 dark:bg-blue-500/10"
                        )}
                      >
                        <div>
                          <p className="text-[12px] font-black text-slate-800 dark:text-slate-100">{notification.title}</p>
                          <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">{notification.message}</p>
                          <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                            {new Date(notification.created_at).toLocaleString()}
                          </p>
                        </div>
                        {!notification.is_read && (
                          <button
                            type="button"
                            onClick={() => markAsRead(notification.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-bold text-blue-600 shadow-sm hover:bg-blue-50 dark:bg-slate-800"
                          >
                            <Check size={13} /> Read
                          </button>
                        )}
                      </div>
                    ))}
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
