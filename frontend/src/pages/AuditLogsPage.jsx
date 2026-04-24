import { useEffect, useState } from 'react';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { fetchAuditLogs } from '../services/evaluationService';
import { User, Key, Activity, Calendar } from 'lucide-react';

const ACTION_BADGES = {
  CREATE_EVALUATION: { label: 'Create', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' },
  UPDATE_EVALUATION: { label: 'Update', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
  LOCK_EVALUATION: { label: 'Lock', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
  OVERRIDE_SCORE: { label: 'Override', color: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' },
  MODIFY_WEIGHTAGE: { label: 'Config', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' },
  IMPORT_DATA: { label: 'Import', color: 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400' },
  EXPORT_DATA: { label: 'Export', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400' },
  USER_ROLE_CHANGE: { label: 'Role', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
  LOGIN: { label: 'Login', color: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300' },
};

const AuditLogsPage = () => {
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditFilter, setAuditFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAuditLogs().then((data) => {
      setAuditLogs(Array.isArray(data) ? data : []);
      setLoading(false);
    });
  }, []);

  const filteredLogs = auditFilter
    ? auditLogs.filter((log) => log.action === auditFilter)
    : auditLogs;

  const actionTypes = [...new Set(auditLogs.map((l) => l.action))];

  const formatTimestamp = (ts) => {
    const d = new Date(ts);
    return d.toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
    });
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageTitleBar title="Audit Logs" />

      <SectionCard
        title="System Audit Trail"
        id="audit-trail-card"
        rightNode={
          <div className="flex items-center gap-2">
            <select
              className="field-input w-auto text-[11px] py-1 px-2"
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              id="audit-filter"
            >
              <option value="">All Actions</option>
              {actionTypes.map((type) => (
                <option key={type} value={type}>{ACTION_BADGES[type]?.label || type}</option>
              ))}
            </select>
            <span className="text-[10px] text-enterprise-muted">{filteredLogs.length} entries</span>
          </div>
        }
      >
        <div className="space-y-0 overflow-y-auto">
          {filteredLogs.length === 0 ? (
            <div className="rounded-md border border-dashed border-enterprise-line p-12 text-center text-[12px] text-enterprise-muted bg-slate-50/30">
              No audit log entries found.
            </div>
          ) : null}
          {filteredLogs.map((log, index) => {
            const badge = ACTION_BADGES[log.action] || { label: log.action, color: 'bg-slate-100 text-slate-700' };

            return (
              <div key={log.id} className="flex gap-4 border-b border-enterprise-line py-4 last:border-b-0 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 px-3 rounded-lg transition-all duration-200">
                <div className="flex flex-col items-center pt-1.5 shink-0">
                  <div className="h-2.5 w-2.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                  <div className="w-px flex-1 bg-enterprise-line mt-2" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${badge.color}`}>
                      {badge.label}
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-enterprise-muted bg-slate-100/50 dark:bg-slate-800/50 px-2 py-0.5 rounded-md">
                        <Calendar size={12} className="opacity-70" />
                        {formatTimestamp(log.timestamp)}
                    </span>
                  </div>

                  <p className="text-[13px] font-semibold text-enterprise-text mb-2 leading-relaxed">{log.details}</p>

                  <div className="flex flex-wrap gap-4 text-[10px] text-enterprise-muted">
                    <span className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/40 px-2 py-1 rounded border border-enterprise-line/50">
                      <User size={12} className="text-blue-500" /> 
                      <span className="font-semibold">{log.user}</span>
                    </span>
                    <span className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/40 px-2 py-1 rounded border border-enterprise-line/50">
                      <Activity size={12} className="text-emerald-500" /> 
                      {log.ipAddress}
                    </span>
                    <span className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/40 px-2 py-1 rounded border border-enterprise-line/50 truncate max-w-[200px]" title={log.userAgent}>
                      <Key size={12} className="text-amber-500" /> 
                      {log.userAgent}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
};

export default AuditLogsPage;
