import React, { useEffect, useState } from 'react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { History, User, Info, Clock, Shield, Download } from 'lucide-react';
import clsx from 'clsx';
// Remove missing dependency import
// import { format } from 'date-fns';



const AuditLogsPage = () => {
    const [loading, setLoading] = useState(true);
    const [logs, setLogs] = useState([]);
    const [exporting, setExporting] = useState(false);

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

    const handleExport = async () => {
        setExporting(true);
        try {
            const response = await axios.get('/api/audit-logs/export/', {
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'Audit_Logs.xlsx');
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (err) {
            console.error("Failed to export audit logs", err);
            alert("Failed to export audit logs");
        } finally {
            setExporting(false);
        }
    };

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
        <div className="space-y-6 animate-slide-in h-full flex flex-col">
            <PageTitleBar 
                title="Audit Logs" 
                rightNode={
                    <button 
                        onClick={handleExport}
                        disabled={exporting || logs.length === 0}
                        className="btn-primary flex items-center gap-2"
                    >
                        <Download size={18} /> 
                        {exporting ? 'Exporting...' : 'Export Logs'}
                    </button>
                }
            />

            <SectionCard className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md overflow-hidden flex-1 flex flex-col">


                <div className="flex-1 overflow-y-auto overflow-x-auto min-h-[400px] h-[calc(100vh-280px)]">
                    <table className="w-full min-w-[1000px] text-left border-separate border-spacing-0">
                        <thead>
                            <tr className="text-xs font-bold tracking-tight text-slate-500">
                                <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800 pl-5">Timestamp</th>
                                <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800">User</th>
                                <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800">Action</th>
                                <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800">Module</th>
                                <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800">Details</th>
                                <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800 pr-5">IP Address</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                            {logs.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center">
                                        <div className="flex flex-col items-center justify-center text-slate-400">
                                            <History size={32} className="mb-2 opacity-20" />
                                            <p className="text-xs font-bold">No audit records found</p>
                                            <p className="text-xs mt-1">Logs will appear here as system actions are performed.</p>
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
                                                <div className="h-7 w-7 rounded bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold badge">
                                                    {log.user_name?.[0]?.toUpperCase() || 'S'}
                                                </div>
                                                <span className="font-bold text-slate-900 dark:text-slate-100">{log.user_name}</span>
                                            </div>
                                        </td>
                                        <td className="p-3">
                                            <span className={clsx("badge border", getActionColor(log.action))}>
                                                {log.action}
                                            </span>
                                        </td>
                                        <td className="p-3">
                                            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-bold text-xs">
                                                <Shield size={12} className="text-slate-400" />
                                                {log.module}
                                            </div>
                                        </td>
                                        <td className="p-3 text-slate-600 dark:text-slate-400 font-medium max-w-md truncate group-hover:whitespace-normal transition-all">
                                            {log.details}
                                        </td>
                                        <td className="p-3 text-slate-400 font-mono text-xs pr-5">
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
