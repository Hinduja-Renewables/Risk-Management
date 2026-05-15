import { useEffect, useState } from 'react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { AlertCircle, TrendingUp, TrendingDown, Minus, ArrowRight, ShieldAlert, Zap, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, AreaChart, Area, LineChart, Line, Legend, PieChart, Pie } from 'recharts';

const PortfolioStackedBar = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Limit to top 12 most risky projects to avoid cramming
    const chartData = [...data]
        .sort((a, b) => b.avg_score - a.avg_score)
        .slice(0, 12)
        .map(p => ({
            name: p.name.length > 15 ? p.name.substring(0, 12) + '...' : p.name,
            'High': p.high_count,
            'Medium': p.med_count,
            'Low': p.low_count
        }));

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: -20, bottom: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis 
                        dataKey="name" 
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: '#e2e8f0' }}
                        interval={0}
                        angle={-45}
                        textAnchor="end"
                        height={60}
                    />
                    <YAxis 
                        tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                    />
                    <Tooltip 
                        contentStyle={{ 
                            backgroundColor: '#ffffff', 
                            border: '1px solid #e2e8f0', 
                            borderRadius: '12px',
                            boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                            fontSize: '12px',
                            fontWeight: 700
                        }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px', fontSize: '11px', fontWeight: 600 }} />
                    <Bar dataKey="High" stackId="a" fill="#ef4444" radius={[0, 0, 0, 0]} barSize={35} />
                    <Bar dataKey="Medium" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} barSize={35} />
                    <Bar dataKey="Low" stackId="a" fill="#10b981" radius={[6, 6, 0, 0]} barSize={35} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const RiskDonutChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-6 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                    <Pie
                        data={data}
                        cx="50%"
                        cy="50%"
                        innerRadius={80}
                        outerRadius={115}
                        paddingAngle={8}
                        dataKey="value"
                        animationBegin={0}
                        animationDuration={1500}
                    >
                        {data.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip 
                         contentStyle={{ 
                            backgroundColor: '#ffffff', 
                            border: '1px solid #f1f5f9', 
                            borderRadius: '12px',
                            fontSize: '12px',
                            fontWeight: 700
                        }}
                    />
                </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap justify-center gap-8 mt-6">
                {data.map((entry, index) => (
                    <div key={index} className="flex items-center gap-3">
                        <div className="w-4 h-4 rounded-full shadow-sm" style={{ backgroundColor: entry.color }} />
                        <span className="text-[12px] font-bold text-slate-700">{entry.name}: {entry.value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

const CategoryIntensityChart = ({ data }) => {
    if (!data || data.length === 0) return null;
    const chartData = data.map(c => ({
        name: c.name.replace(' Risk', ''),
        'Score': Number(c.avg_score)
    }));

    return (
        <div className="flex-1 min-h-[450px] w-full px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ top: 10, right: 40, left: 20, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis 
                        dataKey="name" 
                        type="category" 
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={false}
                        width={140}
                    />
                    <Tooltip 
                        contentStyle={{ 
                            backgroundColor: '#ffffff', 
                            border: '1px solid #f1f5f9', 
                            borderRadius: '12px',
                            fontSize: '12px',
                            fontWeight: 700
                        }}
                    />
                    <Bar dataKey="Score" radius={[0, 6, 6, 0]} maxBarSize={28}>
                        {chartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.Score > 3 ? '#ef4444' : entry.Score > 1.5 ? '#f59e0b' : '#10b981'} />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const DeptHistoricalChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Filter to top 7 departments with highest average risk to avoid spaghetti chart
    const allDepts = Object.keys(data[0]).filter(k => k !== 'month');
    const deptAverages = allDepts.map(name => {
        const scores = data.map(point => point[name]).filter(s => s !== undefined);
        return { name, avg: scores.reduce((a, b) => a + b, 0) / scores.length };
    }).sort((a, b) => b.avg - a.avg);

    const topDepts = deptAverages.slice(0, 7).map(d => d.name);
    const colors = ['#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#6366f1', '#ec4899', '#8b5cf6'];

    return (
        <div className="flex-1 min-h-[450px] w-full px-4 py-6">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 20, right: 40, left: 0, bottom: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis 
                        dataKey="month" 
                        tick={{ fill: '#475569', fontSize: 12, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: '#f1f5f9' }}
                    />
                    <YAxis 
                        tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                    />
                    <Tooltip 
                        contentStyle={{ 
                            backgroundColor: '#ffffff', 
                            border: '1px solid #f1f5f9', 
                            borderRadius: '12px',
                            boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                            fontSize: '13px',
                            fontWeight: 700
                        }}
                    />
                    <Legend 
                        verticalAlign="bottom" 
                        align="center" 
                        iconType="circle"
                        wrapperStyle={{ paddingTop: '30px', fontSize: '11px', fontWeight: 600 }}
                    />
                    {topDepts.map((name, idx) => (
                        <Line 
                            key={name}
                            type="monotone" 
                            dataKey={name} 
                            stroke={colors[idx % colors.length]} 
                            strokeWidth={4}
                            dot={{ r: 5, strokeWidth: 2, fill: '#fff' }}
                            activeDot={{ r: 8, strokeWidth: 0 }}
                            animationDuration={2000}
                        />
                    ))}
                </LineChart>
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
      <div className="bg-white dark:bg-slate-900 rounded-[20px] px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.1)] border border-[#f1f5f9] dark:border-slate-800 flex flex-col min-h-[120px] relative transition-all duration-300 hover:shadow-md">
        <div className="flex justify-between items-start mb-1">
          <h4 className="text-[13px] font-bold text-[#64748b] pt-1">
            {label}
          </h4>
          {Icon && (
            <div className={clsx("p-2.5 rounded-[12px]", style.bg, style.icon)}>
              <Icon size={18} strokeWidth={2.5} />
            </div>
          )}
        </div>
        
        <div className="mt-auto">
          <p className="text-[32px] font-bold text-[#1e293b] dark:text-white leading-none mb-1">
            {value}
          </p>
          {sub && (
            <p className="text-[11px] font-bold text-slate-400">
              {sub}
            </p>
          )}
        </div>
      </div>
    );
  };

const RiskDashboard = () => {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [data, setData] = useState(null);

    useEffect(() => {
        axios.get('/api/dashboard/')
            .then(res => {
                setData(res.data);
                setLoading(false);
            })
            .catch(err => {
                console.error("Failed to fetch dashboard data", err);
                setError(err.message || "Failed to connect to risk server");
                setLoading(false);
            });
    }, []);

    if (loading) return (
        <div className="p-8 space-y-6">
            <Skeleton className="h-10 w-1/4 mb-4" />
            <div className="grid grid-cols-4 gap-4 mb-6">
                <Skeleton className="h-32 rounded-2xl" />
                <Skeleton className="h-32 rounded-2xl" />
                <Skeleton className="h-32 rounded-2xl" />
                <Skeleton className="h-32 rounded-2xl" />
            </div>
            <div className="grid grid-cols-2 gap-6">
                <Skeleton className="h-[400px] rounded-2xl" />
                <Skeleton className="h-[400px] rounded-2xl" />
            </div>
        </div>
    );

    if (error) return (
        <div className="p-12 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center">
                <AlertCircle size={32} />
            </div>
            <div>
                <h3 className="text-lg font-bold text-slate-900">Analytics Unavailable</h3>
                <p className="text-slate-500 max-w-md">{error}. Please try again later or contact the IT department.</p>
            </div>
            <button 
                onClick={() => window.location.reload()}
                className="px-6 py-2 bg-slate-900 text-white rounded-lg font-bold text-sm hover:bg-slate-800 transition-colors"
            >
                Retry Connection
            </button>
        </div>
    );

    if (!data) return null;

    return (
        <div className="space-y-6 animate-slide-in flex flex-col h-full pb-8">
            <PageTitleBar 
                title="Enterprise Risk Insights" 
                subtitle="Visual analysis of portfolio-wide risk distribution and historical trends" 
            />

            {/* Compact KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard 
                    label="Critical Assets" 
                    value={data.portfolio_summary.filter(p => p.avg_score >= 15).length}
                    sub="Requires Mitigation"
                    icon={ShieldAlert}
                    theme="rose"
                />
                <KpiCard 
                    label="Operational Risks" 
                    value={data.portfolio_summary.reduce((acc, p) => acc + p.high_count, 0)}
                    sub="Total High Impact"
                    icon={Zap}
                    theme="amber"
                />
                <KpiCard 
                    label="Monitored Items" 
                    value={data.portfolio_summary.length}
                    sub="Active Registers"
                    icon={Layers}
                    theme="indigo"
                />
                <KpiCard 
                    label="Avg Portfolio Score" 
                    value={data.portfolio_summary.length > 0 
                        ? (data.portfolio_summary.reduce((acc, p) => acc + p.avg_score, 0) / data.portfolio_summary.length).toFixed(1) 
                        : 0}
                    sub="Systemic Average"
                    icon={TrendingUp}
                    theme="emerald"
                />
            </div>

            {/* Portfolio Health & Distribution */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                <SectionCard 
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-emerald min-h-[500px]"
                    title={
                        <div className="py-1">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Portfolio risk concentration</h3>
                            <p className="text-xs font-bold text-slate-400 mt-1">Top 12 active projects by risk score</p>
                        </div>
                    }
                    rightNode={
                        <Link to="/projects" className="text-blue-600 text-xs font-bold flex items-center gap-1 hover:gap-2 transition-all mr-4 bg-white px-3 py-1.5 rounded-full shadow-sm">
                            View all <ArrowRight size={14} />
                        </Link>
                    }
                >
                    <PortfolioStackedBar data={data.portfolio_summary} />
                </SectionCard>

                <SectionCard 
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-amber min-h-[500px]"
                    title={
                        <div className="py-1">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">System-wide risk profile</h3>
                            <p className="text-xs font-bold text-slate-400 mt-1">Overall distribution of risk ratings</p>
                        </div>
                    }
                >
                    <RiskDonutChart data={data.risk_distribution} />
                </SectionCard>
            </div>

            {/* Category Intensity (Stacked vertically if needed or side-by-side with more width) */}
            <div className="grid grid-cols-1 gap-8">
                <SectionCard 
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-blue min-h-[550px]"
                    title={
                        <div className="py-1">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Category intensity map</h3>
                            <p className="text-xs font-bold text-slate-400 mt-1">Average risk score by taxonomy category</p>
                        </div>
                    }
                >
                    <CategoryIntensityChart data={data.category_intensity} />
                </SectionCard>

                <SectionCard 
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-indigo min-h-[600px]"
                    title={
                        <div className="py-1">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Department historical performance</h3>
                            <p className="text-xs font-bold text-slate-400 mt-1">Top 7 most risky departments over last 6 months</p>
                        </div>
                    }
                >
                    <DeptHistoricalChart data={data.department_historical} />
                </SectionCard>
            </div>
        </div>
    );
};

export default RiskDashboard;
