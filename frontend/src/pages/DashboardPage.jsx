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
import clsx from 'clsx';

// ─── Pure SVG Chart Components ──────────────────────────────────────────────

const KpiCard = ({ label, value, sub, icon: Icon, theme = 'rose' }) => {
  const themes = {
    rose: { bg: 'bg-[#fef2f2]', icon: 'text-[#ef4444]' },
    emerald: { bg: 'bg-[#f0fdf4]', icon: 'text-[#10b981]' },
    blue: { bg: 'bg-[#eff6ff]', icon: 'text-[#3b82f6]' },
    amber: { bg: 'bg-[#fffbeb]', icon: 'text-[#f59e0b]' },
    indigo: { bg: 'bg-[#eef2ff]', icon: 'text-[#6366f1]' },
  };
  const style = themes[theme] || themes.rose;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] border border-[#f1f5f9] dark:border-slate-800 flex flex-col min-h-[110px] relative transition-all duration-300">
      <div className="flex justify-between items-start mb-1">
        <h4 className="text-xs font-bold text-slate-500 leading-tight pt-1">
          {label}
        </h4>
        {Icon && (
          <div className={clsx("p-2 rounded-lg", style.bg, style.icon)}>
            <Icon size={16} strokeWidth={2.5} />
          </div>
        )}
      </div>
      
      <div className="mt-auto">
        <p className="text-2xl font-bold text-[#1e293b] dark:text-white leading-none mb-1.5">
          {value}
        </p>
        {sub && (
          <p className="text-xs font-bold text-emerald-700 mt-0.5">
            {sub}
          </p>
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
          <line x1="40" y1={chartH - pct * (chartH - 10)} x2={w - 10} y2={chartH - pct * (chartH - 10)} stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="0.5" strokeDasharray="3,3" />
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
        <circle cx={cx} cy={cy} r={r * 0.55} fill="currentColor" className="text-white dark:text-slate-900" />
        <text x={cx} y={cy - 4} textAnchor="middle" className="fill-slate-400 text-[6px] font-medium">Total</text>
        <text x={cx} y={cy + 6} textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[10px] font-bold">{total}</text>
      </svg>
      <ul className="space-y-1.5 flex-1 min-w-0">
        {items.map((item, idx) => (
          <li key={item.department || item.label} className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: palette[idx % palette.length] }} />
            <span className="text-slate-500 dark:text-slate-400 leading-tight truncate">{item.department || item.label}</span>
            <strong className="text-slate-700 dark:text-slate-200 ml-auto pl-2">{item.count}</strong>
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
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="6" />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#10b981" strokeWidth="6" strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round" transform={`rotate(-90 ${cx} ${cy})`} className="transition-all duration-700" />
        <text x={cx} y={cy + 2} textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-xl font-bold">{percent}%</text>
      </svg>
      {label && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 text-center font-medium">{label}</p>}
    </div>
  );
};

const GradeBadge = ({ grade, delta }) => {
  let color = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
  if (delta > 0) color = 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
  if (delta >= 2) color = 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400';
  return <span className={clsx("badge border", color)}>{grade}</span>;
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
                + Evaluation
              </Link>
            </div>
          )
        }
      />

      {/* KPI Cards Row */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" id="kpi-cards">
        <KpiCard label="Total Roles" value={data.totalRoles} sub="Cross-Dept Analysis" icon={LayoutGrid} theme="indigo" />
        <KpiCard label="Mean Score" value={data.avgScore} sub="Active Evaluations" icon={Star} theme="blue" />
        <KpiCard label="Critical Mismatches" value={data.mismatchCount} sub="Immediate Review" icon={AlertTriangle} theme="rose" />
        <KpiCard label="Completion" value={`${data.completionPercent}%`} sub="Census Progress" icon={CheckCircle2} theme="emerald" />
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
                <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span className="text-xs text-slate-500 dark:text-slate-400">Evaluated</span>
                <strong className="text-xs text-slate-700 dark:text-slate-200 ml-auto">{data.evaluated}</strong>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                <span className="text-xs text-slate-500 dark:text-slate-400">Remaining</span>
                <strong className="text-xs text-slate-700 dark:text-slate-200 ml-auto">{data.totalRoles - data.evaluated}</strong>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                <span className="text-xs text-slate-500 dark:text-slate-400">Mismatches</span>
                <strong className="text-xs text-slate-700 dark:text-slate-200 ml-auto">{data.mismatchCount}</strong>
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
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{e.employeeName}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{e.role || e.designation} • {e.department}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0 ml-3">
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{e.totalScore}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">score</p>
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
