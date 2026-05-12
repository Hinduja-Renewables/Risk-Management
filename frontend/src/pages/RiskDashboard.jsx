import { useEffect, useState } from 'react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { AlertCircle, TrendingUp, TrendingDown, Minus, ArrowRight, ShieldAlert, Zap, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, AreaChart, Area } from 'recharts';

const PortfolioChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    const chartData = data.map(d => ({
        name: d.name,
        'Avg Score': Number(d.avg_score)
    }));

    const getBarColor = (score) => {
        if (score >= 20) return '#e11d48'; // Rose 600
        if (score >= 13) return '#ef4444'; // Red 500
        if (score >= 7) return '#f59e0b'; // Amber 500
        return '#10b981'; // Emerald 500
    };


    return (
        <div className="flex-1 min-h-[320px] w-full px-4 py-2">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 10, left: -25, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" vertical={false} />
                    <XAxis 
                        dataKey="name" 
                        tick={{ fill: '#64748b', fontSize: 9, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={{ stroke: '#e2e8f0' }}
                    />
                    <YAxis 
                        tick={{ fill: '#94a3b8', fontSize: 9, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                    />
                    <Tooltip 
                        cursor={{ fill: '#f8fafc' }}
                        contentStyle={{ 
                            backgroundColor: '#ffffff', 
                            border: '1px solid #e2e8f0', 
                            borderRadius: '6px',
                            boxShadow: '0 4px 12px -2px rgb(0 0 0 / 0.05)',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: '#0f172a'
                        }}
                    />
                    <Bar dataKey="Avg Score" radius={[4, 4, 0, 0]} maxBarSize={32}>
                        {chartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={getBarColor(entry['Avg Score'])} />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const IntensityChart = ({ data }) => {
    if (!data || data.length === 0) return null;
    const chartData = data.map(c => ({
        name: c.name.replace(' Risk', ''),
        'Intensity': Number(c.avg_score)
    }));

    return (
        <div className="flex-1 min-h-[240px] w-full px-2 py-2">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 15, right: 10, left: -25, bottom: -10 }}>
                    <defs>
                        <linearGradient id="colorIntensity" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02}/>
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" vertical={false} />
                    <XAxis 
                        dataKey="name" 
                        tick={{ fill: '#94a3b8', fontSize: 8, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: '#f1f5f9' }}
                    />
                    <YAxis 
                        tick={{ fill: '#cbd5e1', fontSize: 8, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                    />
                    <Tooltip 
                        cursor={{ stroke: '#f1f5f9', strokeWidth: 1 }}
                        contentStyle={{ 
                            backgroundColor: '#ffffff', 
                            border: '1px solid #f1f5f9', 
                            borderRadius: '4px',
                            boxShadow: '0 2px 8px -2px rgb(0 0 0 / 0.05)',
                            fontSize: '10px',
                            fontWeight: 700
                        }}
                    />
                    <Area type="monotone" dataKey="Intensity" stroke="#2563eb" strokeWidth={2} fillOpacity={1} fill="url(#colorIntensity)" />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
};

const DeptComplianceChart = ({ data }) => {
    if (!data || data.length === 0) return null;
    const chartData = data.map(d => ({
        name: d.department,
        'Missing Justification': d.missing_justification,
        'Missing Mitigation': d.missing_mitigation
    }));

    return (
        <div className="flex-1 min-h-[240px] w-full px-2 py-2">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 15, right: 10, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" vertical={false} />
                    <XAxis 
                        dataKey="name" 
                        tick={{ fill: '#94a3b8', fontSize: 8, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: '#f1f5f9' }}
                    />
                    <YAxis 
                        tick={{ fill: '#cbd5e1', fontSize: 8, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                    />
                    <Tooltip 
                        contentStyle={{ 
                            backgroundColor: '#ffffff', 
                            border: '1px solid #f1f5f9', 
                            borderRadius: '4px',
                            boxShadow: '0 2px 8px -2px rgb(0 0 0 / 0.05)',
                            fontSize: '10px',
                            fontWeight: 700
                        }}
                    />
                    <Bar dataKey="Missing Justification" fill="#f59e0b" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="Missing Mitigation" fill="#ef4444" radius={[2, 2, 0, 0]} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const KpiCard = ({ label, value, sub, icon: Icon, theme = 'rose' }) => {
    const themes = {
      rose: { bg: 'bg-[#fef2f2] dark:bg-rose-500/10', icon: 'text-[#ef4444] dark:text-rose-400' },
      emerald: { bg: 'bg-[#f0fdf4] dark:bg-emerald-500/10', icon: 'text-[#10b981] dark:text-emerald-400' },
      blue: { bg: 'bg-[#eff6ff] dark:bg-blue-500/10', icon: 'text-[#3b82f6] dark:text-blue-400' },
      amber: { bg: 'bg-[#fffbeb] dark:bg-amber-500/10', icon: 'text-[#f59e0b] dark:text-amber-400' },
      indigo: { bg: 'bg-[#eef2ff] dark:bg-indigo-500/10', icon: 'text-[#6366f1] dark:text-indigo-400' },
    };
    const style = themes[theme] || themes.rose;
  
    return (
      <div className="bg-white dark:bg-slate-900 rounded-[20px] px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.1)] border border-[#f1f5f9] dark:border-slate-800 flex flex-col min-h-[130px] relative transition-all duration-300">
        <div className="flex justify-between items-start mb-1">
          <h4 className="text-[14px] font-normal text-[#64748b] leading-[1.3] max-w-[140px] pt-1">
            {label}
          </h4>
          {Icon && (
            <div className={clsx("p-3 rounded-[14px]", style.bg, style.icon)}>
              <Icon size={20} strokeWidth={2.5} />
            </div>
          )}
        </div>
        
        <div className="mt-auto">
          <p className="text-[38px] font-bold text-[#1e293b] dark:text-white leading-none mb-3">
            {value}
          </p>
          {sub && (
            <p className="text-[13px] font-medium text-[#065f46]">
              {sub}
            </p>
          )}
        </div>
      </div>
    );
  };

const RiskDashboard = () => {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [portfolioView, setPortfolioView] = useState('table');
    const [intensityView, setIntensityView] = useState('list');
    const [deptView, setDeptView] = useState('table');

    useEffect(() => {
        axios.get('/api/dashboard/')
            .then(res => {
                setData(res.data);
                setLoading(false);
            })
            .catch(err => {
                console.error("Failed to fetch dashboard data", err);
                setLoading(false);
            });
    }, []);

    const getScoreColor = (score) => {
        const s = Number(score);
        if (s >= 20) return "text-white bg-rose-600 border-rose-700";
        if (s >= 13) return "text-white bg-red-500 border-red-600";
        if (s >= 7) return "text-white bg-amber-500 border-amber-600";
        return "text-white bg-emerald-500 border-emerald-600";
    };


    if (loading) return <div className="p-8 space-y-6"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>;

    if (!data) return null;

    return (
        <div className="space-y-6 animate-slide-in flex flex-col h-full">
            <PageTitleBar 
                title="Enterprise Risk Dashboard" 
                subtitle="Portfolio-wide risk intelligence and intensity mapping" 
            />

            {/* High-Level Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard 
                    label="Critical Assets" 
                    value={data.portfolio_summary.filter(p => p.avg_score >= 15).length}
                    sub="Projects requiring mitigation"
                    icon={ShieldAlert}
                    theme="rose"
                />
                <KpiCard 
                    label="Operational Risks" 
                    value={data.portfolio_summary.reduce((acc, p) => acc + p.high_count, 0)}
                    sub="Total High Impact risks"
                    icon={Zap}
                    theme="amber"
                />
                <KpiCard 
                    label="Monitored Items" 
                    value={data.portfolio_summary.length}
                    sub="Active risk registers"
                    icon={Layers}
                    theme="indigo"
                />
                <KpiCard 
                    label="Avg Risk Score" 
                    value={data.portfolio_summary.length > 0 
                        ? (data.portfolio_summary.reduce((acc, p) => acc + p.avg_score, 0) / data.portfolio_summary.length).toFixed(1) 
                        : 0}
                    sub="Portfolio average score"
                    icon={TrendingUp}
                    theme="emerald"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-2">
                {/* Portfolio Summary Table */}
                <SectionCard 
                    className="h-full min-h-0 flex flex-col"
                    noPadding 
                    title={
                        <div className="py-2">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-tight">Portfolio Health</h3>
                            <p className="text-sm font-semibold text-slate-500 mt-1 uppercase tracking-widest">Project-wise risk distribution</p>
                        </div>
                    }
                    rightNode={
                        <div className="flex items-center gap-4 py-2">
                            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-md">
                                <button 
                                    onClick={() => setPortfolioView('table')}
                                    className={clsx("p-1.5 rounded-sm transition-all text-sm font-bold uppercase px-4 py-2", portfolioView === 'table' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                >
                                    Table
                                </button>
                                <button 
                                    onClick={() => setPortfolioView('viz')}
                                    className={clsx("p-1.5 rounded-sm transition-all text-sm font-bold uppercase px-4 py-2", portfolioView === 'viz' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                >
                                    Chart
                                </button>
                            </div>
                            <Link to="/projects" className="text-blue-600 text-sm font-bold uppercase tracking-widest flex items-center gap-1 hover:gap-2 transition-all">
                                View All <ArrowRight size={14} />
                            </Link>
                        </div>
                    }
                    className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-2xl overflow-hidden h-full bg-tint-emerald"
                >
                    
                    {portfolioView === 'viz' ? (
                        <PortfolioChart data={data.portfolio_summary} />
                    ) : (
                        <div className="w-full flex-1 min-h-0 overflow-y-auto overflow-x-auto">
                            <table className="w-full text-left text-base border-separate border-spacing-0">
                                <thead className="sticky top-0 z-10">
                                    <tr className="text-slate-400 font-bold uppercase tracking-widest bg-white dark:bg-slate-900 text-sm">
                                        <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 pl-6">Project</th>
                                        <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 text-center">Avg Score</th>
                                        <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 text-center">Rating</th>
                                        <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 text-center pr-6">High Risks</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                                    {data.portfolio_summary.map(p => (
                                        <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 even:bg-slate-50/20 dark:even:bg-slate-800/20 transition-colors group">
                                            <td className="p-2 py-0.5 pl-6">
                                                <Link to={`/projects/${p.id}/risks`} className="flex flex-col gap-0.5">
                                                    <span className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition truncate max-w-[200px] text-base">{p.name}</span>
                                                    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">{p.stage}</span>
                                                </Link>
                                            </td>
                                            <td className="p-2 py-1 text-center">
                                                <span className={clsx(
                                                    "inline-block w-12 py-0.5 rounded-md font-black text-base border",
                                                    getScoreColor(p.avg_score)
                                                )}>
                                                    {p.avg_score}
                                                </span>
                                            </td>
                                            <td className="p-2 py-1 text-center">
                                                <span className={clsx(
                                                    "px-2.5 py-0.5 rounded-sm text-[11px] font-black uppercase tracking-widest shadow-sm",
                                                    p.rating === 'Critical' ? 'bg-rose-600 text-white' :
                                                    p.rating === 'High' ? 'bg-red-500 text-white' :
                                                    p.rating === 'Medium' ? 'bg-amber-500 text-white' :
                                                    'bg-emerald-500 text-white'
                                                )}>

                                                    {p.rating}
                                                </span>
                                            </td>
                                            <td className="p-2 py-1 text-center pr-6">
                                                <div className="flex items-center justify-center gap-2">
                                                    <div className="h-2 w-20 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                                                        <div 
                                                            className="h-full bg-blue-600 rounded-sm" 
                                                            style={{ width: `${Math.min(100, (p.high_count / 10) * 100)}%` }} 
                                                        />
                                                    </div>
                                                    <span className="font-bold text-slate-900 dark:text-slate-100 text-base">{p.high_count}</span>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </SectionCard>

                {/* Category Intensity */}
                <SectionCard 
                    className="h-full min-h-0 flex flex-col"
                    noPadding 
                    title={
                        <div className="py-2">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-tight">Intensity Map</h3>
                            <p className="text-sm font-semibold text-slate-500 mt-1 uppercase tracking-widest">Cross-category risk aggregation</p>
                        </div>
                    }
                    rightNode={
                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-md">
                            <button 
                                onClick={() => setIntensityView('list')}
                                className={clsx("p-1.5 rounded-sm transition-all text-sm font-bold uppercase px-4 py-2", intensityView === 'list' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                            >
                                List
                            </button>
                            <button 
                                onClick={() => setIntensityView('viz')}
                                className={clsx("p-1.5 rounded-sm transition-all text-sm font-bold uppercase px-4 py-2", intensityView === 'viz' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                            >
                                Curve
                            </button>
                        </div>
                    }
                    className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-2xl overflow-hidden h-full bg-tint-indigo"
                >
                    {intensityView === 'viz' ? (
                        <IntensityChart data={data.category_intensity} />
                    ) : (
                        <div className="p-0 divide-y divide-slate-100 dark:divide-slate-800 w-full flex-1 min-h-0 overflow-y-auto overflow-x-auto">
                        {data.category_intensity.map((cat, idx) => (
                            <div key={idx} className="py-2.5 px-6 flex items-center justify-between gap-4 group transition-all duration-200">
                                <div className="min-w-[120px] max-w-[160px]">
                                    <h4 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider truncate">{cat.name}</h4>
                                    <p className="text-[11px] text-slate-400 font-semibold uppercase mt-0.5">{cat.exposed_projects} Projects</p>
                                </div>
                                <div className="flex-1 flex items-center gap-3">
                                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                        <div 
                                            className={clsx(
                                                "h-full rounded-full transition-all duration-1000",
                                                cat.avg_score > 3 ? 'bg-red-500' : cat.avg_score > 1.5 ? 'bg-amber-500' : 'bg-emerald-500'
                                            )}
                                            style={{ width: `${Math.min(100, (cat.avg_score / 5) * 100)}%` }}
                                        />
                                    </div>
                                    <span className="text-sm font-black text-slate-600 dark:text-slate-300 w-8 text-right">{cat.avg_score}</span>
                                </div>
                                <span className={clsx(
                                    "px-2 py-0.5 rounded-sm text-[11px] font-black uppercase tracking-widest border text-center w-20 shrink-0",
                                    cat.intensity === 'High' ? 'bg-red-500 text-white border-red-600' :
                                    cat.intensity === 'Medium' ? 'bg-amber-500 text-white border-amber-600' :
                                    'bg-emerald-500 text-white border-emerald-600'
                                )}>
                                    {cat.intensity}
                                </span>
                            </div>
                        ))}
                        </div>
                    )}
                </SectionCard>
            </div>

            {/* Department Risk Compliance */}
            <SectionCard 
                title="Department Risk Compliance"
                subtitle="Tracking assessment completeness and mitigation planning by owner"
                className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-2xl overflow-hidden bg-tint-rose"
                rightNode={
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-md">
                        <button 
                            onClick={() => setDeptView('table')}
                            className={clsx("p-1.5 rounded-sm transition-all text-sm font-bold uppercase px-4 py-2", deptView === 'table' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                        >
                            Table
                        </button>
                        <button 
                            onClick={() => setDeptView('viz')}
                            className={clsx("p-1.5 rounded-sm transition-all text-sm font-bold uppercase px-4 py-2", deptView === 'viz' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                        >
                            Chart
                        </button>
                    </div>
                }
            >
                {deptView === 'table' ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-separate border-spacing-0">
                            <thead>
                                <tr className="text-slate-400 font-bold uppercase tracking-widest text-[10px] bg-slate-50/50 dark:bg-slate-800/50">
                                    <th className="p-3 border-b border-slate-100 dark:border-slate-800 pl-6">Department</th>
                                    <th className="p-3 border-b border-slate-100 dark:border-slate-800 text-center">Total Risks</th>
                                    <th className="p-3 border-b border-slate-100 dark:border-slate-800 text-center">Missing Just.</th>
                                    <th className="p-3 border-b border-slate-100 dark:border-slate-800 text-center">Missing Mit.</th>
                                    <th className="p-3 border-b border-slate-100 dark:border-slate-800 text-center">Unack. Just.</th>
                                    <th className="p-3 border-b border-slate-100 dark:border-slate-800 text-center pr-6">Avg Score</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                                {data.department_stats?.map((dept, idx) => (
                                    <tr key={idx} className="hover:bg-white dark:hover:bg-slate-800 transition-colors">
                                        <td className="p-3 pl-6 font-bold text-slate-900 dark:text-slate-100">{dept.department}</td>
                                        <td className="p-3 text-center font-medium text-slate-600">{dept.total}</td>
                                        <td className="p-3 text-center">
                                            <span className={clsx(
                                                "px-2 py-0.5 rounded-sm text-[10px] font-black",
                                                dept.missing_justification > 0 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                                            )}>
                                                {dept.missing_justification}
                                            </span>
                                        </td>
                                        <td className="p-3 text-center">
                                            <span className={clsx(
                                                "px-2 py-0.5 rounded-sm text-[10px] font-black",
                                                dept.missing_mitigation > 0 ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                                            )}>
                                                {dept.missing_mitigation}
                                            </span>
                                        </td>
                                        <td className="p-3 text-center">
                                            <span className={clsx(
                                                "px-2 py-0.5 rounded-sm text-[10px] font-black",
                                                dept.unacknowledged_justification > 0 ? "bg-red-500 text-white animate-pulse" : "bg-emerald-100 text-emerald-700"
                                            )}>
                                                {dept.unacknowledged_justification}
                                            </span>
                                        </td>
                                        <td className="p-3 text-center pr-6 font-black text-slate-900 dark:text-slate-100">{dept.avg_score}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="h-full min-h-[300px] flex flex-col">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4 text-center">Data Completeness by Department</p>
                        <DeptComplianceChart data={data.department_stats} />
                    </div>
                )}
            </SectionCard>
        </div>
    );
};

export default RiskDashboard;
