import { useEffect, useState } from 'react';
import PageTitleBar from '../../components/common/PageTitleBar';
import SectionCard from '../../components/common/SectionCard';
import Skeleton from '../../components/common/Skeleton';
import { fetchMetrics } from '../../services/evaluationService';
import { DIMENSIONS } from '../../constants/evaluationData';
import { TrendingUp, AlertTriangle, Users, Target } from 'lucide-react';

// ─── Sub-components ─────────────────────────────────────────────────────────

const MetricCard = ({ label, value, sub, icon: Icon, color = '#3b82f6' }) => (
  <div className="rounded-xl border border-enterprise-line bg-white p-4 transition-all hover:shadow-md dark:bg-slate-800/50">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs font-bold text-slate-500">{label}</p>
        <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">{value}</p>
        {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
      </div>
      {Icon && (
        <div className="rounded-lg p-2" style={{ backgroundColor: `${color}15` }}>
          <Icon size={20} style={{ color }} />
        </div>
      )}
    </div>
  </div>
);

const HorizontalBar = ({ items, maxValue }) => {
  const max = maxValue || Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 w-28 shrink-0 text-right truncate font-medium">{item.label}</span>
          <div className="flex-1 h-5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-5 rounded-full flex items-center px-2 transition-all duration-500"
              style={{ width: `${(item.value / max) * 100}%`, backgroundColor: item.color || '#3b82f6', minWidth: item.value > 0 ? '28px' : '0' }}
            >
              <span className="text-[10px] font-bold text-white leading-none">{item.value}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

const ProgressRing = ({ percent, size = 120 }) => {
  const r = size * 0.38;
  const c = Math.PI * 2 * r;
  const offset = c - (percent / 100) * c;
  const cx = size / 2;
  const cy = size / 2;
  const color = percent >= 75 ? '#10b981' : percent >= 50 ? '#f59e0b' : '#ef4444';

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-28 h-28 mx-auto">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--enfa-border)" strokeWidth="8" opacity="0.2" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth="8" strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round" transform={`rotate(-90 ${cx} ${cy})`} className="transition-all duration-700" />
      <text x={cx} y={cy + 2} textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-lg font-bold">{percent}%</text>
      <text x={cx} y={cy + 12} textAnchor="middle" className="fill-slate-400 text-[10px] font-medium uppercase tracking-widest">Complete</text>
    </svg>
  );
};

// ─── Executive Metrics Page ─────────────────────────────────────────────────

const ExecutiveMetricsPage = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetchMetrics()
      .then((response) => {
        if (mounted) {
          setData(response);
          setLoading(false);
        }
      })
      .catch(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14" />
        <div className="grid gap-3 md:grid-cols-4">
          <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Skeleton className="h-72" /><Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const deptBarItems = (data.departmentAverages || []).map((d, i) => ({
    label: d.department,
    value: d.avgScore,
    color: ['#3b82f6', '#8b5cf6', '#14b8a6', '#f97316', '#ef4444', '#ec4899', '#0ea5e9', '#84cc16'][i % 8],
  }));

  const mismatchItems = (data.mismatchByGrade || []);

  return (
    <div className="space-y-4">
      <PageTitleBar title="Executive Metrics" />

      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" id="metrics-kpi">
        <MetricCard label="Roles Evaluated" value={`${data.evaluated} / ${data.totalRoles}`} sub={`${data.completionPercent}% complete`} icon={Users} color="#3b82f6" />
        <MetricCard label="Average Score" value={data.averageScore} sub="Across all evaluated roles" icon={Target} color="#10b981" />
        <MetricCard label="Grade Mismatches" value={mismatchItems.length} sub="Roles needing grade review" icon={AlertTriangle} color="#f59e0b" />
        <MetricCard label="High Risk" value={(data.highRiskRoles || []).length} sub="Delta ≥ 2 grades" icon={TrendingUp} color="#ef4444" />
      </div>

      {/* Progress + Dept Averages */}
      <div className="grid gap-4 xl:grid-cols-[300px_1fr]">
        <SectionCard title="Evaluation Progress" id="metrics-progress">
          <div className="flex flex-col items-center py-4 gap-3">
            <ProgressRing percent={data.completionPercent} />
            <div className="text-center">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{data.evaluated} evaluated</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{data.totalRoles - data.evaluated} remaining</p>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Department Average Scores" id="metrics-dept-avg">
          <HorizontalBar items={deptBarItems} maxValue={100} />
        </SectionCard>
      </div>

      {/* Grade Mismatch Analysis */}
      <SectionCard title="Grade Mismatch Analysis" id="metrics-mismatch-table">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-separate border-spacing-0">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase font-bold tracking-tight">
                <th className="border-b border-slate-100 dark:border-slate-800 px-3 py-2.5 text-slate-500">Employee</th>
                <th className="border-b border-slate-100 dark:border-slate-800 px-3 py-2.5 text-center text-slate-500">Current Grade</th>
                <th className="border-b border-slate-100 dark:border-slate-800 px-3 py-2.5 text-center text-slate-500">Suggested Grade</th>
                <th className="border-b border-slate-100 dark:border-slate-800 px-3 py-2.5 text-center text-slate-500">Delta</th>
                <th className="border-b border-slate-100 dark:border-slate-800 px-3 py-2.5 text-center text-slate-500">Total Score</th>
                <th className="border-b border-slate-100 dark:border-slate-800 px-3 py-2.5 text-center text-slate-500 pr-3">Risk Level</th>
              </tr>
            </thead>
            <tbody>
              {mismatchItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-enterprise-muted">
                    No grade mismatches detected — all roles are aligned.
                  </td>
                </tr>
              ) : null}
              {mismatchItems.map((item, i) => {
                const absDelta = Math.abs(item.delta);
                const risk = absDelta >= 2 ? 'High' : 'Medium';
                const riskColor = absDelta >= 2 ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';

                return (
                  <tr key={i} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors group">
                    <td className="px-3 py-2 font-bold text-slate-900 dark:text-slate-100">{item.employeeName}</td>
                    <td className="px-3 py-2 text-center">
                      <span className="badge border bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-100 dark:border-slate-700">{item.currentGrade}</span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className="badge border bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-100 dark:border-blue-500/20">{item.suggestedGrade}</span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={clsx("badge border", riskColor)}>
                        {item.delta > 0 ? `+${item.delta}` : item.delta}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center font-bold text-sm">{item.totalScore}</td>
                    <td className="px-3 py-2 text-center pr-3">
                      <span className={clsx("badge border", riskColor)}>{risk}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* High Risk Roles */}
      {(data.highRiskRoles || []).length > 0 && (
        <SectionCard title="High Risk Roles (Delta ≥ 2)" id="metrics-high-risk">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.highRiskRoles.map((role) => (
              <div key={role.id || role.employeeName} className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:border-rose-800 dark:bg-rose-950/20">
                <p className="text-sm font-bold text-rose-800 dark:text-rose-300">{role.employeeName}</p>
                <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{role.role || role.designation} • {role.department}</p>
                <div className="mt-3 flex gap-3 text-xs font-medium">
                  <span>Score: <strong className="text-rose-900 dark:text-rose-200">{role.totalScore}</strong></span>
                  <span>Curr: <strong className="text-rose-900 dark:text-rose-200">{role.currentGrade}</strong></span>
                  <span>Sug: <strong className="text-rose-900 dark:text-rose-200">{role.suggestedGrade}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
};

export default ExecutiveMetricsPage;
