import React, { useEffect, useState } from 'react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { History, User, Info, Clock, Shield } from 'lucide-react';
// Remove missing dependency import
// import { format } from 'date-fns';



const AuditLogsPage = () => {
    const [loading, setLoading] = useState(true);
    const [logs, setLogs] = useState([]);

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
            case 'CREATE': return 'bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20';
            case 'UPDATE': return 'bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20';
            case 'DELETE': return 'bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20';
            default: return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
        }
    };

    if (loading) return <div className="p-8"><Skeleton className="h-64" /></div>;

    return (
        <div className="space-y-6 animate-slide-in">
            <PageTitleBar title="Audit Logs" subtitle="Track all critical system operations and changes" />

            <SectionCard className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md overflow-hidden">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                    <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">Operational Audit Trail</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">System-wide event monitoring</p>
                    </div>
                </div>

                <div className="max-h-[400px] overflow-y-auto overflow-x-auto">
                    <table className="w-full text-left text-sm border-separate border-spacing-0">
                        <thead>
                            <tr className="bg-slate-50/50 dark:bg-slate-900/50 text-[11px]">
                                <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 font-bold text-slate-500 uppercase tracking-wider pl-5">Timestamp</th>
                                <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 font-bold text-slate-500 uppercase tracking-wider">User</th>
                                <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 font-bold text-slate-500 uppercase tracking-wider">Action</th>
                                <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 font-bold text-slate-500 uppercase tracking-wider">Module</th>
                                <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 font-bold text-slate-500 uppercase tracking-wider">Details</th>
                                <th className="p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 font-bold text-slate-500 uppercase tracking-wider pr-5">IP Address</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                            {logs.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center">
                                        <div className="flex flex-col items-center justify-center text-slate-400">
                                            <History size={32} className="mb-2 opacity-20" />
                                            <p className="text-[11px] font-black uppercase tracking-[0.2em]">No audit records found</p>
                                            <p className="text-[10px] mt-1">Logs will appear here as system actions are performed.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                logs.map(log => (
                                    <tr key={log.id} className="hover:bg-slate-100/80 dark:hover:bg-slate-800/80 odd:bg-white dark:odd:bg-slate-900 even:bg-slate-50/80 dark:even:bg-slate-800/20 transition-colors group">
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
                                                <div className="h-7 w-7 rounded-md bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-[11px]">
                                                    {log.user_name?.[0]?.toUpperCase() || 'S'}
                                                </div>
                                                <span className="font-bold text-slate-900 dark:text-slate-100">{log.user_name}</span>
                                            </div>
                                        </td>
                                        <td className="p-3">
                                            <span className={`px-2 py-0.5 rounded-sm text-[10px] font-black tracking-widest border ${getActionColor(log.action)}`}>
                                                {log.action}
                                            </span>
                                        </td>
                                        <td className="p-3">
                                            <div className="flex items-center gap-2 text-slate-600 font-bold uppercase tracking-tight text-[11px]">
                                                <Shield size={12} className="text-slate-400" />
                                                {log.module}
                                            </div>
                                        </td>
                                        <td className="p-3 text-slate-600 dark:text-slate-400 font-medium max-w-md truncate group-hover:whitespace-normal transition-all">
                                            {log.details}
                                        </td>
                                        <td className="p-3 text-slate-400 font-mono text-[11px] pr-5">
                                            {log.ip_address || 'Internal'}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </SectionCard>
        </div>
    );
};

export default AuditLogsPage;
