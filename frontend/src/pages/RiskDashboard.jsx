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
        if (score >= 15) return '#ef4444';
        if (score >= 8) return '#f59e0b';
        return '#3b82f6';
    };

    return (
        <div className="flex-1 min-h-[320px] w-full px-4 py-2">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 10, left: -25, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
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

const RiskDashboard = () => {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [portfolioView, setPortfolioView] = useState('table');
    const [intensityView, setIntensityView] = useState('list');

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
        if (score >= 15) return "text-red-600 bg-red-50 border-red-100";
        if (score >= 8) return "text-amber-600 bg-amber-50 border-amber-100";
        return "text-emerald-600 bg-emerald-50 border-emerald-100";
    };

    if (loading) return <div className="p-8 space-y-6"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>;

    return (
        <div className="space-y-10 animate-slide-in">
            <PageTitleBar 
                title="Enterprise Risk Dashboard" 
                subtitle="Portfolio-wide risk intelligence and intensity mapping" 
            />

            {/* High-Level Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-5 rounded-md text-white shadow-md relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
                        <ShieldAlert size={60} />
                    </div>
                    <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em] mb-2">Critical Assets</p>
                    <h2 className="text-3xl font-black mb-1">{data.portfolio_summary.filter(p => p.avg_score >= 15).length}</h2>
                    <p className="text-slate-500 text-xs font-medium">Projects requiring mitigation</p>
                </div>

                <div className="bg-white p-5 rounded-md border border-slate-200 shadow-md relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:scale-110 transition-transform duration-500">
                        <Zap size={60} className="text-blue-600" />
                    </div>
                    <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em] mb-2">Operational Risks</p>
                    <h2 className="text-3xl font-black text-slate-900 mb-1">{data.portfolio_summary.reduce((acc, p) => acc + p.high_count, 0)}</h2>
                    <p className="text-slate-500 text-xs font-medium">Total High Impact risks</p>
                </div>

                <div className="bg-blue-600 p-5 rounded-md text-white shadow-md relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
                        <Layers size={60} />
                    </div>
                    <p className="text-blue-200 text-[10px] font-black uppercase tracking-[0.2em] mb-2">Monitored Items</p>
                    <h2 className="text-3xl font-black mb-1">{data.portfolio_summary.length}</h2>
                    <p className="text-blue-200/60 text-xs font-medium">Active risk registers</p>
                </div>

                <div className="bg-white p-5 rounded-md border border-slate-200 shadow-md relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:scale-110 transition-transform duration-500">
                        <TrendingUp size={60} className="text-emerald-600" />
                    </div>
                    <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em] mb-2">Avg Risk Score</p>
                    <h2 className="text-3xl font-black text-slate-900 mb-1">
                        {data.portfolio_summary.length > 0 
                            ? (data.portfolio_summary.reduce((acc, p) => acc + p.avg_score, 0) / data.portfolio_summary.length).toFixed(1) 
                            : 0}
                    </h2>
                    <p className="text-slate-500 text-xs font-medium">Portfolio average score</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Portfolio Summary Table */}
                <SectionCard className="border border-slate-200 shadow-sm rounded-md overflow-hidden h-full">
                    <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                        <div>
                            <h3 className="text-sm font-bold text-slate-900">Portfolio Health</h3>
                            <p className="text-[10px] text-slate-500 mt-0.5">Project-wise risk distribution</p>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                                <button 
                                    onClick={() => setPortfolioView('table')}
                                    className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", portfolioView === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                                >
                                    Table
                                </button>
                                <button 
                                    onClick={() => setPortfolioView('viz')}
                                    className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", portfolioView === 'viz' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                                >
                                    Chart
                                </button>
                            </div>
                            <Link to="/projects" className="text-blue-600 text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 hover:gap-2 transition-all">
                                View All <ArrowRight size={12} />
                            </Link>
                        </div>
                    </div>
                    
                    {portfolioView === 'viz' ? (
                        <PortfolioChart data={data.portfolio_summary} />
                    ) : (
                        <div className="max-h-[350px] overflow-y-auto overflow-x-auto flex-1">
                            <table className="w-full text-left text-xs border-separate border-spacing-0">
                                <thead>
                                    <tr className="text-slate-400 font-bold uppercase tracking-widest bg-white text-[10px]">
                                        <th className="p-2 py-1.5 border-b border-slate-100 pl-4">Project</th>
                                        <th className="p-2 py-1.5 border-b border-slate-100 text-center">Avg Score</th>
                                        <th className="p-2 py-1.5 border-b border-slate-100 text-center">Rating</th>
                                        <th className="p-2 py-1.5 border-b border-slate-100 text-center pr-4">High Risks</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                    {data.portfolio_summary.map(p => (
                                        <tr key={p.id} className="hover:bg-slate-50/50 even:bg-slate-50/20 transition-colors group">
                                            <td className="p-2 py-1.5 pl-4">
                                                <Link to={`/projects/${p.id}/risks`} className="flex flex-col gap-0.5">
                                                    <span className="font-bold text-slate-900 group-hover:text-blue-600 transition truncate max-w-[200px]">{p.name}</span>
                                                    <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">{p.stage}</span>
                                                </Link>
                                            </td>
                                            <td className="p-2 py-1.5 text-center">
                                                <span className={clsx(
                                                    "inline-block w-10 py-0.5 rounded-md font-black text-xs border",
                                                    getScoreColor(p.avg_score)
                                                )}>
                                                    {p.avg_score}
                                                </span>
                                            </td>
                                            <td className="p-2 py-1.5 text-center">
                                                <span className={clsx(
                                                    "px-2 py-0.5 rounded-sm text-[9px] font-black uppercase tracking-widest",
                                                    p.rating === 'Critical' ? 'bg-red-500 text-white' :
                                                    p.rating === 'High' ? 'bg-amber-500 text-white' :
                                                    p.rating === 'Medium' ? 'bg-blue-500 text-white' :
                                                    'bg-emerald-500 text-white'
                                                )}>
                                                    {p.rating}
                                                </span>
                                            </td>
                                            <td className="p-2 py-1.5 text-center pr-4">
                                                <div className="flex items-center justify-center gap-2">
                                                    <div className="h-1.5 w-16 bg-slate-100 rounded-sm overflow-hidden">
                                                        <div 
                                                            className="h-full bg-blue-600 rounded-sm" 
                                                            style={{ width: `${Math.min(100, (p.high_count / 10) * 100)}%` }} 
                                                        />
                                                    </div>
                                                    <span className="font-bold text-slate-900">{p.high_count}</span>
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
                <SectionCard className="border border-slate-200 shadow-sm rounded-md overflow-hidden h-full">
                    <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                        <div>
                            <h3 className="text-sm font-bold text-slate-900">Intensity Map</h3>
                            <p className="text-[10px] text-slate-500 mt-0.5">Cross-category risk aggregation</p>
                        </div>
                        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                            <button 
                                onClick={() => setIntensityView('list')}
                                className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", intensityView === 'list' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                            >
                                List
                            </button>
                            <button 
                                onClick={() => setIntensityView('viz')}
                                className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", intensityView === 'viz' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                            >
                                Curve
                            </button>
                        </div>
                    </div>
                    {intensityView === 'viz' ? (
                        <IntensityChart data={data.category_intensity} />
                    ) : (
                        <div className="p-3 divide-y divide-slate-100 max-h-[300px] flex-1 overflow-y-auto">
                        {data.category_intensity.map((cat, idx) => (
                            <div key={idx} className="py-2 flex items-center justify-between gap-4 group transition-all duration-200">
                                <div className="min-w-[120px] max-w-[160px]">
                                    <h4 className="text-[10px] font-bold text-slate-900 uppercase tracking-wider truncate">{cat.name}</h4>
                                    <p className="text-[8px] text-slate-400 font-semibold uppercase mt-0.5">{cat.exposed_projects} Projects</p>
                                </div>
                                <div className="flex-1 flex items-center gap-3">
                                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                        <div 
                                            className={clsx(
                                                "h-full rounded-full transition-all duration-1000",
                                                cat.avg_score > 3 ? 'bg-red-500' : cat.avg_score > 1.5 ? 'bg-amber-500' : 'bg-emerald-500'
                                            )}
                                            style={{ width: `${Math.min(100, (cat.avg_score / 5) * 100)}%` }}
                                        />
                                    </div>
                                    <span className="text-[9px] font-black text-slate-600 w-6 text-right">{cat.avg_score}</span>
                                </div>
                                <span className={clsx(
                                    "px-1.5 py-0.5 rounded-sm text-[8px] font-black uppercase tracking-widest border text-center w-16 shrink-0",
                                    cat.intensity === 'High' ? 'bg-red-50 text-red-700 border-red-100' :
                                    cat.intensity === 'Medium' ? 'bg-amber-50 text-amber-700 border-amber-100' :
                                    'bg-emerald-50 text-emerald-700 border-emerald-100'
                                )}>
                                    {cat.intensity}
                                </span>
                            </div>
                        ))}
                        </div>
                    )}
                </SectionCard>
            </div>
        </div>
    );
};

export default RiskDashboard;
