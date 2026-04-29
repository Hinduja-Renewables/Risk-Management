import React, { useEffect, useState } from 'react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { History, User, Info, Clock, Shield } from 'lucide-react';
// Remove missing dependency import
// import { format } from 'date-fns';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const ActionChart = ({ logs }) => {
    const counts = { CREATE: 0, UPDATE: 0, DELETE: 0, OTHER: 0 };
    logs.forEach(l => {
        if (counts[l.action] !== undefined) counts[l.action]++;
        else counts.OTHER++;
    });
    const chartData = Object.entries(counts).map(([name, count]) => ({ name, count }));

    if (chartData.length === 0) return null;

    const colors = {
        CREATE: '#10b981',
        UPDATE: '#f59e0b',
        DELETE: '#ef4444',
        OTHER: '#64748b'
    };

    return (
        <div className="h-[280px] w-full px-4 py-2">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 20, left: -20, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis 
                        dataKey="name" 
                        tick={{ fill: '#64748b', fontSize: 10, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={{ stroke: '#e2e8f0' }}
                    />
                    <YAxis 
                        tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 600 }}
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
                            fontWeight: 700
                        }}
                    />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={36}>
                        {chartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={colors[entry.name] || '#64748b'} />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const AuditLogsPage = () => {
    const [loading, setLoading] = useState(true);
    const [logs, setLogs] = useState([]);
    const [logsView, setLogsView] = useState('table');

    useEffect(() => {
        axios.get('/api/audit-logs/')
            .then(res => {
                setLogs(res.data);
                setLoading(false);
            })
            .catch(err => {
                console.error("Failed to fetch logs", err);
                setLoading(false);
            });
    }, []);

    const getActionColor = (action) => {
        switch (action) {
            case 'CREATE': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
            case 'UPDATE': return 'bg-amber-100 text-amber-700 border-amber-200';
            case 'DELETE': return 'bg-red-100 text-red-700 border-red-200';
            default: return 'bg-slate-100 text-slate-700 border-slate-200';
        }
    };

    if (loading) return <div className="p-8"><Skeleton className="h-64" /></div>;

    return (
        <div className="space-y-6 animate-slide-in">
            <PageTitleBar title="Audit Logs" subtitle="Track all critical system operations and changes" />

            <SectionCard className="border border-slate-200 shadow-sm rounded-md overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Operational Audit Trail</h3>
                        <p className="text-[10px] text-slate-500 mt-0.5">System-wide event monitoring</p>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                        <button 
                            onClick={() => setLogsView('table')}
                            className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", logsView === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                        >
                            Table
                        </button>
                        <button 
                            onClick={() => setLogsView('viz')}
                            className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", logsView === 'viz' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                        >
                            Chart
                        </button>
                    </div>
                </div>

                {logsView === 'viz' ? (
                    <ActionChart logs={logs} />
                ) : (
                    <div className="max-h-[400px] overflow-y-auto overflow-x-auto">
                        <table className="w-full text-left text-xs border-separate border-spacing-0">
                            <thead>
                                <tr className="bg-slate-50/50 text-[10px]">
                                    <th className="p-2 py-1.5 border-b border-slate-100 font-bold text-slate-500 uppercase tracking-wider pl-5">Timestamp</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100 font-bold text-slate-500 uppercase tracking-wider">User</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100 font-bold text-slate-500 uppercase tracking-wider">Action</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100 font-bold text-slate-500 uppercase tracking-wider">Module</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100 font-bold text-slate-500 uppercase tracking-wider">Details</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100 font-bold text-slate-500 uppercase tracking-wider pr-5">IP Address</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {logs.map(log => (
                                    <tr key={log.id} className="hover:bg-slate-50/80 even:bg-slate-50/30 transition-colors group">
                                        <td className="p-3 pl-5">
                                            <div className="flex items-center gap-2 text-slate-500 font-medium">
                                                <Clock size={12} />
                                                {new Date(log.timestamp).toLocaleString('en-IN', { 
                                                    day: '2-digit', 
                                                    month: 'short', 
                                                    year: 'numeric',
                                                    hour: '2-digit',
                                                    minute: '2-digit',
                                                    second: '2-digit'
                                                })}
                                            </div>
                                        </td>
                                        <td className="p-3">
                                            <div className="flex items-center gap-2">
                                                <div className="h-7 w-7 rounded-md bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-[10px]">
                                                    {log.user_name?.[0]?.toUpperCase()}
                                                </div>
                                                <span className="font-bold text-slate-900">{log.user_name}</span>
                                            </div>
                                        </td>
                                        <td className="p-3">
                                            <span className={`px-2 py-0.5 rounded-sm text-[9px] font-black tracking-widest border ${getActionColor(log.action)}`}>
                                                {log.action}
                                            </span>
                                        </td>
                                        <td className="p-3">
                                            <div className="flex items-center gap-2 text-slate-600 font-bold uppercase tracking-tight text-[10px]">
                                                <Shield size={12} className="text-slate-400" />
                                                {log.module}
                                            </div>
                                        </td>
                                        <td className="p-3 text-slate-600 font-medium max-w-md truncate group-hover:whitespace-normal transition-all">
                                            {log.details}
                                        </td>
                                        <td className="p-3 text-slate-400 font-mono text-[10px] pr-5">
                                            {log.ip_address || 'Internal'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </SectionCard>
        </div>
    );
};

export default AuditLogsPage;
