import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { loadXlsx } from '../utils/lazyXlsx';
import PageTitleBar from '../components/common/PageTitleBar';
import GraphCard from '../components/common/GraphCard';
import Skeleton from '../components/common/Skeleton';
import DataTable from '../components/common/DataTable';
import { AlertCircle, TrendingUp, TrendingDown, Minus, ArrowRight, ShieldAlert, Zap, Layers, PieChart as PieChartIcon, LayoutGrid, Users, Loader2, ChevronUp, ChevronDown, Download, Clock, Award } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { useLiveRefresh } from '../contexts/RealtimeContext';
import { BarChart, Bar, ComposedChart, LabelList, LineChart, Line, ReferenceLine, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend, PieChart, Pie, Treemap } from 'recharts';

const EXCEL_BORDER = { style: 'thin', color: { rgb: 'D9DEE5' } };
const EXCEL_BORDERS = { top: EXCEL_BORDER, bottom: EXCEL_BORDER, left: EXCEL_BORDER, right: EXCEL_BORDER };

const downloadExcel = async (rows, filename, { sheetName = 'Sheet1', headerColor = '1e293b', wrapColumns = [] } = {}) => {
    if (!rows || rows.length === 0) return;
    const XLSX = await loadXlsx();
    const headers = Object.keys(rows[0]);
    const ws = XLSX.utils.json_to_sheet(rows);

    headers.forEach((_, c) => {
        const ref = XLSX.utils.encode_cell({ r: 0, c });
        ws[ref].s = {
            font: { bold: true, color: { rgb: 'FFFFFF' } },
            fill: { fgColor: { rgb: headerColor } },
            alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
            border: EXCEL_BORDERS
        };
    });
    for (let r = 1; r <= rows.length; r++) {
        headers.forEach((h, c) => {
            const ref = XLSX.utils.encode_cell({ r, c });
            if (!ws[ref]) return;
            ws[ref].s = {
                border: EXCEL_BORDERS,
                alignment: { vertical: 'center', wrapText: wrapColumns.includes(h) },
                fill: r % 2 === 0 ? { fgColor: { rgb: 'F8FAFC' } } : undefined
            };
        });
    }

    ws['!cols'] = headers.map(h => ({
        wch: wrapColumns.includes(h) ? 50 : Math.min(Math.max(h.length, ...rows.map(row => String(row[h] ?? '').length)) + 2, 45)
    }));
    ws['!rows'] = [{ hpt: 22 }, ...(wrapColumns.length ? rows.map(() => ({ hpt: 90 })) : [])];
    ws['!autofilter'] = { ref: ws['!ref'] };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `${filename}.xlsx`);
};

const HEATMAP_CELL_STYLE = (avgScore, count) => {
    if (count === 0) return { fill: 'F8FAFC', font: '94A3B8' };
    if (avgScore >= 3.5) return { fill: 'DC2626', font: 'FFFFFF' };
    if (avgScore >= 2.8) return { fill: 'F97316', font: 'FFFFFF' };
    if (avgScore >= 2.0) return { fill: 'F59E0B', font: 'FFFFFF' };
    return { fill: '10B981', font: 'FFFFFF' };
};

const downloadHeatmapExcel = async (heatmapData, filename = 'Likelihood_Impact_Heatmap') => {
    const likelihoods = [5, 4, 3, 2, 1];
    const impacts = [1, 2, 3, 4, 5];
    const findCell = (l, i) => heatmapData.find(d => d.likelihood === l && d.impact === i)
        || { likelihood: l, impact: i, count: 0, avg_score: (l * i) / 5, avg_weight: 1.0 };

    const aoa = [
        ['Likelihood \\ Impact', ...impacts.map(i => `Impact ${i}`)],
        ...likelihoods.map(l => [
            `Likelihood ${l}`,
            ...impacts.map(i => {
                const cell = findCell(l, i);
                const risks = cell.count === 0 ? '0 risks' : `${cell.count} risk${cell.count === 1 ? '' : 's'}`;
                return `${cell.avg_score.toFixed(1)}  |  ${risks}  |  wt ${cell.avg_weight.toFixed(2)}`;
            })
        ])
    ];

    const XLSX = await loadXlsx();
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    impacts.forEach((_, cIdx) => {
        const ref = XLSX.utils.encode_cell({ r: 0, c: cIdx + 1 });
        ws[ref].s = {
            font: { bold: true, color: { rgb: 'FFFFFF' } },
            fill: { fgColor: { rgb: '1e293b' } },
            alignment: { horizontal: 'center', vertical: 'center' },
            border: EXCEL_BORDERS
        };
    });
    ws[XLSX.utils.encode_cell({ r: 0, c: 0 })].s = {
        font: { bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '1e293b' } },
        alignment: { horizontal: 'center', vertical: 'center' },
        border: EXCEL_BORDERS
    };

    likelihoods.forEach((l, rIdx) => {
        const r = rIdx + 1;
        ws[XLSX.utils.encode_cell({ r, c: 0 })].s = {
            font: { bold: true },
            fill: { fgColor: { rgb: 'F1F5F9' } },
            alignment: { horizontal: 'center', vertical: 'center' },
            border: EXCEL_BORDERS
        };
        impacts.forEach((i, cIdx) => {
            const c = cIdx + 1;
            const cell = findCell(l, i);
            const { fill, font } = HEATMAP_CELL_STYLE(cell.avg_score, cell.count);
            const ref = XLSX.utils.encode_cell({ r, c });
            ws[ref].s = {
                font: { bold: true, color: { rgb: font } },
                fill: { fgColor: { rgb: fill } },
                alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
                border: EXCEL_BORDERS
            };
        });
    });

    ws['!cols'] = [{ wch: 18 }, ...impacts.map(() => ({ wch: 20 }))];
    ws['!rows'] = aoa.map(() => ({ hpt: 30 }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Heatmap');
    XLSX.writeFile(wb, `${filename}.xlsx`);
};

const DownloadButton = ({ onClick, title = 'Download Excel' }) => (
    <button
        type="button"
        onClick={onClick}
        title={title}
        className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:shadow-sm transition-all shrink-0"
    >
        <Download size={14} strokeWidth={2.5} />
    </button>
);

const ViewToggle = ({ view, onChange, showTrend = false, mobile = false }) => {
    const btnClass = (active) => clsx(
        "rounded-md transition-all duration-200 flex items-center gap-1.5",
        mobile ? "px-3 py-1.5 text-[11px] font-bold" : "p-1.5",
        active
            ? "bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white"
            : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
    );
    return (
        <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/50 dark:border-slate-700/50 shrink-0">
            <button type="button" onClick={() => onChange('graph')} className={btnClass(view === 'graph')} title="Graph View">
                <PieChartIcon size={14} strokeWidth={2.5} />
                {mobile && <span>Graph</span>}
            </button>
            <button type="button" onClick={() => onChange('table')} className={btnClass(view === 'table')} title="Table View">
                <LayoutGrid size={14} strokeWidth={2.5} />
                {mobile && <span>Table</span>}
            </button>
            {showTrend && (
                <button type="button" onClick={() => onChange('trend')} className={btnClass(view === 'trend')} title="Trend View">
                    <TrendingUp size={14} strokeWidth={2.5} />
                    {mobile && <span>Trend</span>}
                </button>
            )}
        </div>
    );
};

const PortfolioStackedBar = ({ data, onProjectClick }) => {
    if (!data || data.length === 0) return null;

    const chartData = [...data]
        .sort((a, b) => b.avg_score - a.avg_score)
        .map(p => ({
            id: p.id,
            name: p.name.length > 15 ? p.name.substring(0, 12) + '...' : p.name,
            fullName: p.name,
            'Critical': p.critical_count,
            'High': p.high_count,
            'Medium': p.med_count
        }));

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-4 overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200">
            <div className="min-w-[1200px] h-[360px]">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 20, right: 30, left: -20, bottom: 40 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" vertical={false} />
                        <XAxis
                            dataKey="name"
                            tick={{ fill: 'var(--graph-text)', fontSize: 9, fontWeight: 700 }}
                            tickLine={false}
                            axisLine={{ stroke: 'var(--border-light)' }}
                            interval={0}
                            angle={-45}
                            textAnchor="end"
                            height={60}
                        />
                        <YAxis
                            tick={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 600 }}
                            tickLine={false}
                            axisLine={false}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: 'var(--bg-card)',
                                border: '1px solid var(--border-light)',
                                borderRadius: '12px',
                                boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                                fontSize: '12px',
                                fontWeight: 700
                            }}
                            cursor={{ fill: 'var(--border-light)', opacity: 0.3 }}
                        />
                        <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px', fontSize: '11px', fontWeight: 600 }} />
                        <Bar dataKey="Medium" stackId="a" fill="#eab308" radius={[0, 0, 0, 0]} barSize={24}>
                            <LabelList dataKey="Medium" position="center" formatter={(v) => v > 0 ? v : ''} style={{ fill: '#fff', fontSize: 10, fontWeight: 700 }} />
                            {chartData.map((entry, index) => (
                                <Cell
                                    key={`cell-med-${index}`}
                                    fill="#eab308"
                                    onClick={() => onProjectClick && onProjectClick(entry.id)}
                                    className="cursor-pointer hover:opacity-80 transition-opacity"
                                />
                            ))}
                        </Bar>
                        <Bar dataKey="High" stackId="a" fill="#f97316" radius={[0, 0, 0, 0]} barSize={24}>
                            <LabelList dataKey="High" position="center" formatter={(v) => v > 0 ? v : ''} style={{ fill: '#fff', fontSize: 10, fontWeight: 700 }} />
                            {chartData.map((entry, index) => (
                                <Cell
                                    key={`cell-high-${index}`}
                                    fill="#f97316"
                                    onClick={() => onProjectClick && onProjectClick(entry.id)}
                                    className="cursor-pointer hover:opacity-80 transition-opacity"
                                />
                            ))}
                        </Bar>
                        <Bar dataKey="Critical" stackId="a" fill="#ef4444" radius={[6, 6, 0, 0]} barSize={24}>
                            <LabelList dataKey="Critical" position="center" formatter={(v) => v > 0 ? v : ''} style={{ fill: '#fff', fontSize: 10, fontWeight: 700 }} />
                            {chartData.map((entry, index) => (
                                <Cell
                                    key={`cell-crit-${index}`}
                                    fill="#ef4444"
                                    onClick={() => onProjectClick && onProjectClick(entry.id)}
                                    className="cursor-pointer hover:opacity-80 transition-opacity"
                                />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};

const TREND_BADGE = {
    down: <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-emerald-250 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold"><TrendingDown size={12} strokeWidth={3} />Decreasing</span>,
    up: <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 text-[11px] font-bold"><TrendingUp size={12} strokeWidth={3} />Increasing</span>,
    stable: <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-amber-250 bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold"><Minus size={12} strokeWidth={3} />No Change</span>,
};

const scoreBadgeClass = (score) => clsx(
    "inline-block px-2.5 py-1 rounded-full text-[11px] font-bold text-center min-w-[38px]",
    score >= 3.5 ? "bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400" :
        score >= 2.8 ? "bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400" :
            score >= 2.0 ? "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400" :
                "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400"
);

const PortfolioTable = ({ data, onProjectClick }) => {
    if (!data || data.length === 0) return null;

    const rows = data.map((p) => {
        const significantCount = p.critical_count + p.high_count + p.med_count;
        return { ...p, concentration_score: significantCount > 0 ? p.avg_score / significantCount : null };
    });

    const columns = [
        {
            key: 'name',
            label: 'Project Name',
            render: (val, proj) => (
                <Link to={`/projects/${proj.id}/risks`} title={val} className="block max-w-[200px] truncate font-bold text-slate-800 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                    {val}
                    <span className="block text-[10px] text-slate-400 font-semibold">{proj.code}</span>
                </Link>
            ),
        },
        {
            key: 'trend',
            label: 'Trend',
            filterType: 'select',
            filterOptions: [{ value: 'down', label: 'Decreasing' }, { value: 'up', label: 'Increasing' }, { value: 'stable', label: 'No Change' }],
            render: (val) => <div className="inline-flex items-center justify-center">{TREND_BADGE[val] || TREND_BADGE.stable}</div>,
        },
        {
            key: 'stage',
            label: 'Stage',
            filterType: 'select',
            filterOptions: ['Pipeline', 'Under Construction', 'Operational'],
            render: (val) => <span className="text-slate-600 dark:text-slate-400">{val}</span>,
        },
        {
            key: 'technology',
            label: 'Technology',
            render: (val) => (
                val && val.toLowerCase().includes('hybrid') ? (
                    <div className="flex flex-col leading-tight">
                        <span className="font-semibold text-slate-850 dark:text-slate-200">Hybrid</span>
                        <span className="text-[9px] text-slate-400 font-semibold">Solar + Wind</span>
                    </div>
                ) : (
                    <span className="text-slate-600 dark:text-slate-400">{val || '-'}</span>
                )
            ),
        },
        { key: 'critical_count', label: 'Critical', className: 'text-center', render: (val) => <span className="font-bold text-rose-600">{val}</span> },
        { key: 'high_count', label: 'High', className: 'text-center', render: (val) => <span className="font-bold text-orange-500">{val}</span> },
        { key: 'med_count', label: 'Medium', className: 'text-center', render: (val) => <span className="font-bold text-amber-500">{val}</span> },
        {
            key: 'avg_score',
            label: 'Avg Score',
            className: 'text-center',
            render: (val) => <span className={scoreBadgeClass(val)}>{val.toFixed(1)}</span>,
        },
        {
            key: 'concentration_score',
            label: 'Concentration',
            className: 'text-center',
            // Risk score / count of medium+high+critical risks -- how concentrated
            // the score is across a few risks vs. diluted across many.
            render: (val) => val !== null ? <span className="italic font-semibold text-slate-600 dark:text-slate-400">{val.toFixed(2)}</span> : <span className="text-slate-300 dark:text-slate-700">—</span>,
        },
    ];

    return (
        <div className="w-full flex flex-col" style={{ height: '450px' }}>
            <DataTable paginated={false} columns={columns} rows={rows} rowKey="id" defaultSort={{ key: 'avg_score', direction: 'desc' }} />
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
                <ComposedChart data={enrichedData} margin={{ top: 30, right: 30, left: -10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" vertical={false} />
                    <XAxis
                        dataKey="month"
                        tick={{ fill: 'var(--graph-text)', fontSize: 10, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--border-light)' }}
                    />
                    <YAxis
                        tick={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                    />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-light)',
                            borderRadius: '12px',
                            boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                            fontSize: '12px',
                            fontWeight: 700
                        }}
                        cursor={{ fill: 'var(--border-light)', opacity: 0.3 }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px', fontSize: '11px', fontWeight: 600 }} />

                    {/* Stacked Bars for Medium, High, Critical */}
                    <Bar dataKey="Medium" name="Medium" stackId="riskStack" fill="#eab308" maxBarSize={32}>
                        <LabelList dataKey="Medium" position="center" formatter={(v) => v > 0 ? v : ''} style={{ fill: '#fff', fontSize: 10, fontWeight: 700 }} />
                    </Bar>
                    <Bar dataKey="High" name="High" stackId="riskStack" fill="#f97316" maxBarSize={32}>
                        <LabelList dataKey="High" position="center" formatter={(v) => v > 0 ? v : ''} style={{ fill: '#fff', fontSize: 10, fontWeight: 700 }} />
                    </Bar>
                    <Bar dataKey="Critical" name="Critical" stackId="riskStack" fill="#ef4444" radius={[6, 6, 0, 0]} maxBarSize={32}>
                        <LabelList dataKey="Critical" position="center" formatter={(v) => v > 0 ? v : ''} style={{ fill: '#fff', fontSize: 10, fontWeight: 700 }} />
                    </Bar>

                    {/* Total Line on top of Stacked Bars */}
                    <Line
                        type="monotone"
                        dataKey="Total"
                        name="Total"
                        stroke="#3b82f6"
                        strokeWidth={4}
                        dot={{ r: 6, fill: 'var(--bg-card)', stroke: '#3b82f6', strokeWidth: 3 }}
                        activeDot={{ r: 8 }}
                    >
                        <LabelList dataKey="Total" position="top" offset={12} style={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 800 }} />
                    </Line>
                </ComposedChart>
            </ResponsiveContainer>
        </div>
    );
};

const PortfolioTrendTable = ({ data }) => {
    if (!data || data.length === 0) return null;

    const rows = data.map((row) => ({ ...row, Total: row.Critical + row.High + row.Medium }));
    const columns = [
        { key: 'month', label: 'Month', render: (val) => <span className="font-bold text-slate-700 dark:text-slate-300">{val}</span> },
        { key: 'Critical', label: 'Critical', className: 'text-center', render: (val) => <span className="font-bold text-rose-600">{val}</span> },
        { key: 'High', label: 'High', className: 'text-center', render: (val) => <span className="font-bold text-orange-500">{val}</span> },
        { key: 'Medium', label: 'Medium', className: 'text-center', render: (val) => <span className="font-bold text-amber-500">{val}</span> },
        { key: 'Total', label: 'Total', className: 'text-center', render: (val) => <span className="font-black text-blue-600 dark:text-blue-400">{val}</span> },
    ];

    return (
        <div className="w-full flex flex-col" style={{ height: '400px' }}>
            <DataTable
                paginated={false}
                columns={columns}
                rows={rows}
                rowKey="month"
                exportFileName="Portfolio_Trend"
                emptyTitle="No trend data"
                emptyDescription="Monthly totals appear once snapshots exist."
            />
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
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-light)',
                borderRadius: '12px',
                padding: '8px 14px',
                fontSize: '12px',
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(0,0,0,0.08)'
            }}>
                <span style={{ color: item.payload.color }}>■ </span>
                {item.name}: {item.value} <span style={{ color: 'var(--text-muted)' }}>({pct}%)</span>
            </div>
        );
    }
    return null;
};

const renderCustomizedPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, value }) => {
    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);

    if (value === 0) return null;

    return (
        <text
            x={x}
            y={y}
            fill="#ffffff"
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fontSize: '12px', fontWeight: 900 }}
        >
            {value}
        </text>
    );
};

const RiskCountHistogram = ({ data, onSliceClick }) => {
    if (!data || data.length === 0) return null;

    const total = data.reduce((sum, d) => sum + d.value, 0);
    const enrichedData = data.map(d => ({ ...d, total }));

    return (
        <div className="flex-1 min-h-[440px] w-full px-2 py-4 flex flex-col items-center justify-center">
            <div className="flex-1 min-h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={enrichedData} margin={{ top: 24, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-light)" />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fontWeight: 700, fill: 'var(--text-muted)' }} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
                    <Tooltip cursor={{ fill: 'transparent' }} content={<RiskDonutChartTooltip />} />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]} animationBegin={0} animationDuration={1500} label={{ position: 'top', fontSize: 12, fontWeight: 900, fill: 'var(--text-main)' }}>
                        {enrichedData.map((entry, index) => (
                            <Cell
                                key={`cell-${index}`}
                                fill={entry.color}
                                onClick={() => onSliceClick && onSliceClick(entry.name)}
                                className="cursor-pointer hover:opacity-80 transition-opacity"
                            />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-8 mt-4">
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

const CategoryIntensityChart = ({ data, onCategoryClick }) => {
    if (!data || data.length === 0) return null;
    const chartData = data.map(c => ({
        fullName: c.name,
        name: c.name.replace(' Risk', ''),
        'Score': Number(c.avg_score)
    }));

    return (
        <div className="flex-1 min-h-[450px] w-full px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ top: 10, right: 40, left: 20, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis
                        dataKey="name"
                        type="category"
                        tick={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={false}
                        width={140}
                    />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-light)',
                            borderRadius: '12px',
                            fontSize: '12px',
                            fontWeight: 700
                        }}
                        cursor={{ fill: 'var(--border-light)', opacity: 0.3 }}
                    />
                    <Bar dataKey="Score" radius={[0, 6, 6, 0]} maxBarSize={28}>
                        <LabelList dataKey="Score" position="right" offset={8} formatter={(v) => v.toFixed(1)} style={{ fill: 'var(--graph-text)', fontSize: 10, fontWeight: 700 }} />
                        {chartData.map((entry, index) => {
                            const val = entry.Score;
                            let color = '#10b981'; // Green (< 2.0)
                            if (val >= 3.5) color = '#ef4444'; // Red (>= 3.5)
                            else if (val >= 2.8) color = '#f97316'; // Orange (>= 2.8)
                            else if (val >= 2.0) color = '#eab308'; // Yellow (>= 2.0)
                            return (
                                <Cell
                                    key={`cell-${index}`}
                                    fill={color}
                                    onClick={() => onCategoryClick && onCategoryClick(entry.fullName || entry.name)}
                                    className="cursor-pointer hover:opacity-80 transition-opacity"
                                />
                            );
                        })}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const AgingRisksChart = ({ data, onRiskClick }) => {
    if (!data || data.length === 0) return null;
    const chartData = data.map(r => ({
        risk_id: r.risk_id,
        project_id: r.project_id,
        name: r.risk_name,
        code: r.project_code,
        Days: r.aging_days
    })).slice(0, 10).reverse();

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ top: 10, right: 40, left: 20, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis
                        dataKey="name"
                        type="category"
                        tick={{ fill: 'var(--graph-text)', fontSize: 10, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={false}
                        width={140}
                    />
                    <Tooltip
                        formatter={(v, n, p) => [`${v} days`, p.payload.code]}
                        contentStyle={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '12px', fontSize: '12px', fontWeight: 700 }}
                        cursor={{ fill: 'var(--border-light)', opacity: 0.3 }}
                    />
                    <Bar dataKey="Days" fill="#f59e0b" radius={[0, 6, 6, 0]} maxBarSize={22}>
                        <LabelList dataKey="Days" position="right" offset={8} formatter={(v) => `${v}d`} style={{ fill: 'var(--graph-text)', fontSize: 10, fontWeight: 700 }} />
                        {chartData.map((entry, index) => (
                            <Cell
                                key={`cell-${index}`}
                                fill="#f59e0b"
                                onClick={() => onRiskClick && onRiskClick(entry)}
                                className="cursor-pointer hover:opacity-80 transition-opacity"
                            />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const ScoreDeltaChart = ({ data, onRiskClick }) => {
    if (!data || data.length === 0) return null;
    const chartData = data.map(r => ({
        risk_id: r.risk_id,
        project_id: r.project_id,
        name: r.risk_name,
        code: r.project_code,
        'Delta': r.delta
    })).slice(0, 10).reverse();

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ top: 10, right: 40, left: 20, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis
                        dataKey="name"
                        type="category"
                        tick={{ fill: 'var(--graph-text)', fontSize: 10, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={false}
                        width={140}
                    />
                    <Tooltip
                        formatter={(v, n, p) => [(v > 0 ? '+' : '') + v.toFixed(1), p.payload.code]}
                        contentStyle={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '12px', fontSize: '12px', fontWeight: 700 }}
                        cursor={{ fill: 'var(--border-light)', opacity: 0.3 }}
                    />
                    <ReferenceLine x={0} stroke="var(--border-light)" />
                    <Bar dataKey="Delta" radius={[0, 6, 6, 0]} maxBarSize={22}>
                        <LabelList dataKey="Delta" position="right" offset={8} formatter={(v) => (v > 0 ? '+' : '') + v.toFixed(1)} style={{ fill: 'var(--graph-text)', fontSize: 10, fontWeight: 700 }} />
                        {chartData.map((entry, index) => (
                            <Cell
                                key={`cell-${index}`}
                                fill={entry.Delta > 0 ? '#ef4444' : '#10b981'}
                                onClick={() => onRiskClick && onRiskClick(entry)}
                                className="cursor-pointer hover:opacity-80 transition-opacity"
                            />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const scoreSeverityColor = (val) => (
    val >= 3.5 ? '#ef4444' : val >= 2.8 ? '#f97316' : val >= 2.0 ? '#eab308' : '#10b981'
);

const HighestEverTreemapCell = (props) => {
    const { x, y, width, height, name, score, onRiskClick, project_id, risk_id } = props;
    if (!width || !height || width <= 0 || height <= 0 || score === undefined) return null;
    const showLabel = width > 55 && height > 34;
    return (
        <g onClick={() => onRiskClick && onRiskClick({ project_id, risk_id })} className="cursor-pointer hover:opacity-85 transition-opacity">
            <rect x={x} y={y} width={width} height={height} style={{ fill: scoreSeverityColor(score), stroke: 'var(--bg-card)', strokeWidth: 2 }} />
            {showLabel && (
                <>
                    <text x={x + 8} y={y + 20} fill="#fff" fontSize={13} fontWeight={800}>{score.toFixed(1)}</text>
                    <text x={x + 8} y={y + 34} fill="#fff" fillOpacity={0.9} fontSize={9} fontWeight={600}>
                        {name && name.length > (width / 6) ? `${name.slice(0, Math.max(6, Math.floor(width / 6)))}…` : name}
                    </text>
                </>
            )}
        </g>
    );
};

const HighestEverChart = ({ data, onRiskClick }) => {
    if (!data || data.length === 0) return null;
    const chartData = data.slice(0, 10).map(r => ({
        risk_id: r.risk_id,
        project_id: r.project_id,
        name: r.risk_name,
        code: r.project_code,
        score: r.score,
        size: Math.max(r.score, 0.1)
    }));

    return (
        <div className="flex-1 min-h-[400px] w-full px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
                <Treemap data={chartData} dataKey="size" stroke="var(--bg-card)" content={<HighestEverTreemapCell onRiskClick={onRiskClick} />}>
                    <Tooltip
                        formatter={(_v, _n, p) => [p.payload.score?.toFixed(1) ?? '-', p.payload.code]}
                        labelFormatter={(_l, p) => p?.[0]?.payload?.name}
                        contentStyle={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: '12px', fontSize: '12px', fontWeight: 700 }}
                    />
                </Treemap>
            </ResponsiveContainer>
        </div>
    );
};

const CategoryIntensityTable = ({ data, onCategoryClick }) => {
    if (!data || data.length === 0) return null;

    const columns = [
        {
            key: 'name',
            label: 'Taxonomy Category',
            render: (val, row) => (
                <button
                    type="button"
                    onClick={() => onCategoryClick && onCategoryClick(row.name)}
                    className="font-bold text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:underline text-left cursor-pointer transition-colors"
                >
                    {val}
                </button>
            ),
        },
        { key: 'exposed_projects', label: 'Exposed Projects', className: 'text-center', render: (val) => <span className="text-slate-600 dark:text-slate-400 font-bold">{val}</span> },
        {
            key: 'intensity',
            label: 'Intensity Level',
            filterType: 'select',
            filterOptions: ['Critical', 'High', 'Medium', 'Low'],
            render: (val) => (
                <span className={clsx(
                    "inline-block px-2.5 py-1 rounded-full text-[11px] font-bold text-center min-w-[70px]",
                    val === 'Critical' ? "bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400" :
                        val === 'High' ? "bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400" :
                            val === 'Medium' ? "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400" :
                                "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400"
                )}>
                    {val}
                </span>
            ),
        },
        {
            key: 'avg_score',
            label: 'Avg Score',
            className: 'text-center',
            render: (val) => <span className="font-black text-slate-800 dark:text-slate-200">{val.toFixed(1)}</span>,
        },
    ];

    return (
        <div className="w-full flex flex-col" style={{ height: '450px' }}>
            <DataTable paginated={false} columns={columns} rows={data} rowKey="name" defaultSort={{ key: 'avg_score', direction: 'desc' }} />
        </div>
    );
};

const CategoryStageExposureTable = ({ data, stage, onCategoryClick }) => {
    const rows = (data || []).filter((r) => r.stage === stage);
    if (rows.length === 0) return <p className="p-4 text-slate-400 text-sm">No categories have a High+ risk across any {stage} project.</p>;

    const columns = [
        {
            key: 'category',
            label: 'Taxonomy Category',
            render: (val) => (
                <button
                    type="button"
                    onClick={() => onCategoryClick && onCategoryClick(val)}
                    className="font-bold text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:underline text-left cursor-pointer transition-colors"
                >
                    {val}
                </button>
            ),
        },
        {
            key: 'high_risk_projects',
            label: 'High+ Risk Projects',
            className: 'text-center',
            render: (val, row) => <span className="font-bold text-slate-800 dark:text-slate-200">{val} of {row.total_projects}</span>,
        },
        {
            key: 'pct',
            label: 'Exposure',
            render: (val) => (
                <div className="flex items-center gap-2 min-w-[120px]">
                    <div className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                            className={clsx("h-full rounded-full", val >= 50 ? "bg-rose-500" : val >= 25 ? "bg-orange-500" : "bg-amber-400")}
                            style={{ width: `${Math.min(100, val)}%` }}
                        />
                    </div>
                    <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 w-10 text-right">{val}%</span>
                </div>
            ),
        },
    ];

    return (
        <div className="w-full flex flex-col" style={{ height: '400px' }}>
            <DataTable paginated={false} columns={columns} rows={rows} rowKey="category" defaultSort={{ key: 'pct', direction: 'desc' }} />
        </div>
    );
};

const DeptHistoricalChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Extract all unique departments (all keys except 'month' from all data objects)
    const allDepts = Array.from(new Set(
        data.flatMap(point => Object.keys(point).filter(k => k !== 'month'))
    )).sort();

    // Get the list of all months
    const allMonths = data.map(point => point.month); // e.g. ["Apr 2026", "May 2026"]

    // Transform data to group by department
    const transformedData = allDepts.map(dept => {
        const row = { department: dept };
        allMonths.forEach(m => {
            const monthPoint = data.find(p => p.month === m);
            row[m] = monthPoint ? monthPoint[dept] : 0;
        });
        return row;
    });

    const monthColors = {
        "Apr 2026": "url(#colorApr)", // Premium purple-to-indigo gradient
        "May 2026": "url(#colorMay)", // Warm sunset orange-to-red gradient
    };

    const lineColors = {
        "Apr 2026": "#8b5cf6", // Indigo/Purple line
        "May 2026": "#f97316", // Warm Orange/Red line
    };

    const fallbackColors = ["#3b82f6", "#ef4444", "#f59e0b", "#10b981"];

    return (
        <div className="flex-1 min-h-[450px] w-full px-4 py-6">
            <ResponsiveContainer width="100%" height={380}>
                <ComposedChart data={transformedData} margin={{ top: 20, right: 30, left: -10, bottom: 20 }} barCategoryGap="25%" barGap={6}>
                    <defs>
                        <linearGradient id="colorApr" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#a855f7" stopOpacity={0.95} />
                            <stop offset="100%" stopColor="#6366f1" stopOpacity={0.65} />
                        </linearGradient>
                        <linearGradient id="colorMay" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#fb923c" stopOpacity={0.95} />
                            <stop offset="100%" stopColor="#ef4444" stopOpacity={0.85} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" vertical={false} />
                    <XAxis
                        dataKey="department"
                        tick={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--border-light)' }}
                    />
                    <YAxis
                        tick={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                        domain={[0, 'auto']}
                    />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-light)',
                            borderRadius: '16px',
                            boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
                            fontSize: '12px',
                            fontWeight: 800,
                            padding: '12px 16px',
                        }}
                        labelStyle={{ color: 'var(--text-main)' }}
                        cursor={{ fill: 'rgba(99, 102, 241, 0.03)' }}
                    />
                    <Legend
                        verticalAlign="top"
                        align="right"
                        wrapperStyle={{ paddingBottom: '25px' }}
                        content={(props) => {
                            const { payload } = props;
                            if (!payload) return null;
                            const uniquePayload = payload.filter(
                                (entry, index, self) =>
                                    index === self.findIndex((t) => t.value === entry.value)
                            );
                            const displayColors = {
                                "Apr 2026": "#8b5cf6",
                                "May 2026": "#f97316"
                            };
                            return (
                                <div className="flex justify-end gap-6 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                    {uniquePayload.map((entry, index) => (
                                        <div key={index} className="flex items-center gap-2">
                                            <span
                                                className="w-3 h-3 rounded-full inline-block"
                                                style={{
                                                    backgroundColor: displayColors[entry.value] || entry.color
                                                }}
                                            />
                                            <span>{entry.value}</span>
                                        </div>
                                    ))}
                                </div>
                            );
                        }}
                    />
                    {allMonths.map((month, idx) => (
                        <Bar
                            key={`bar-${month}`}
                            dataKey={month}
                            fill={monthColors[month] || fallbackColors[idx % fallbackColors.length]}
                            radius={[6, 6, 0, 0]}
                            maxBarSize={28}
                            animationDuration={1500}
                        >
                            <LabelList dataKey={month} position="top" offset={6} formatter={(v) => v > 0 ? v.toFixed(1) : ''} style={{ fill: 'var(--graph-text)', fontSize: 9, fontWeight: 700 }} />
                        </Bar>
                    ))}
                </ComposedChart>
            </ResponsiveContainer>
        </div>
    );
};

const CategoryHistoricalChart = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Extract all unique categories (all keys except 'month' from all data objects)
    const allCats = Array.from(new Set(
        data.flatMap(point => Object.keys(point).filter(k => k !== 'month'))
    )).sort();

    // Get the list of all months
    const allMonths = data.map(point => point.month); // e.g. ["Apr 2026", "May 2026"]

    // Transform data to group by category
    const transformedData = allCats.map(cat => {
        const row = { category: cat };
        allMonths.forEach(m => {
            const monthPoint = data.find(p => p.month === m);
            row[m] = monthPoint ? monthPoint[cat] : 0;
        });
        return row;
    });

    const monthColors = {
        "Apr 2026": "url(#colorAprCat)", // Premium purple-to-indigo gradient
        "May 2026": "url(#colorMayCat)", // Warm sunset orange-to-red gradient
    };

    const lineColors = {
        "Apr 2026": "#8b5cf6", // Indigo/Purple line
        "May 2026": "#f97316", // Warm Orange/Red line
    };

    const fallbackColors = ["#3b82f6", "#ef4444", "#f59e0b", "#10b981"];

    return (
        <div className="flex-1 min-h-[450px] w-full px-4 py-6">
            <ResponsiveContainer width="100%" height={380}>
                <ComposedChart data={transformedData} margin={{ top: 20, right: 30, left: -10, bottom: 20 }} barCategoryGap="25%" barGap={6}>
                    <defs>
                        <linearGradient id="colorAprCat" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#a855f7" stopOpacity={0.95} />
                            <stop offset="100%" stopColor="#6366f1" stopOpacity={0.65} />
                        </linearGradient>
                        <linearGradient id="colorMayCat" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#fb923c" stopOpacity={0.95} />
                            <stop offset="100%" stopColor="#ef4444" stopOpacity={0.85} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" vertical={false} />
                    <XAxis
                        dataKey="category"
                        tick={{ fill: 'var(--graph-text)', fontSize: 10, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--border-light)' }}
                    />
                    <YAxis
                        tick={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                        domain={[0, 'auto']}
                    />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-light)',
                            borderRadius: '16px',
                            boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
                            fontSize: '12px',
                            fontWeight: 800,
                            padding: '12px 16px',
                        }}
                        labelStyle={{ color: 'var(--text-main)' }}
                        cursor={{ fill: 'rgba(99, 102, 241, 0.03)' }}
                    />
                    <Legend
                        verticalAlign="top"
                        align="right"
                        wrapperStyle={{ paddingBottom: '25px' }}
                        content={(props) => {
                            const { payload } = props;
                            if (!payload) return null;
                            const uniquePayload = payload.filter(
                                (entry, index, self) =>
                                    index === self.findIndex((t) => t.value === entry.value)
                            );
                            const displayColors = {
                                "Apr 2026": "#8b5cf6",
                                "May 2026": "#f97316"
                            };
                            return (
                                <div className="flex justify-end gap-6 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                    {uniquePayload.map((entry, index) => (
                                        <div key={index} className="flex items-center gap-2">
                                            <span
                                                className="w-3 h-3 rounded-full inline-block"
                                                style={{
                                                    backgroundColor: displayColors[entry.value] || entry.color
                                                }}
                                            />
                                            <span>{entry.value}</span>
                                        </div>
                                    ))}
                                </div>
                            );
                        }}
                    />
                    {allMonths.map((month, idx) => (
                        <Bar
                            key={`bar-${month}`}
                            dataKey={month}
                            fill={monthColors[month] || fallbackColors[idx % fallbackColors.length]}
                            radius={[6, 6, 0, 0]}
                            maxBarSize={28}
                            animationDuration={1500}
                        >
                            <LabelList dataKey={month} position="top" offset={6} formatter={(v) => v > 0 ? v.toFixed(1) : ''} style={{ fill: 'var(--graph-text)', fontSize: 9, fontWeight: 700 }} />
                        </Bar>
                    ))}
                    {allMonths.map((month, idx) => (
                        <Line
                            key={`line-${month}`}
                            type="monotone"
                            dataKey={month}
                            stroke={lineColors[month] || fallbackColors[idx % fallbackColors.length]}
                            strokeWidth={3}
                            dot={{ r: 4, fill: 'var(--bg-card)', stroke: lineColors[month] || fallbackColors[idx % fallbackColors.length], strokeWidth: 2 }}
                            activeDot={{ r: 6 }}
                            legendType="none"
                            animationDuration={1500}
                        />
                    ))}
                </ComposedChart>
            </ResponsiveContainer>
        </div>
    );
};

const CategoryTrendTable = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Extract all category names (all keys except 'month')
    const allCats = Array.from(new Set(
        data.flatMap(point => Object.keys(point).filter(k => k !== 'month'))
    )).sort();
    const months = data.map(p => p.month);
    const prevData = data[data.length - 2] || {};
    const currData = data[data.length - 1] || {};

    const rows = allCats.map((cat) => {
        const diff = (currData[cat] || 0) - (prevData[cat] || 0);
        const row = { category: cat, trend: diff > 0.05 ? 'Increasing' : diff < -0.05 ? 'Decreasing' : 'Stable' };
        months.forEach((m) => { row[m] = data.find(p => p.month === m)?.[cat] || 0; });
        return row;
    });

    const trendColors = {
        Increasing: 'border-rose-200 bg-rose-50 dark:bg-rose-950/20 text-rose-600',
        Decreasing: 'border-emerald-250 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400',
        Stable: 'border-amber-250 bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400',
    };

    const columns = [
        { key: 'category', label: 'Taxonomy Category', render: (val) => <span className="font-semibold text-slate-700 dark:text-slate-300">{val}</span> },
        ...months.map((m) => ({
            key: m,
            label: m,
            className: 'text-center',
            render: (val) => <span className="font-bold text-slate-500 dark:text-slate-400">{val > 0 ? val.toFixed(2) : '-'}</span>,
        })),
        {
            key: 'trend',
            label: 'Trend',
            filterType: 'select',
            filterOptions: ['Increasing', 'Decreasing', 'Stable'],
            className: 'text-center',
            render: (val) => (
                <span className={clsx("inline-flex items-center gap-1 px-3 py-1 rounded-lg border text-[11px] font-bold", trendColors[val])}>{val}</span>
            ),
        },
    ];

    return (
        <div className="w-full flex flex-col" style={{ height: '450px' }}>
            <DataTable
                paginated={false}
                columns={columns}
                rows={rows}
                rowKey="category"
                exportFileName="Category_Trend"
                emptyTitle="No category trend data"
                emptyDescription="Scores appear once monthly snapshots exist."
            />
        </div>
    );
};

const DeptHistoricalTable = ({ data, departmentStats, onDeptClick }) => {
    if (!data || data.length === 0) return null;

    // Extract all months
    const months = data.map(point => point.month);

    // Extract all departments (all keys except 'month')
    const allDepts = Array.from(new Set(
        data.flatMap(point => Object.keys(point).filter(k => k !== 'month'))
    )).sort();

    const rows = allDepts.map((dept) => {
        const row = {
            department: dept,
            exposed: departmentStats?.find(s => s.department === dept)?.exposed_projects || 0,
        };
        months.forEach((m) => { row[m] = data.find(p => p.month === m)?.[dept]; });
        return row;
    });

    const columns = [
        { key: 'department', label: 'Department', render: (val) => <span className="font-semibold text-slate-700 dark:text-slate-300">{val}</span> },
        {
            key: 'exposed',
            label: 'Exposed Projects',
            className: 'text-center',
            render: (val, row) => (
                <button
                    onClick={() => onDeptClick && onDeptClick(row.department)}
                    className="inline-flex items-center justify-center px-3 py-1 rounded-lg border border-indigo-250 bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors cursor-pointer"
                >
                    {val}
                </button>
            ),
        },
        ...months.map((m) => ({
            key: m,
            label: m,
            className: 'text-right',
            render: (val) => <span className="font-black text-slate-800 dark:text-slate-200">{val !== undefined ? val.toFixed(2) : '-'}</span>,
        })),
    ];

    return (
        <div className="w-full flex flex-col" style={{ height: '450px' }}>
            <DataTable
                paginated={false}
                columns={columns}
                rows={rows}
                rowKey="department"
                exportFileName="Department_History"
                emptyTitle="No department history"
                emptyDescription="Scores appear once monthly snapshots exist."
            />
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
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-light)',
                borderRadius: '12px',
                padding: '8px 14px',
                fontSize: '12px',
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(0,0,0,0.08)'
            }}>
                <span style={{ color: item.payload.color }}>■ </span>
                {item.name}: {item.value} <span style={{ color: 'var(--text-muted)' }}>({pct}%)</span>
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
                        label={renderCustomizedPieLabel}
                        labelLine={false}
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
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" vertical={false} />
                    <XAxis
                        dataKey="name"
                        tick={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 700 }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--border-light)' }}
                        interval={0}
                        angle={-45}
                        textAnchor="end"
                        height={60}
                    />
                    <YAxis
                        tick={{ fill: 'var(--graph-text)', fontSize: 11, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                    />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-light)',
                            borderRadius: '12px',
                            boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                            fontSize: '12px',
                            fontWeight: 700
                        }}
                        cursor={{ fill: 'var(--border-light)', opacity: 0.3 }}
                    />
                    <Bar dataKey="capacity" fill="#3b82f6" radius={[6, 6, 0, 0]} barSize={25}>
                        <LabelList dataKey="capacity" position="top" offset={6} formatter={(v) => v > 0 ? v : ''} style={{ fill: 'var(--graph-text)', fontSize: 9, fontWeight: 700 }} />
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

const LikelihoodImpactHeatmap = ({ heatmapData, onCellClick }) => {
    if (!heatmapData || heatmapData.length === 0) return null;

    const rows = [5, 4, 3, 2, 1];
    const cols = [1, 2, 3, 4, 5];

    const getCellColor = (avgScore, count) => {
        if (count === 0) return 'bg-[#fafafa]/80 dark:bg-slate-900/10 text-slate-300 dark:text-slate-700 border-slate-100 dark:border-slate-800/40';
        if (avgScore >= 3.5) return 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/20 shadow-sm';
        if (avgScore >= 2.8) return 'bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-500/20 shadow-sm';
        if (avgScore >= 2.0) return 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20 shadow-sm';
        return 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20 shadow-sm';
    };

    const getCellTextStyles = (count) => {
        if (count === 0) return 'text-slate-300 dark:text-slate-700';
        return 'opacity-80';
    };

    return (
        <div className="w-full max-w-4xl mx-auto py-4 overflow-x-auto">
            <div className="grid grid-cols-[28px_1fr] sm:grid-cols-[60px_1fr] gap-1.5 sm:gap-4 min-w-[300px]">
                <div className="flex items-center justify-center font-bold text-[10px] sm:text-xs text-slate-400">L \ I</div>

                <div className="grid grid-cols-5 gap-1 sm:gap-3 text-center font-bold text-[9px] sm:text-xs text-slate-500 dark:text-slate-400">
                    {cols.map(c => (
                        <div key={c}>I-{c}</div>
                    ))}
                </div>

                {rows.map(r => {
                    return (
                        <React.Fragment key={r}>
                            <div className="flex items-center justify-center font-bold text-[10px] sm:text-xs text-slate-500 dark:text-slate-400">
                                L-{r}
                            </div>

                            <div className="grid grid-cols-5 gap-1 sm:gap-3">
                                {cols.map(c => {
                                    const cell = heatmapData.find(d => d.likelihood === r && d.impact === c) || {
                                        likelihood: r,
                                        impact: c,
                                        count: 0,
                                        avg_score: (r * c * 1.0) / 5,
                                        avg_weight: 1.0
                                    };
                                    const colorClass = getCellColor(cell.avg_score, cell.count);
                                    const textOpacity = getCellTextStyles(cell.count);
                                    return (
                                        <div
                                            key={c}
                                            role={cell.count > 0 ? 'button' : undefined}
                                            tabIndex={cell.count > 0 ? 0 : undefined}
                                            onClick={cell.count > 0 && onCellClick ? () => onCellClick(cell) : undefined}
                                            onKeyDown={cell.count > 0 && onCellClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCellClick(cell); } } : undefined}
                                            className={`rounded-md sm:rounded-xl p-1 sm:p-3 border flex flex-col items-center justify-center min-h-[50px] sm:min-h-[90px] transition-all duration-350 hover:scale-[1.03] ${cell.count > 0 ? 'cursor-pointer' : ''} ${colorClass}`}
                                        >
                                            <span className="text-[11px] sm:text-lg font-black italic">
                                                {cell.count === 0 ? ((r * c * 1.0) / 5).toFixed(1) : cell.avg_score.toFixed(1)}
                                            </span>
                                            <span className={`text-[9px] sm:text-sm font-bold mt-0.5 sm:mt-1 whitespace-nowrap ${textOpacity}`}>
                                                {cell.count === 0 ? '0 risks' : `${cell.count} ${cell.count === 1 ? 'risk' : 'risks'}`}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </React.Fragment>
                    );
                })}
            </div>

            <div className="flex flex-wrap justify-center gap-6 mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-emerald-500" />
                    <span className="text-[12px] font-bold text-slate-500 dark:text-slate-400">Low (&lt; 2.0)</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-amber-500" />
                    <span className="text-[12px] font-bold text-slate-500 dark:text-slate-400">Medium (2.0 - 2.7)</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-orange-500" />
                    <span className="text-[12px] font-bold text-slate-500 dark:text-slate-400">High (2.8 - 3.4)</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-rose-600" />
                    <span className="text-[12px] font-bold text-slate-500 dark:text-slate-400">Critical (&gt;= 3.5)</span>
                </div>
            </div>
        </div>
    );
};

const KpiCard = ({ label, value, sub, icon: Icon, theme = 'rose', dataSource }) => {
    const [showTooltip, setShowTooltip] = useState(false);
    const themes = {
        rose: { bg: 'bg-[#fef2f2] dark:bg-rose-500/10', icon: 'text-[#ef4444] dark:text-rose-400', border: 'border-rose-100 dark:border-rose-950/30', hover: 'hover:border-rose-400' },
        emerald: { bg: 'bg-[#f0fdf4] dark:bg-emerald-500/10', icon: 'text-[#10b981] dark:text-emerald-400', border: 'border-emerald-100 dark:border-emerald-950/30', hover: 'hover:border-emerald-400' },
        blue: { bg: 'bg-[#eff6ff] dark:bg-blue-500/10', icon: 'text-[#3b82f6] dark:text-blue-400', border: 'border-blue-100 dark:border-blue-950/30', hover: 'hover:border-blue-400' },
        amber: { bg: 'bg-[#fffbeb] dark:bg-amber-500/10', icon: 'text-[#f59e0b] dark:text-amber-400', border: 'border-amber-100 dark:border-amber-950/30', hover: 'hover:border-amber-400' },
        indigo: { bg: 'bg-[#eef2ff] dark:bg-indigo-500/10', icon: 'text-[#6366f1] dark:text-indigo-400', border: 'border-indigo-100 dark:border-indigo-950/30', hover: 'hover:border-indigo-400' },
    };
    const style = themes[theme] || themes.rose;

    return (
        <div
            className={clsx(
                "bg-white dark:bg-slate-900 rounded-[20px] px-3 py-3 sm:px-5 sm:py-4 shadow-[0_1px_3px_rgba(0,0,0,0.1)] border border-enterprise-line flex flex-col min-h-[104px] sm:min-h-[120px] relative overflow-hidden",
                // Lifts and picks up its icon's colour on hover.
                "transition-all duration-300 hover:shadow-lg hover:scale-[1.02]",
                style.hover
            )}
        >
            <div className="flex justify-between items-start mb-1 gap-1.5">
                <div className="flex items-center gap-1 sm:gap-1.5 pt-1 min-w-0">
                    <h4 className="text-[11px] sm:text-[13px] font-bold text-enterprise-muted leading-tight">
                        {label}
                    </h4>
                    <span
                        onMouseEnter={() => setShowTooltip(true)}
                        onMouseLeave={() => setShowTooltip(false)}
                        className="shrink-0 text-[8px] sm:text-[9px] font-black px-1 sm:px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-help"
                        title="Hover for source provenance details"
                    >
                        i
                    </span>
                </div>
                {Icon && (
                    <div className={clsx("shrink-0 p-1.5 sm:p-2.5 rounded-[10px] sm:rounded-[12px]", style.bg, style.icon)}>
                        <Icon size={16} strokeWidth={2.5} />
                    </div>
                )}
            </div>

            <div className="mt-auto">
                <p className={clsx(
                    "font-bold text-enterprise-text leading-tight mb-1",
                    typeof value === 'string' && value.length > 8 ? "text-[15px] sm:text-[22px]" : "text-[24px] sm:text-[32px]"
                )}>
                    {value}
                </p>
                {sub && (
                    <p className="text-[10px] sm:text-[11px] font-bold text-slate-400">
                        {sub}
                    </p>
                )}
            </div>

            {/* Hover Provenance Overlay Tooltip */}
            {showTooltip && dataSource && (
                <div
                    className="absolute inset-0 rounded-[20px] p-4 z-20 flex flex-col justify-center animate-fade-in backdrop-blur-[1px] border shadow-xl pointer-events-none"
                    style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-light)'
                    }}
                >
                    <h5
                        className="text-[10px] font-extrabold tracking-wider uppercase mb-1 flex items-center gap-1"
                        style={{ color: 'var(--text-muted)' }}
                    >
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-ping" />
                        Source Details
                    </h5>
                    <p
                        className="text-[11px] font-bold leading-normal"
                        style={{ color: 'var(--text-main)' }}
                    >
                        {dataSource}
                    </p>
                </div>
            )}
        </div>
    );
};

const DeptTrendTable = ({ data }) => {
    if (!data || data.length === 0) return null;

    const allDepts = Array.from(new Set(
        data.flatMap(point => Object.keys(point).filter(k => k !== 'month'))
    )).sort();
    const months = data.map(p => p.month);
    const prevData = data[data.length - 2] || {};
    const currData = data[data.length - 1] || {};

    const rows = allDepts.map((dept) => {
        const diff = (currData[dept] || 0) - (prevData[dept] || 0);
        const row = { department: dept, trend: diff > 0.05 ? 'Increasing' : diff < -0.05 ? 'Decreasing' : 'Stable' };
        months.forEach((m) => { row[m] = data.find(p => p.month === m)?.[dept] || 0; });
        return row;
    });

    const trendColors = {
        Increasing: 'border-rose-200 bg-rose-50 dark:bg-rose-950/20 text-rose-600',
        Decreasing: 'border-emerald-250 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400',
        Stable: 'border-amber-250 bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400',
    };

    const columns = [
        { key: 'department', label: 'Department', render: (val) => <span className="font-semibold text-slate-700 dark:text-slate-300">{val}</span> },
        ...months.map((m) => ({
            key: m,
            label: m,
            className: 'text-center',
            render: (val) => <span className="font-bold text-slate-500 dark:text-slate-400">{val > 0 ? val.toFixed(2) : '-'}</span>,
        })),
        {
            key: 'trend',
            label: 'Trend',
            filterType: 'select',
            filterOptions: ['Increasing', 'Decreasing', 'Stable'],
            className: 'text-center',
            render: (val) => (
                <span className={clsx("inline-flex items-center gap-1 px-3 py-1 rounded-lg border text-[11px] font-bold", trendColors[val])}>{val}</span>
            ),
        },
    ];

    return (
        <div className="w-full flex flex-col" style={{ height: '450px' }}>
            <DataTable
                paginated={false}
                columns={columns}
                rows={rows}
                rowKey="department"
                exportFileName="Department_Trend"
                emptyTitle="No department trend data"
                emptyDescription="Scores appear once monthly snapshots exist."
            />
        </div>
    );
};

const RiskDashboard = () => {
    const [loading, setLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [error, setError] = useState(null);
    const [data, setData] = useState(null);
    // Read inside `load` to decide skeleton-vs-inline-spinner without making the
    // callback (and therefore the initial fetch effect) depend on `data`.
    const dataRef = useRef(null);
    const [minScore, setMinScore] = useState('');

    const [portfolioView, setPortfolioView] = useState('table');
    const [categoryView, setCategoryView] = useState('table');
    const [exposureStage, setExposureStage] = useState('Under Construction');
    const [deptView, setDeptView] = useState('table');
    const [agingView, setAgingView] = useState('table');
    const [deltaView, setDeltaView] = useState('table');
    const [highestEverView, setHighestEverView] = useState('table');
    const [activeHeatCell, setActiveHeatCell] = useState(null);
    const [activeModalRating, setActiveModalRating] = useState(null);
    const [activeModalDept, setActiveModalDept] = useState(null);
    const [activeModalCategory, setActiveModalCategory] = useState(null);
    const navigate = useNavigate();

    const handleRiskNavigate = (r) => {
        if (r?.project_id) {
            navigate(`/projects/${r.project_id}/risks${r.risk_id ? `?highlight=${r.risk_id}` : ''}`);
        }
    };

    const getStageCapacity = (stageName) => {
        if (!data || !data.portfolio_summary || !data.project_capacities) return 0;
        const stageProjects = data.portfolio_summary.filter(p => p.stage === stageName);
        const sum = stageProjects.reduce((acc, proj) => {
            const capItem = data.project_capacities.find(c => c.name === proj.code);
            return acc + (capItem ? capItem.capacity : 0);
        }, 0);
        return Math.round(sum);
    };

    const getWeightedAverageScore = (stageName) => {
        if (!data || !data.portfolio_summary || !data.project_capacities) return 0;
        let totalWeightedScore = 0;
        let totalCapacity = 0;
        const filteredSummary = stageName
            ? data.portfolio_summary.filter(p => p.stage === stageName)
            : data.portfolio_summary;
        filteredSummary.forEach(p => {
            const capItem = data.project_capacities.find(c => c.name === p.code);
            const capacity = capItem ? capItem.capacity : 0;
            totalWeightedScore += p.avg_score * capacity;
            totalCapacity += capacity;
        });
        return totalCapacity > 0 ? (totalWeightedScore / totalCapacity).toFixed(1) : '0.0';
    };

    const load = useCallback((silent) => {
        const url = minScore ? `/api/dashboard/?min_score=${minScore}` : '/api/dashboard/';
        if (!silent) {
            if (!dataRef.current) setLoading(true);
            else setIsFetching(true);
        }
        return axios.get(url)
            .then(res => {
                dataRef.current = res.data;
                setData(res.data);
                setLoading(false);
                setIsFetching(false);
            })
            .catch(err => {
                console.error("Failed to fetch dashboard data", err);
                setError(err.message || "Failed to connect to risk server");
                setLoading(false);
                setIsFetching(false);
            });
    }, [minScore]);

    useEffect(() => {
        load(false);
    }, [load]);

    // Any risk edit anywhere shifts these aggregates, so the dashboard follows
    // every risk/snapshot/project change instead of polling on a 30s timer.
    useLiveRefresh(['risks', 'snapshots', 'projects'], () => load(true));

    if (loading && !data) return (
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

    const numProjects = data.portfolio_summary.length;
    const totalRiskValue = data.total_risks_count || 0;

    return (
        <div className="flex flex-col h-full">
            <PageTitleBar
                title="Dashboard"
                sticky
                forceRow
                rightNode={
                    <div className={clsx(
                        "flex items-center gap-1.5 sm:gap-2 bg-white dark:bg-slate-900 px-2 py-1 sm:px-3 sm:py-1.5 rounded-xl border shadow-sm shrink-0 transition-all duration-300",
                        isFetching ? "border-emerald-500 ring-2 ring-emerald-500/25 scale-[1.02]" : "border-slate-200 dark:border-slate-850"
                    )}>
                        <span className="text-[10px] sm:text-[12px] font-black text-slate-500 dark:text-slate-400 whitespace-nowrap flex items-center gap-1 sm:gap-1.5">
                            {isFetching && <Loader2 size={12} className="animate-spin text-emerald-500" />}
                            <span className="sm:hidden">Score ≥</span>
                            <span className="hidden sm:inline">Filter Score ≥</span>
                        </span>
                        <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="5"
                            placeholder="0.0"
                            value={minScore}
                            onChange={(e) => setMinScore(e.target.value)}
                            className="w-12 sm:w-16 px-1.5 py-1 sm:px-2 bg-slate-50 dark:bg-slate-800 border border-slate-250 dark:border-slate-700 rounded-lg text-xs font-black text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                    </div>
                }
            />

            {/* isFetching dims/blurs this wrapper (not the sticky header above) -- a
                persistent transform/opacity<1 here would trap the header's z-index
                inside a new stacking context, letting the sidebar's hover overlay
                paint over it. */}
            <div className={clsx(
                "space-y-6 flex flex-col pb-8 transition-all duration-500 ease-in-out",
                isFetching ? "opacity-60 scale-[0.985] filter blur-[0.4px]" : "opacity-100"
            )}>

            {data.reporting_summary && (data.reporting_summary.highest_category || data.reporting_summary.highest_department || data.reporting_summary.total_financial_exposure_cr > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <KpiCard
                        label="Highest Risk Category"
                        value={data.reporting_summary.highest_category?.name || '-'}
                        sub={data.reporting_summary.highest_category ? `Avg score ${data.reporting_summary.highest_category.avg_score.toFixed(1)}` : 'No risks scored'}
                        icon={Award}
                        theme="rose"
                        dataSource="Risk category with the highest average risk score across all risks in the current dashboard filter."
                    />
                    <KpiCard
                        label="Highest Risk Department"
                        value={data.reporting_summary.highest_department?.name || '-'}
                        sub={data.reporting_summary.highest_department ? `Avg score ${data.reporting_summary.highest_department.avg_score.toFixed(1)}` : 'No risks scored'}
                        icon={Users}
                        theme="amber"
                        dataSource="Owning department with the highest average risk score across all risks in the current dashboard filter."
                    />
                    <KpiCard
                        label="Total Financial Exposure"
                        value={`₹${(data.reporting_summary.total_financial_exposure_cr || 0).toLocaleString()} Cr`}
                        sub="Across filtered projects"
                        icon={TrendingUp}
                        theme="indigo"
                        dataSource="Sum of financial exposure recorded on risks in the current dashboard filter, in crores."
                    />
                </div>
            )}

            {/* Compact KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard
                    label="Critical Assets"
                    value={data.portfolio_summary.filter(p => p.avg_score >= 3.5).length}
                    sub="Requires Mitigation"
                    icon={ShieldAlert}
                    theme="rose"
                    dataSource="Pulled from active RiskEntry models where project average score is >= 3.5. Calculated dynamically in-memory based on real-time parameters."
                />
                <KpiCard
                    label="Operational Risks"
                    value={data.portfolio_summary.reduce((acc, p) => acc + p.critical_count + p.high_count, 0)}
                    sub="Total High Impact"
                    icon={Zap}
                    theme="amber"
                    dataSource="Sum of critical (>= 3.5) and high (>= 2.8) priority RiskEntry counts aggregated across all assigned projects."
                />
                <KpiCard
                    label="Active Users"
                    value={data.active_users_count || 0}
                    sub="System Directory"
                    icon={Users}
                    theme="indigo"
                    dataSource="Total count of active user accounts registered in the database directory (excluding disabled profiles)."
                />
                <KpiCard
                    label="Total Risk"
                    value={totalRiskValue.toLocaleString()}
                    sub={`${numProjects} projects × 45 risks`}
                    icon={TrendingUp}
                    theme="emerald"
                    dataSource="Total Risk exposure factor calculated as the total number of projects multiplied by the total active risk entries."
                />
            </div>

            {/* Projects & Capacity KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard
                    label="Total Projects"
                    value={`${data.portfolio_summary.length} | ${Math.round(data.project_capacities.reduce((acc, p) => acc + p.capacity, 0)).toLocaleString()} MWp | ${getWeightedAverageScore()}`}
                    sub="Capacity total"
                    icon={Zap}
                    theme="emerald"
                    dataSource="Total registered projects along with cumulative registered capacity summed across all development stages."
                />
                <KpiCard
                    label="Pipeline Projects"
                    value={`${data.project_stages.find(s => s.name === 'Pipeline')?.value || 0} | ${getStageCapacity('Pipeline').toLocaleString()} MWp | ${getWeightedAverageScore('Pipeline')}`}
                    sub="In Development"
                    icon={Layers}
                    theme="blue"
                    dataSource="Aggregated count of active Project records whose current stage is set to 'Pipeline' inside the database."
                />
                <KpiCard
                    label="Under Construction"
                    value={`${data.project_stages.find(s => s.name === 'Under Construction')?.value || 0} | ${getStageCapacity('Under Construction').toLocaleString()} MWp | ${getWeightedAverageScore('Under Construction')}`}
                    sub="Actively being built"
                    icon={TrendingUp}
                    theme="amber"
                    dataSource="Aggregated count of active Project records whose current stage is set to 'Under Construction'."
                />
                <KpiCard
                    label="Operational Projects"
                    value={`${data.project_stages.find(s => s.name === 'Operational')?.value || 0} | ${getStageCapacity('Operational').toLocaleString()} MWp | ${getWeightedAverageScore('Operational')}`}
                    sub="Fully Commissioned"
                    icon={ShieldAlert}
                    theme="indigo"
                    dataSource="Aggregated count of active Project records whose current stage is set to 'Operational'."
                />
            </div>

            {/* Likelihood vs Impact Heatmap & System-Wide Risk Profile */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden min-h-[500px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Likelihood vs Impact Heatmap</h3>}
                    rightNode={
                        <span className="hidden lg:inline-flex">
                            <DownloadButton title="Download Likelihood vs Impact Heatmap (Excel)" onClick={() => downloadHeatmapExcel(data.heatmap_data)} />
                        </span>
                    }
                >
                    <LikelihoodImpactHeatmap heatmapData={data.heatmap_data} onCellClick={setActiveHeatCell} />
                </GraphCard>

                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-amber min-h-[500px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">System-Wide Risk Profile</h3>}
                    rightNode={
                        <span className="hidden lg:inline-flex">
                            <DownloadButton title="Download System-Wide Risk Profile (Excel)" onClick={() => downloadExcel(
                                data.all_risks.map(r => ({
                                    'Risk Name': r.risk_name,
                                    'Project Name': r.project_name,
                                    'Project Code': r.project_code,
                                    'Criticality': r.rating,
                                    'Score': r.score,
                                    'Department': r.department_name,
                                    'Justification': r.justification || '-',
                                    'Existing Controls': r.existing_control || '-',
                                    'Mitigation Action': r.mitigation_action || '-'
                                })),
                                'System_Wide_Risk_Profile',
                                { sheetName: 'Risk Profile', headerColor: 'f59e0b', wrapColumns: ['Justification', 'Existing Controls', 'Mitigation Action'] }
                            )} />
                        </span>
                    }
                >
                    <RiskCountHistogram data={data.risk_distribution} onSliceClick={setActiveModalRating} />
                </GraphCard>
            </div>

            {/* Portfolio Health & Distribution */}
            <div className="grid grid-cols-1 gap-8">
                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-emerald min-h-[500px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Portfolio Risk Concentration</h3>}
                    rightNode={
                        <div className="flex items-center gap-3">
                            <Link to="/projects" className="text-blue-600 text-xs font-bold flex items-center gap-1 hover:gap-2 transition-all mr-1 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-full shadow-sm border border-slate-200/40 dark:border-slate-700/50">
                                View all <ArrowRight size={14} />
                            </Link>
                            <div className="hidden lg:flex items-center gap-3">
                                <ViewToggle view={portfolioView} onChange={setPortfolioView} showTrend={true} />
                                <DownloadButton title="Download Portfolio Risk Concentration (Excel)" onClick={() => downloadExcel(
                                    data.portfolio_summary.map(p => ({
                                        'Project Name': p.name,
                                        'Code': p.code,
                                        'Stage': p.stage,
                                        'Technology': p.technology,
                                        'Critical': p.critical_count,
                                        'High': p.high_count,
                                        'Medium': p.med_count,
                                        'Avg Score': p.avg_score,
                                        'Trend': p.trend
                                    })),
                                    'Portfolio_Risk_Concentration',
                                    { sheetName: 'Portfolio', headerColor: '10b981' }
                                )} />
                            </div>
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
                    <div className="flex lg:hidden justify-center pt-4">
                        <ViewToggle view={portfolioView} onChange={setPortfolioView} showTrend={true} mobile />
                    </div>
                </GraphCard>
            </div>

            {/* Category Intensity & Department Historical — stacked vertically */}
            <div className="grid grid-cols-1 gap-8">
                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-blue min-h-[550px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Category Intensity Map</h3>}
                    rightNode={
                        <div className="hidden lg:flex items-center gap-3">
                            <ViewToggle view={categoryView} onChange={setCategoryView} showTrend={true} />
                            <DownloadButton title="Download Category Intensity Map (Excel)" onClick={() => downloadExcel(
                                data.category_intensity.map(c => ({
                                    'Taxonomy Category': c.name,
                                    'Exposed Projects': c.exposed_projects,
                                    'Intensity Level': c.intensity,
                                    'Avg Score': c.avg_score
                                })),
                                'Category_Intensity_Map',
                                { sheetName: 'Category Intensity', headerColor: '3b82f6' }
                            )} />
                        </div>
                    }
                >
                    {categoryView === 'graph' ? (
                        <CategoryIntensityChart data={data.category_intensity} onCategoryClick={setActiveModalCategory} />
                    ) : categoryView === 'trend' ? (
                        <div className="flex flex-col gap-6 w-full">
                            <CategoryHistoricalChart data={data.category_historical} />
                            <CategoryTrendTable data={data.category_historical} />
                        </div>
                    ) : (
                        <CategoryIntensityTable data={data.category_intensity} onCategoryClick={setActiveModalCategory} />
                    )}
                    <div className="flex lg:hidden justify-center pt-4">
                        <ViewToggle view={categoryView} onChange={setCategoryView} showTrend={true} mobile />
                    </div>
                </GraphCard>

                {/* Category exposure by project stage, e.g. "3 of 10 Under Construction
                    projects have a High+ risk in this category" */}
                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-blue min-h-[500px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Category Exposure by Stage</h3>}
                    rightNode={
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md">
                                {['Pipeline', 'Under Construction', 'Operational'].map((stage) => (
                                    <button
                                        key={stage}
                                        onClick={() => setExposureStage(stage)}
                                        className={clsx(
                                            "px-2.5 py-1 rounded-sm text-[11px] font-bold transition-all",
                                            exposureStage === stage ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400'
                                        )}
                                    >
                                        {stage}
                                    </button>
                                ))}
                            </div>
                            <DownloadButton title="Download Category Exposure (Excel)" onClick={() => downloadExcel(
                                (data.category_stage_exposure || []).filter((r) => r.stage === exposureStage).map(c => ({
                                    'Taxonomy Category': c.category,
                                    'Stage': c.stage,
                                    'High+ Risk Projects': c.high_risk_projects,
                                    'Total Projects': c.total_projects,
                                    'Exposure %': c.pct
                                })),
                                `Category_Exposure_${exposureStage.replace(' ', '_')}`,
                                { sheetName: 'Category Exposure', headerColor: '3b82f6' }
                            )} />
                        </div>
                    }
                >
                    <CategoryStageExposureTable data={data.category_stage_exposure} stage={exposureStage} onCategoryClick={setActiveModalCategory} />
                </GraphCard>

                {/* Department Level Risks Curve */}
                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-indigo min-h-[550px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Department Historical Performance</h3>}
                    rightNode={
                        <div className="hidden lg:flex items-center gap-3">
                            <ViewToggle view={deptView} onChange={setDeptView} showTrend={true} />
                            <DownloadButton title="Download Department Historical Performance (Excel)" onClick={() => {
                                const months = data.department_historical.map(p => p.month);
                                const depts = Array.from(new Set(
                                    data.department_historical.flatMap(p => Object.keys(p).filter(k => k !== 'month'))
                                )).sort();
                                const rows = depts.map(dept => {
                                    const stat = data.department_stats?.find(s => s.department === dept);
                                    const row = {
                                        'Department': dept,
                                        'Exposed Projects': stat ? stat.exposed_projects : 0
                                    };
                                    months.forEach(m => {
                                        const point = data.department_historical.find(p => p.month === m);
                                        row[m] = point ? point[dept] : 0;
                                    });
                                    return row;
                                });
                                downloadExcel(rows, 'Department_Historical_Performance', { sheetName: 'Department Historical', headerColor: '6366f1' });
                            }} />
                        </div>
                    }
                >
                    {deptView === 'graph' ? (
                        <DeptHistoricalChart data={data.department_historical} />
                    ) : deptView === 'trend' ? (
                        <div className="flex flex-col gap-6 w-full">
                            <DeptTrendTable data={data.department_historical} />
                        </div>
                    ) : (
                        <DeptHistoricalTable
                            data={data.department_historical}
                            departmentStats={data.department_stats}
                            onDeptClick={setActiveModalDept}
                        />
                    )}
                    <div className="flex lg:hidden justify-center pt-4">
                        <ViewToggle view={deptView} onChange={setDeptView} showTrend={true} mobile />
                    </div>
                </GraphCard>
            </div>

            {/* Risk Watchlist Section Header & Row */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pt-6 pb-2 border-b border-slate-200/60 dark:border-slate-800/80">
                <div>
                    <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                        <ShieldAlert size={20} className="text-rose-500" />
                        Highest Priority & Key Risk Movers
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        Critical watchlist: highest aging ownership reviews, largest score movements, and highest risk scores to date vs last snapshot
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-amber min-h-[500px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Highest Aging Risks</h3>}
                    rightNode={
                        <div className="hidden lg:flex items-center gap-3">
                            <ViewToggle view={agingView} onChange={setAgingView} />
                            <DownloadButton title="Download Highest Aging Risks (Excel)" onClick={() => downloadExcel(
                                (data.top_aging_risks || []).map(r => ({
                                    'Project': r.project_code,
                                    'Risk': r.risk_name,
                                    'Score': r.score,
                                    'Aging (days)': r.aging_days
                                })),
                                'Highest_Aging_Risks',
                                { sheetName: 'Aging Risks', headerColor: 'f59e0b' }
                            )} />
                        </div>
                    }
                >
                    {agingView === 'graph' ? (
                        <AgingRisksChart data={data.top_aging_risks} onRiskClick={handleRiskNavigate} />
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/50 text-[12px] max-h-[400px] overflow-y-auto">
                            {(!data.top_aging_risks || data.top_aging_risks.length === 0) ? (
                                <p className="p-4 text-slate-400 text-sm">No risks are overdue for owner review.</p>
                            ) : data.top_aging_risks.map((r, i) => (
                                <Link key={i} to={`/projects/${r.project_id}/risks${r.risk_id ? `?highlight=${r.risk_id}` : ''}`} className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-slate-700 dark:text-slate-300 truncate">{r.risk_name}</p>
                                        <p className="text-[11px] text-slate-400">{r.project_code}</p>
                                    </div>
                                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold px-2.5 py-1">
                                        <Clock size={11} /> {r.aging_days}d
                                    </span>
                                </Link>
                            ))}
                        </div>
                    )}
                    <div className="flex lg:hidden justify-center pt-4">
                        <ViewToggle view={agingView} onChange={setAgingView} mobile />
                    </div>
                </GraphCard>

                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-rose min-h-[500px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Highest Score Delta</h3>}
                    rightNode={
                        <div className="hidden lg:flex items-center gap-3">
                            <ViewToggle view={deltaView} onChange={setDeltaView} />
                            <DownloadButton title="Download Highest Score Delta (Excel)" onClick={() => downloadExcel(
                                (data.top_score_deltas || []).map(r => ({
                                    'Project': r.project_code,
                                    'Risk': r.risk_name,
                                    'Previous Score': r.previous_score,
                                    'Current Score': r.score,
                                    'Delta': r.delta
                                })),
                                'Highest_Score_Delta',
                                { sheetName: 'Score Delta', headerColor: 'ef4444' }
                            )} />
                        </div>
                    }
                >
                    {deltaView === 'graph' ? (
                        <ScoreDeltaChart data={data.top_score_deltas} onRiskClick={handleRiskNavigate} />
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/50 text-[12px] max-h-[400px] overflow-y-auto">
                            {(!data.top_score_deltas || data.top_score_deltas.length === 0) ? (
                                <p className="p-4 text-slate-400 text-sm">No risk score changes since the last snapshot.</p>
                            ) : data.top_score_deltas.map((r, i) => (
                                <Link key={i} to={`/projects/${r.project_id}/risks${r.risk_id ? `?highlight=${r.risk_id}` : ''}`} className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-slate-700 dark:text-slate-300 truncate">{r.risk_name}</p>
                                        <p className="text-[11px] text-slate-400">{r.project_code} &middot; {r.previous_score != null ? r.previous_score.toFixed(1) : '-'} &rarr; {r.score.toFixed(1)}</p>
                                    </div>
                                    <span className={clsx(
                                        "shrink-0 inline-flex items-center gap-1 rounded-full text-[11px] font-bold px-2.5 py-1",
                                        r.delta > 0 ? "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400" : "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400"
                                    )}>
                                        {r.delta > 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                        {r.delta > 0 ? '+' : ''}{r.delta.toFixed(1)}
                                    </span>
                                </Link>
                            ))}
                        </div>
                    )}
                    <div className="flex lg:hidden justify-center pt-4">
                        <ViewToggle view={deltaView} onChange={setDeltaView} mobile />
                    </div>
                </GraphCard>

                <GraphCard
                    className="border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden bg-tint-emerald min-h-[500px]"
                    title={<h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Highest Scores To Date</h3>}
                    rightNode={
                        <div className="hidden lg:flex items-center gap-3">
                            <ViewToggle view={highestEverView} onChange={setHighestEverView} />
                            <DownloadButton title="Download Highest Scores To Date (Excel)" onClick={() => downloadExcel(
                                (data.top_highest_ever_risks || []).map(r => ({
                                    'Project': r.project_code,
                                    'Risk': r.risk_name,
                                    'Score': r.score,
                                    'Last Snapshot Score': r.last_snapshot_score,
                                    'Last Snapshot Date': r.last_snapshot_date,
                                    'Delta vs Last Snapshot': r.delta_vs_last_snapshot,
                                    'Previous High': r.previous_high
                                })),
                                'Highest_Scores_To_Date',
                                { sheetName: 'Highest Scores', headerColor: '10b981' }
                            )} />
                        </div>
                    }
                >
                    {highestEverView === 'graph' ? (
                        <HighestEverChart data={data.top_highest_ever_risks} onRiskClick={handleRiskNavigate} />
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/50 text-[12px] max-h-[400px] overflow-y-auto">
                            {(!data.top_highest_ever_risks || data.top_highest_ever_risks.length === 0) ? (
                                <p className="p-4 text-slate-400 text-sm">No risks recorded yet.</p>
                            ) : data.top_highest_ever_risks.map((r, i) => (
                                <Link key={i} to={`/projects/${r.project_id}/risks${r.risk_id ? `?highlight=${r.risk_id}` : ''}`} className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-slate-700 dark:text-slate-300 truncate">{r.risk_name}</p>
                                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                                            <span className="font-bold text-slate-500 dark:text-slate-400">{r.project_code}</span>
                                            <span>&middot;</span>
                                            <span>Last snapshot: <strong className="text-slate-600 dark:text-slate-300 font-medium">{r.last_snapshot_score != null ? Number(r.last_snapshot_score).toFixed(1) : '-'}</strong>{r.last_snapshot_date ? ` (${r.last_snapshot_date})` : ''}</span>
                                        </div>
                                    </div>
                                    <div className="shrink-0 flex items-center gap-2">
                                        {r.delta_vs_last_snapshot != null && r.delta_vs_last_snapshot !== 0 && (
                                            <span className={clsx(
                                                "text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5",
                                                r.delta_vs_last_snapshot > 0 
                                                    ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400" 
                                                    : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                                            )}>
                                                {r.delta_vs_last_snapshot > 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                                                {r.delta_vs_last_snapshot > 0 ? `+${Number(r.delta_vs_last_snapshot).toFixed(1)}` : Number(r.delta_vs_last_snapshot).toFixed(1)}
                                            </span>
                                        )}
                                        <span className={scoreBadgeClass(r.score)}>
                                            <Award size={11} className="inline mr-1 -mt-0.5" />{r.score.toFixed(1)}
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}
                    <div className="flex lg:hidden justify-center pt-4">
                        <ViewToggle view={highestEverView} onChange={setHighestEverView} mobile />
                    </div>
                </GraphCard>
            </div>

            {/* Likelihood x Impact cell popup */}
            {activeHeatCell && createPortal(
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4" onClick={() => setActiveHeatCell(null)}>
                    <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-6xl w-[90vw] p-6 shadow-2xl border border-slate-200/50 dark:border-slate-800 animate-scale-in" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                                Likelihood {activeHeatCell.likelihood} × Impact {activeHeatCell.impact} Risks ({activeHeatCell.count})
                            </h3>
                            <button
                                onClick={() => setActiveHeatCell(null)}
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        <div className="my-4 overflow-y-auto max-h-[60vh] pr-2 space-y-3">
                            {(activeHeatCell.risks || []).length > 0 ? (
                                activeHeatCell.risks.map((risk) => (
                                    <Link
                                        key={risk.id}
                                        to={`/projects/${risk.project_id}/risks?highlight=${risk.id}`}
                                        onClick={() => setActiveHeatCell(null)}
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
                                <p className="text-center text-sm font-bold text-slate-400 py-8">No risks in this cell.</p>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Rating Category Popup Modal */}
            {activeModalRating && createPortal(
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-6xl w-[90vw] p-6 shadow-2xl border border-slate-200/50 dark:border-slate-800 animate-scale-in">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div>
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <span className="h-3.5 w-3.5 rounded-full animate-pulse" style={{ backgroundColor: activeModalRating === 'Critical' ? '#ef4444' : activeModalRating === 'High' ? '#f97316' : '#eab308' }} />
                                    {activeModalRating} Priority Risks
                                </h3>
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
                                            to={`/projects/${risk.project_id}/risks${risk.id ? `?highlight=${risk.id}` : ''}`}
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
            {activeModalDept && createPortal(
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-6xl w-[90vw] p-6 shadow-2xl border border-slate-200/50 dark:border-slate-800 animate-scale-in">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div>
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <span className="h-3.5 w-3.5 rounded-full bg-indigo-500 animate-pulse" />
                                    {activeModalDept} Department Risks
                                </h3>
                            </div>
                            <button
                                onClick={() => setActiveModalDept(null)}
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <div className="my-4 overflow-y-auto max-h-[60vh] pr-2 space-y-3">
                            {data.all_risks && data.all_risks.filter(r => r.department_name === activeModalDept).length > 0 ? (
                                [...data.all_risks]
                                    .filter(r => r.department_name === activeModalDept)
                                    .sort((a, b) => (b.score || 0) - (a.score || 0))
                                    .map((risk, idx) => (
                                        <Link
                                            key={idx}
                                            to={`/projects/${risk.project_id}/risks${risk.id ? `?highlight=${risk.id}` : ''}`}
                                            onClick={() => setActiveModalDept(null)}
                                            className="flex justify-between items-center p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/50 hover:bg-slate-100/50 dark:hover:bg-slate-800/80 transition-colors duration-200 group/risk"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate group-hover/risk:text-blue-600 dark:group-hover/risk:text-blue-400 transition-colors">{risk.risk_name}</h4>
                                                <p className="text-xs text-slate-400 font-bold mt-1 truncate">{risk.project_name} ({risk.project_code})</p>
                                            </div>
                                            <span className="text-sm font-black text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-850 px-3.5 py-1.5 rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-sm min-w-[58px] text-center ml-4 shrink-0">
                                                {risk.score}
                                            </span>
                                        </Link>
                                    ))
                            ) : (
                                <p className="text-center text-sm font-bold text-slate-400 py-8">No risks found for this department.</p>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
            {/* Category Risks Popup Modal */}
            {activeModalCategory && createPortal(
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-6xl w-[90vw] p-6 shadow-2xl border border-slate-200/50 dark:border-slate-800 animate-scale-in">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div>
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <span className="h-3.5 w-3.5 rounded-full bg-blue-500 animate-pulse" />
                                    {activeModalCategory} Category Risks
                                </h3>
                            </div>
                            <button
                                onClick={() => setActiveModalCategory(null)}
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <div className="my-4 overflow-y-auto max-h-[60vh] pr-2 space-y-3">
                            {data.all_risks && data.all_risks.filter(r => 
                                (r.category_name && r.category_name.toLowerCase().trim() === activeModalCategory.toLowerCase().trim()) ||
                                (r.category_name && r.category_name.replace(/ Risk$/i, '').trim().toLowerCase() === activeModalCategory.replace(/ Risk$/i, '').trim().toLowerCase())
                            ).length > 0 ? (
                                [...data.all_risks]
                                    .filter(r => 
                                        (r.category_name && r.category_name.toLowerCase().trim() === activeModalCategory.toLowerCase().trim()) ||
                                        (r.category_name && r.category_name.replace(/ Risk$/i, '').trim().toLowerCase() === activeModalCategory.replace(/ Risk$/i, '').trim().toLowerCase())
                                    )
                                    .sort((a, b) => (b.score || 0) - (a.score || 0))
                                    .map((risk, idx) => (
                                        <Link
                                            key={idx}
                                            to={`/projects/${risk.project_id}/risks${risk.id ? `?highlight=${risk.id}` : ''}`}
                                            onClick={() => setActiveModalCategory(null)}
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
                                <p className="text-center text-sm font-bold text-slate-400 py-8">No risks found for this category.</p>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
            </div>
        </div>
    );
};

export default RiskDashboard;
