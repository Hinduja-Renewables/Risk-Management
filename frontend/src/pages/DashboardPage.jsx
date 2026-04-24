import { useEffect, useState } from 'react';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { fetchDashboardData } from '../services/dashboardService';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';
import { ROUTES } from '../constants/routes';
import { 
  Users, 
  Star, 
  AlertTriangle, 
  CheckCircle2, 
  LayoutGrid
} from 'lucide-react';

// ─── Pure SVG Chart Components ──────────────────────────────────────────────

const KpiCard = ({ label, value, sub, icon: Icon, theme = 'blue' }) => {
  const themes = {
    emerald: 'text-emerald-600 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/60 bg-emerald-50/30 dark:bg-emerald-950/10',
    blue: 'text-blue-600 dark:text-blue-400 border-blue-200/60 dark:border-blue-800/60 bg-blue-50/30 dark:bg-blue-950/10',
    amber: 'text-amber-600 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/60 bg-amber-50/30 dark:bg-amber-950/10',
    indigo: 'text-indigo-600 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-800/60 bg-indigo-50/30 dark:bg-indigo-950/10',
  };
  const themeStyles = themes[theme] || themes.blue;

  return (
    <div className={`relative overflow-hidden rounded-xl border p-4 transition-all duration-300 hover:shadow-md group bg-white dark:bg-slate-900/40 ${themeStyles.split(' ').slice(2).join(' ')}`}>
      <div className="flex items-start justify-between min-w-0">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-enterprise-muted opacity-70 truncate">{label}</p>
          <p className="mt-1 text-[26px] font-extrabold tracking-tight text-enterprise-text leading-none">{value}</p>
          {sub && <p className="mt-1.5 text-[10px] font-medium text-enterprise-muted opacity-80 truncate">{sub}</p>}
        </div>
        {Icon && (
          <div className={`shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6 ${themeStyles.split(' ').slice(0, 2).join(' ')}`}>
            <Icon size={18} />
          </div>
        )}
      </div>
    </div>
  );
};

const BarChart = ({ data, maxValue, height = 180, barColor = '#10b981' }) => {
  if (!data.length) return null;
  const w = 500;
  const barW = (w - 60) / data.length - 4;
  const chartH = height - 30;
  const max = maxValue || Math.max(...data.map((d) => d.count), 1);

  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" role="img" aria-label="Score distribution chart">
      {/* Grid lines */}
      {[0, 0.25, 0.5, 0.75, 1].map((pct) => (
        <g key={pct}>
          <line x1="40" y1={chartH - pct * (chartH - 10)} x2={w - 10} y2={chartH - pct * (chartH - 10)} stroke="var(--enfa-border)" strokeWidth="0.5" strokeDasharray="3,3" />
          <text x="36" y={chartH - pct * (chartH - 10) + 3} textAnchor="end" className="fill-slate-400 text-[7px]">{Math.round(max * pct)}</text>
        </g>
      ))}
      {/* Bars */}
      {data.map((d, i) => {
        const barH = max > 0 ? (d.count / max) * (chartH - 10) : 0;
        const x = 44 + i * (barW + 4);
        return (
          <g key={d.range || d.label || i}>
            <rect x={x} y={chartH - barH} width={barW} height={barH} rx="3" fill={d.color || barColor} opacity="0.85" className="transition-all duration-300 hover:opacity-100">
              <title>{`${d.range || d.label}: ${d.count}`}</title>
            </rect>
            <text x={x + barW / 2} y={chartH + 12} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[6px]">{d.range || d.label}</text>
            {d.count > 0 && <text x={x + barW / 2} y={chartH - barH - 3} textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[6px] font-semibold">{d.count}</text>}
          </g>
        );
      })}
    </svg>
  );
};


const DonutChart = ({ items, size = 200 }) => {
  const palette = ['#3b82f6', '#8b5cf6', '#14b8a6', '#f97316', '#ef4444', '#0ea5e9', '#ec4899', '#84cc16'];
  const total = items.reduce((s, d) => s + d.count, 0) || 1;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.38;
  let cumAngle = -Math.PI / 2;

  return (
    <div className="flex items-center gap-6">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-48 h-48 shrink-0" role="img" aria-label="Department breakdown">
        {items.map((item, idx) => {
          const angle = (item.count / total) * Math.PI * 2;
          const x1 = cx + r * Math.cos(cumAngle);
          const y1 = cy + r * Math.sin(cumAngle);
          cumAngle += angle;
          const x2 = cx + r * Math.cos(cumAngle);
          const y2 = cy + r * Math.sin(cumAngle);
          const large = angle > Math.PI ? 1 : 0;
          const color = palette[idx % palette.length];
          return (
            <path
              key={item.department || item.label}
              d={`M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} Z`}
              fill={color}
              opacity="0.85"
              className="hover:opacity-100 transition-opacity"
            >
              <title>{`${item.department || item.label}: ${item.count}`}</title>
            </path>
          );
        })}
        <circle cx={cx} cy={cy} r={r * 0.55} fill="var(--enfa-panel)" />
        <text x={cx} y={cy - 4} textAnchor="middle" className="fill-slate-400 text-[6px] font-medium">Total</text>
        <text x={cx} y={cy + 6} textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[9px] font-bold">{total}</text>
      </svg>
      <ul className="space-y-1.5 flex-1 min-w-0">
        {items.map((item, idx) => (
          <li key={item.department || item.label} className="flex items-center gap-2 text-[11px]">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: palette[idx % palette.length] }} />
            <span className="text-enterprise-muted leading-tight">{item.department || item.label}</span>
            <strong className="text-enterprise-text ml-auto pl-2">{item.count}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
};

const ProgressRing = ({ percent, size = 140, label }) => {
  const r = size * 0.38;
  const c = Math.PI * 2 * r;
  const offset = c - (percent / 100) * c;
  const cx = size / 2;
  const cy = size / 2;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-36 h-36">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--enfa-border)" strokeWidth="6" opacity="0.15" />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#10b981" strokeWidth="6" strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round" transform={`rotate(-90 ${cx} ${cy})`} className="transition-all duration-700" />
        <text x={cx} y={cy + 2} textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[18px] font-bold">{percent}%</text>
      </svg>
      {label && <p className="mt-1 text-[11px] text-enterprise-muted text-center font-medium">{label}</p>}
    </div>
  );
};

const GradeBadge = ({ grade, delta }) => {
  let color = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
  if (delta > 0) color = 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
  if (delta >= 2) color = 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400';
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${color}`}>{grade}</span>;
};

// ─── Dashboard Page ─────────────────────────────────────────────────────────

const DashboardPage = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetchDashboardData()
      .then((response) => {
        if (mounted) {
          setData(response);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-16" />
        <div className="grid gap-3 md:grid-cols-4">
          <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Skeleton className="h-64" /><Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-4">
      <PageTitleBar
        title="Dashboard"
        rightNode={
          (user?.isCEO || user?.permissions?.['Start Evaluation']?.edit) && (
            <div className="flex items-center gap-2">
              <Link to={ROUTES.START_EVALUATION} className="btn-primary" id="start-evaluation-btn">
                + New Evaluation
              </Link>
            </div>
          )
        }
      />

      {/* KPI Cards Row */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" id="kpi-cards">
        <KpiCard label="Total Roles" value={data.totalRoles} sub={`${data.evaluated} evaluated`} icon={LayoutGrid} theme="emerald" />
        <KpiCard label="Average Score" value={data.avgScore} sub="Out of 100" icon={Star} theme="blue" />
        <KpiCard label="Grade Mismatches" value={data.mismatchCount} sub={`${data.mismatchPercent}% of evaluated`} icon={AlertTriangle} theme="amber" />
        <KpiCard label="Completion" value={`${data.completionPercent}%`} sub={`${data.evaluated} / ${data.totalRoles} roles`} icon={CheckCircle2} theme="indigo" />
      </div>

      {/* Analytics: Score & Grade Distribution */}
      <div className="grid gap-3 xl:grid-cols-[1.5fr_1fr]">
        <SectionCard title="Score Distribution" id="score-distribution-card">
          <BarChart
            data={data.scoreDistribution || []}
            maxValue={null}
            height={240}
            barColor="#10b981"
          />
        </SectionCard>

        <SectionCard title="Grade Distribution" id="grade-distribution-card">
          <BarChart
            data={(data.gradeDistribution || []).map((g) => ({ range: g.grade, count: g.count, color: '#6366f1' }))}
            maxValue={null}
            height={360}
            barColor="#6366f1"
          />
        </SectionCard>
      </div>

      {/* Overview: Department Breakdown & Completion */}
      <div className="grid gap-3 xl:grid-cols-[1.3fr_1fr]">
        <SectionCard title="Department Breakdown" id="department-chart-card">
          <DonutChart items={data.departmentBreakdown || []} />
        </SectionCard>

        <SectionCard title="Evaluation Completion" id="completion-card">
          <div className="flex items-center justify-center gap-8 py-4">
            <ProgressRing percent={data.completionPercent} label="Overall Progress" />
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="text-[12px] text-enterprise-muted">Evaluated</span>
                <strong className="text-[12px] text-enterprise-text ml-auto">{data.evaluated}</strong>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-slate-300" />
                <span className="text-[12px] text-enterprise-muted">Remaining</span>
                <strong className="text-[12px] text-enterprise-text ml-auto">{data.totalRoles - data.evaluated}</strong>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-amber-500" />
                <span className="text-[12px] text-enterprise-muted">Mismatches</span>
                <strong className="text-[12px] text-enterprise-text ml-auto">{data.mismatchCount}</strong>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Recent Activity: Full Width */}
      <SectionCard title="Recent Evaluations" id="recent-evaluations-card">
        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
          {(data.recentEvaluations || []).map((e) => (
            <Link
              key={e.id}
              to={ROUTES.EVALUATION_DETAIL.replace(':id', e.id)}
              className="flex items-center justify-between rounded-lg border border-enterprise-line bg-slate-50 px-3 py-2.5 transition hover:bg-slate-100 dark:bg-slate-800/50 dark:hover:bg-slate-700/50"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-enterprise-text truncate">{e.employeeName}</p>
                <p className="text-[11px] text-enterprise-muted">{e.role || e.designation} • {e.department}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0 ml-3">
                <div className="text-right">
                  <p className="text-[14px] font-bold text-enterprise-text">{e.totalScore}</p>
                  <p className="text-[10px] text-enterprise-muted">score</p>
                </div>
                <GradeBadge grade={e.suggestedGrade} delta={e.delta} />
              </div>
            </Link>
          ))}
          {(!data.recentEvaluations || data.recentEvaluations.length === 0) && (
            <div className="rounded-md border border-dashed border-enterprise-line p-6 text-center text-[12px] text-enterprise-muted">
              No evaluations yet. {(user?.isCEO || user?.permissions?.['Start Evaluation']?.edit) && (
                <Link to={ROUTES.START_EVALUATION} className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">Start one now</Link>
              )}
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
};

export default DashboardPage;
