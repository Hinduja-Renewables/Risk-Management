import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { AlertCircle, TrendingUp, TrendingDown, Minus, ArrowRight, ShieldAlert, Zap, Layers, PieChart as PieChartIcon, LayoutGrid } from 'lucide-react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { BarChart, Bar, LineChart, Line, ReferenceLine, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend, PieChart, Pie } from 'recharts';

const ViewToggle = ({ view, onChange, showTrend = false }) => {
    return (
        <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/50 dark:border-slate-700/50 shrink-0">
            <button
                type="button"
                onClick={() => onChange('graph')}
                className={clsx(
                    "p-1.5 rounded-md transition-all duration-200",
                    view === 'graph'
                        ? "bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white"
                        : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                )}
                title="Graph View"
            >
                <PieChartIcon size={14} strokeWidth={2.5} />
            </button>
            <button
                type="button"
                onClick={() => onChange('table')}
                className={clsx(
                    "p-1.5 rounded-md transition-all duration-200",
                    view === 'table'
                        ? "bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white"
                        : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                )}
                title="Table View"
            >
                <LayoutGrid size={14} strokeWidth={2.5} />
            </button>
            {showTrend && (
                <button
                    type="button"
                    onClick={() => onChange('trend')}
                    className={clsx(
                        "p-1.5 rounded-md transition-all duration-200",
                        view === 'trend'
                            ? "bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white"
                            : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    )}
                    title="Trend View"
                >
                    <TrendingUp size={14} strokeWidth={2.5} />
                </button>
            )}
        </div>
    );
};

const PortfolioStackedBar = ({ data }) => {
    if (!data || data.length === 0) return null;

    const chartData = [...data]
        .sort((a, b) => b.avg_score - a.avg_score)
        .map(p => ({
            name: p.name.length > 15 ? p.name.substring(0, 12) + '...' : p.name,
            'Critical': p.critical_count,
            'High': p.high_count,
            'Medium': p.med_count
        }));

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-4 overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200">
            <div className="min-w-[1200px] h-[360px]">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 20, right: 30, left: -20, bottom: 40 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis 
                            dataKey="name" 
                            tick={{ fill: '#64748b', fontSize: 9, fontWeight: 700 }}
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
                        <Bar dataKey="Medium" stackId="a" fill="#eab308" radius={[0, 0, 0, 0]} barSize={24} />
                        <Bar dataKey="High" stackId="a" fill="#f97316" radius={[0, 0, 0, 0]} barSize={24} />
                        <Bar dataKey="Critical" stackId="a" fill="#ef4444" radius={[6, 6, 0, 0]} barSize={24} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};

const PortfolioTable = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Sort by avg_score desc
    const sortedData = [...data].sort((a, b) => b.avg_score - a.avg_score);

    return (
        <div className="w-full overflow-y-auto pr-1" style={{ height: '400px', maxHeight: '400px' }}>
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 sticky top-0 bg-white dark:bg-slate-900 z-10">
                        <th className="py-3 px-4 bg-white dark:bg-slate-900">Project Name</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900">Code</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900">Stage</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900">Technology</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900 text-rose-500">Critical</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900 text-orange-500">High</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900 text-amber-500">Medium</th>
                        <th className="py-3 px-4 text-right bg-white dark:bg-slate-900">Avg Score</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-[12px]">
                    {sortedData.map((proj) => (
                        <tr key={proj.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                            <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300 max-w-[200px] truncate" title={proj.name}>
                                <Link 
                                    to={`/projects/${proj.id}/risks`}
                                    className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                                >
                                    {proj.name}
                                </Link>
                            </td>
                            <td className="py-3 px-4 text-center font-bold text-slate-500 dark:text-slate-400">{proj.code}</td>
                            <td className="py-3 px-4 text-center text-slate-600 dark:text-slate-400">{proj.stage}</td>
                            <td className="py-3 px-4 text-center text-slate-600 dark:text-slate-400">
                                {proj.technology && proj.technology.toLowerCase().includes('hybrid') ? (
                                    <div className="flex flex-col items-center justify-center leading-tight">
                                        <span className="font-semibold text-slate-850 dark:text-slate-200">Hybrid</span>
                                        <span className="text-[9px] text-slate-400 font-semibold">Solar + Wind</span>
                                    </div>
                                ) : (
                                    proj.technology || '-'
                                )}
                            </td>
                            <td className="py-3 px-4 text-center font-bold text-rose-600">{proj.critical_count}</td>
                            <td className="py-3 px-4 text-center font-bold text-orange-500">{proj.high_count}</td>
                            <td className="py-3 px-4 text-center font-bold text-amber-500">{proj.med_count}</td>
                            <td className="py-3 px-4 text-right">
                                <span className={clsx(
                                    "inline-block px-2.5 py-1 rounded-full text-[11px] font-bold text-center min-w-[38px]",
                                    proj.avg_score >= 3.5 ? "bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400" :
                                    proj.avg_score >= 2.8 ? "bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400" :
                                    proj.avg_score >= 2.0 ? "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400" :
                                    "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400"
                                )}>
                                    {proj.avg_score.toFixed(1)}
                                </span>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

const PortfolioTrendChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Enrich data by calculating Total for each point
    const enrichedData = data.map(point => ({
        ...point,
        Total: point.Critical + point.High + point.Medium
    }));

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-4">
            <ResponsiveContainer width="100%" height={360}>
                <LineChart data={enrichedData} margin={{ top: 20, right: 30, left: -10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis 
                        dataKey="month" 
                        tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: '#e2e8f0' }}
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
                    <Line type="monotone" dataKey="Critical" name="Critical" stroke="#ef4444" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="High" name="High" stroke="#f97316" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="Medium" name="Medium" stroke="#eab308" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="Total" name="Total" stroke="#3b82f6" strokeWidth={4} dot={{ r: 5 }} activeDot={{ r: 7 }} />
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
};

const PortfolioTrendTable = ({ data }) => {
    if (!data || data.length === 0) return null;

    return (
        <div className="w-full overflow-y-auto pr-1" style={{ height: '400px', maxHeight: '400px' }}>
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 sticky top-0 bg-white dark:bg-slate-900 z-10">
                        <th className="py-3 px-4 bg-white dark:bg-slate-900">Month</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900 text-rose-500">Critical</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900 text-orange-500">High</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900 text-amber-500">Medium</th>
                        <th className="py-3 px-4 text-right bg-white dark:bg-slate-900 text-blue-600 font-bold">Total</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-[12px]">
                    {data.map((row, idx) => {
                        const total = row.Critical + row.High + row.Medium;
                        return (
                            <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                <td className="py-3.5 px-4 font-bold text-slate-700 dark:text-slate-300">{row.month}</td>
                                <td className="py-3.5 px-4 text-center font-bold text-rose-600 dark:text-rose-450">{row.Critical}</td>
                                <td className="py-3.5 px-4 text-center font-bold text-orange-500 dark:text-orange-450">{row.High}</td>
                                <td className="py-3.5 px-4 text-center font-bold text-amber-500 dark:text-amber-450">{row.Medium}</td>
                                <td className="py-3.5 px-4 text-right font-black text-blue-600 dark:text-blue-400">{total}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

const RiskDonutChartTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
        const item = payload[0];
        const total = item.payload.total;
        const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : 0;
        return (
            <div style={{
                backgroundColor: '#ffffff',
                border: '1px solid #f1f5f9',
                borderRadius: '12px',
                padding: '8px 14px',
                fontSize: '12px',
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(0,0,0,0.08)'
            }}>
                <span style={{ color: item.payload.color }}>■ </span>
                {item.name}: {item.value} <span style={{ color: '#64748b' }}>({pct}%)</span>
            </div>
        );
    }
    return null;
};

const RiskDonutChart = ({ data, onSliceClick }) => {
    if (!data || data.length === 0) return null;

    const total = data.reduce((sum, d) => sum + d.value, 0);
    const enrichedData = data.map(d => ({ ...d, total }));

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-6 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                    <Pie
                        data={enrichedData}
                        cx="50%"
                        cy="50%"
                        innerRadius={80}
                        outerRadius={115}
                        paddingAngle={8}
                        dataKey="value"
                        animationBegin={0}
                        animationDuration={1500}
                    >
                        {enrichedData.map((entry, index) => (
                            <Cell 
                                key={`cell-${index}`} 
                                fill={entry.color} 
                                onClick={() => onSliceClick && onSliceClick(entry.name)}
                                className="cursor-pointer hover:opacity-80 transition-opacity"
                            />
                        ))}
                    </Pie>
                    <Tooltip content={<RiskDonutChartTooltip />} />
                </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap justify-center gap-8 mt-6">
                {enrichedData.map((entry, index) => {
                    const pct = total > 0 ? ((entry.value / total) * 100).toFixed(1) : 0;
                    return (
                        <div 
                            key={index} 
                            className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={() => onSliceClick && onSliceClick(entry.name)}
                        >
                            <div className="w-4 h-4 rounded-full shadow-sm" style={{ backgroundColor: entry.color }} />
                            <span className="text-[12px] font-bold text-slate-700 dark:text-slate-300">
                                {entry.name}: {entry.value} <span className="text-slate-400 font-medium">({pct}%)</span>
                            </span>
                        </div>
                    );
                })}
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
                        {chartData.map((entry, index) => {
                            const val = entry.Score;
                            let color = '#10b981'; // Green (< 2.0)
                            if (val >= 3.5) color = '#ef4444'; // Red (>= 3.5)
                            else if (val >= 2.8) color = '#f97316'; // Orange (>= 2.8)
                            else if (val >= 2.0) color = '#eab308'; // Yellow (>= 2.0)
                            return <Cell key={`cell-${index}`} fill={color} />;
                        })}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const CategoryIntensityTable = ({ data }) => {
    if (!data || data.length === 0) return null;

    return (
        <div className="w-full overflow-y-auto pr-1" style={{ height: '450px', maxHeight: '450px' }}>
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 sticky top-0 bg-white dark:bg-slate-900 z-10">
                        <th className="py-3 px-4 bg-white dark:bg-slate-900">Taxonomy Category</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900">Exposed Projects</th>
                        <th className="py-3 px-4 text-center bg-white dark:bg-slate-900">Intensity Level</th>
                        <th className="py-3 px-4 text-right bg-white dark:bg-slate-900">Avg Score</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-[12px]">
                    {data.map((cat, index) => (
                        <tr key={index} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                            <td className="py-4 px-4 font-semibold text-slate-700 dark:text-slate-300">{cat.name}</td>
                            <td className="py-4 px-4 text-center text-slate-600 dark:text-slate-400 font-bold">{cat.exposed_projects}</td>
                            <td className="py-4 px-4 text-center font-bold">
                                <span className={clsx(
                                    "inline-block px-2.5 py-1 rounded-full text-[11px] font-bold text-center min-w-[70px]",
                                    cat.intensity === 'Critical' ? "bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400" :
                                    cat.intensity === 'High' ? "bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400" :
                                    cat.intensity === 'Medium' ? "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400" :
                                    "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400"
                                )}>
                                    {cat.intensity}
                                </span>
                            </td>
                            <td className="py-4 px-4 text-right font-black text-slate-800 dark:text-slate-200">
                                {cat.avg_score.toFixed(1)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

const DeptHistoricalChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    const allDepts = Object.keys(data[0]).filter(k => k !== 'month');
    const deptAverages = allDepts.map(name => {
        const scores = data.map(point => point[name]).filter(s => s !== undefined);
        return { name, avg: scores.reduce((a, b) => a + b, 0) / scores.length };
    }).sort((a, b) => b.avg - a.avg);

    const topDepts = deptAverages.map(d => d.name);
    const colors = [
        '#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#6366f1', '#ec4899', '#8b5cf6',
        '#14b8a6', '#f43f5e', '#a855f7', '#06b6d4', '#eab308', '#0d9488', '#ea580c'
    ];

    return (
        <div className="flex-1 min-h-[450px] w-full px-4 py-6 overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200">
            <div style={{ minWidth: `${Math.max(900, data.length * topDepts.length * 20)}px`, height: '420px' }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 20, right: 30, left: 0, bottom: 50 }} barCategoryGap="20%" barGap={2}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis
                            dataKey="month"
                            tick={{ fill: '#475569', fontSize: 12, fontWeight: 700 }}
                            tickLine={false}
                            axisLine={{ stroke: '#e2e8f0' }}
                        />
                        <YAxis
                            tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }}
                            tickLine={false}
                            axisLine={false}
                            domain={[0, 'auto']}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: '#ffffff',
                                border: '1px solid #f1f5f9',
                                borderRadius: '12px',
                                boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                                fontSize: '12px',
                                fontWeight: 700
                            }}
                            cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                        />
                        <Legend
                            verticalAlign="bottom"
                            align="center"
                            iconType="square"
                            wrapperStyle={{ paddingTop: '24px', fontSize: '11px', fontWeight: 600 }}
                        />
                        {topDepts.map((name, idx) => (
                            <Bar
                                key={name}
                                dataKey={name}
                                fill={colors[idx % colors.length]}
                                radius={[3, 3, 0, 0]}
                                maxBarSize={22}
                                animationDuration={1200}
                            />
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};

const DeptHistoricalTable = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Extract all months
    const months = data.map(point => point.month);
    
    // Extract all departments (all keys except 'month')
    const allDepts = Array.from(new Set(
        data.flatMap(point => Object.keys(point).filter(k => k !== 'month'))
    )).sort();

    return (
        <div className="w-full overflow-y-auto pr-1" style={{ height: '450px', maxHeight: '450px' }}>
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 sticky top-0 bg-white dark:bg-slate-900 z-10">
                        <th className="py-3 px-4 bg-white dark:bg-slate-900">Department</th>
                        {months.map(m => (
                            <th key={m} className="py-3 px-4 text-right bg-white dark:bg-slate-900">{m}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-[12px]">
                    {allDepts.map((dept, index) => (
                        <tr key={index} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                            <td className="py-4 px-4 font-semibold text-slate-700 dark:text-slate-300">{dept}</td>
                            {months.map(m => {
                                const score = data.find(p => p.month === m)?.[dept];
                                return (
                                    <td key={m} className="py-4 px-4 text-right font-black text-slate-800 dark:text-slate-200">
                                        {score !== undefined ? score.toFixed(2) : '-'}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

const ProjectStageChartTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
        const item = payload[0];
        const total = item.payload.total;
        const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : 0;
        return (
            <div style={{
                backgroundColor: '#ffffff',
                border: '1px solid #f1f5f9',
                borderRadius: '12px',
                padding: '8px 14px',
                fontSize: '12px',
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(0,0,0,0.08)'
            }}>
                <span style={{ color: item.payload.color }}>■ </span>
                {item.name}: {item.value} <span style={{ color: '#64748b' }}>({pct}%)</span>
            </div>
        );
    }
    return null;
};

const ProjectStageChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    const total = data.reduce((sum, d) => sum + d.value, 0);
    const enrichedData = data.map(d => ({ ...d, total }));

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-6 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                    <Pie
                        data={enrichedData}
                        cx="50%"
                        cy="50%"
                        innerRadius={80}
                        outerRadius={115}
                        paddingAngle={8}
                        dataKey="value"
                        animationBegin={0}
                        animationDuration={1500}
                    >
                        {enrichedData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip content={<ProjectStageChartTooltip />} />
                </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap justify-center gap-8 mt-6">
                {enrichedData.map((entry, index) => {
                    const pct = total > 0 ? ((entry.value / total) * 100).toFixed(1) : 0;
                    return (
                        <div key={index} className="flex items-center gap-3">
                            <div className="w-4 h-4 rounded-full shadow-sm" style={{ backgroundColor: entry.color }} />
                            <span className="text-[12px] font-bold text-slate-700 dark:text-slate-300">
                                {entry.name}: {entry.value} <span className="text-slate-400 font-medium">({pct}%)</span>
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

const ProjectCapacityChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Limit to top 15 projects for the bar chart
    const chartData = [...data].slice(0, 15);

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: -10, bottom: 40 }}>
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
                    <Bar dataKey="capacity" fill="#3b82f6" radius={[6, 6, 0, 0]} barSize={25}>
                        {chartData.map((entry, index) => {
                            const colors = ['#3b82f6', '#2563eb', '#1d4ed8', '#1e40af', '#1e3a8a'];
                            return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />;
                        })}
                    </Bar>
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

    const [portfolioView, setPortfolioView] = useState('table');
    const [categoryView, setCategoryView] = useState('table');
    const [deptView, setDeptView] = useState('table');
    const [activeModalRating, setActiveModalRating] = useState(null);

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
                    value={data.portfolio_summary.filter(p => p.avg_score >= 3.5).length}
                    sub="Requires Mitigation"
                    icon={ShieldAlert}
                    theme="rose"
                />
                <KpiCard 
                    label="Operational Risks" 
                    value={data.portfolio_summary.reduce((acc, p) => acc + p.critical_count + p.high_count, 0)}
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

            {/* Projects & Capacity KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard 
                    label="Total Capacity" 
                    value={`${Math.round(data.project_capacities.reduce((acc, p) => acc + p.capacity, 0)).toLocaleString()} MWp`}
                    sub="Cumulative Capacity"
                    icon={Zap}
                    theme="emerald"
                />
                <KpiCard 
                    label="Pipeline Projects" 
                    value={data.project_stages.find(s => s.name === 'Pipeline')?.value || 0}
                    sub="In Development"
                    icon={Layers}
                    theme="blue"
                />
                <KpiCard 
                    label="Under Construction" 
                    value={data.project_stages.find(s => s.name === 'Under Construction')?.value || 0}
                    sub="Actively being built"
                    icon={TrendingUp}
                    theme="amber"
                />
                <KpiCard 
                    label="Operational Projects" 
                    value={data.project_stages.find(s => s.name === 'Operational')?.value || 0}
                    sub="Fully Commissioned"
                    icon={ShieldAlert}
                    theme="indigo"
                />
            </div>

            {/* Portfolio Health & Distribution */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                <SectionCard 
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-emerald min-h-[500px]"
                    title={
                        <div className="py-1">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Portfolio risk concentration</h3>
                            <p className="text-xs font-bold text-slate-400 mt-1">All active projects by risk score</p>
                        </div>
                    }
                    rightNode={
                        <div className="flex items-center gap-3">
                            <Link to="/projects" className="text-blue-600 text-xs font-bold flex items-center gap-1 hover:gap-2 transition-all mr-1 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-full shadow-sm border border-slate-200/40 dark:border-slate-700/50">
                                View all <ArrowRight size={14} />
                            </Link>
                            <ViewToggle view={portfolioView} onChange={setPortfolioView} showTrend={true} />
                        </div>
                    }
                >
                    {portfolioView === 'graph' ? (
                        <PortfolioStackedBar data={data.portfolio_summary} />
                    ) : portfolioView === 'trend' ? (
                        <div className="flex flex-col gap-6 w-full">
                            <PortfolioTrendChart data={data.portfolio_trend} />
                            <PortfolioTrendTable data={data.portfolio_trend} />
                        </div>
                    ) : (
                        <PortfolioTable data={data.portfolio_summary} />
                    )}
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
                    <RiskDonutChart data={data.risk_distribution} onSliceClick={setActiveModalRating} />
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
                    rightNode={<ViewToggle view={categoryView} onChange={setCategoryView} />}
                >
                    {categoryView === 'graph' ? (
                        <CategoryIntensityChart data={data.category_intensity} />
                    ) : (
                        <CategoryIntensityTable data={data.category_intensity} />
                    )}
                </SectionCard>
            </div>

            {/* Department Level Risks Curve */}
            <div className="grid grid-cols-1 gap-8">
                <SectionCard 
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-indigo min-h-[600px]"
                    title={
                        <div className="py-1">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Department historical performance</h3>
                            <p className="text-xs font-bold text-slate-400 mt-1">All departments average risk over last 6 months</p>
                        </div>
                    }
                    rightNode={<ViewToggle view={deptView} onChange={setDeptView} />}
                >
                    {deptView === 'graph' ? (
                        <DeptHistoricalChart data={data.department_historical} />
                    ) : (
                        <DeptHistoricalTable data={data.department_historical} />
                    )}
                </SectionCard>
            </div>

            {/* Rating Category Popup Modal */}
            {activeModalRating && createPortal(
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-5xl w-[90vw] p-8 shadow-2xl border border-slate-200/50 dark:border-slate-800 animate-scale-in">
                        <div className="flex justify-between items-center pb-4 border-b border-slate-100 dark:border-slate-800">
                            <div>
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <span className="h-3.5 w-3.5 rounded-full animate-pulse" style={{ backgroundColor: activeModalRating === 'Critical' ? '#ef4444' : activeModalRating === 'High' ? '#f97316' : '#eab308' }} />
                                    {activeModalRating} Priority Risks
                                </h3>
                                <p className="text-xs font-bold text-slate-400 mt-1">Listing all active risks in this category</p>
                            </div>
                            <button 
                                onClick={() => setActiveModalRating(null)}
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        
                        <div className="my-4 overflow-y-auto max-h-[60vh] pr-2 space-y-3">
                            {data.all_risks && data.all_risks.filter(r => r.rating === activeModalRating).length > 0 ? (
                                [...data.all_risks]
                                    .filter(r => r.rating === activeModalRating)
                                    .sort((a, b) => (b.score || 0) - (a.score || 0))
                                    .map((risk, idx) => (
                                        <Link 
                                            key={idx}
                                            to={`/projects/${risk.project_id}/risks`}
                                            onClick={() => setActiveModalRating(null)}
                                            className="flex justify-between items-center p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/50 hover:bg-slate-100/50 dark:hover:bg-slate-800/80 transition-colors duration-200 group/risk"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate group-hover/risk:text-blue-600 dark:group-hover/risk:text-blue-400 transition-colors">{risk.risk_name}</h4>
                                                <p className="text-xs text-slate-400 font-bold mt-1 truncate">{risk.project_name} ({risk.project_code})</p>
                                            </div>
                                            <span className="text-sm font-black text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 px-3.5 py-1.5 rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-sm min-w-[58px] text-center ml-4 shrink-0">
                                                {risk.score}
                                            </span>
                                        </Link>
                                    ))
                            ) : (
                                <p className="text-center text-sm font-bold text-slate-400 py-8">No risks found in this category.</p>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default RiskDashboard;
