import React, { useEffect, useState } from 'react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import DataTable from '../components/common/DataTable';
import { Clock, Shield, Download } from 'lucide-react';
import clsx from 'clsx';

const ACTION_OPTIONS = ['CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'REQUEST_UPDATE', 'SNAPSHOT', 'SEED', 'SEED_COMPLETE'];
const MODULE_OPTIONS = ['Project', 'Risk', 'Department', 'System'];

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

    const columns = [
        {
            key: 'timestamp',
            label: 'Timestamp',
            filterType: 'date-range',
            render: (val) => (
                <div className="flex items-center gap-2 text-slate-500 font-medium whitespace-nowrap">
                    <Clock size={12} />
                    {new Date(val).toLocaleString('en-IN', {
                        day: '2-digit', month: 'short', year: 'numeric',
                        hour: '2-digit', minute: '2-digit', second: '2-digit'
                    })}
                </div>
            ),
        },
        {
            key: 'user_name',
            label: 'User',
            render: (val) => (
                <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold badge shrink-0">
                        {val?.[0]?.toUpperCase() || 'S'}
                    </div>
                    <span className="font-bold text-slate-900 dark:text-slate-100">{val}</span>
                </div>
            ),
        },
        {
            key: 'action',
            label: 'Action',
            filterType: 'select',
            filterOptions: ACTION_OPTIONS,
            render: (val) => <span className={clsx("badge border", getActionColor(val))}>{val}</span>,
        },
        {
            key: 'module',
            label: 'Module',
            filterType: 'select',
            filterOptions: MODULE_OPTIONS,
            render: (val) => (
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-bold text-xs">
                    <Shield size={12} className="text-slate-400" />
                    {val}
                </div>
            ),
        },
        {
            key: 'details',
            label: 'Details',
            render: (val) => (
                <div className="text-slate-600 dark:text-slate-400 font-medium max-w-md truncate hover:whitespace-normal transition-all">
                    {val}
                </div>
            ),
        },
        {
            key: 'comment',
            label: 'Comment',
            render: (val) => (
                <div className="text-slate-600 dark:text-slate-400 max-w-xs truncate hover:whitespace-normal transition-all">
                    {val || '-'}
                </div>
            ),
        },
        {
            key: 'ip_address',
            label: 'IP Address',
            render: (val) => <span className="text-slate-400 font-mono text-xs">{val || 'Internal'}</span>,
        },
    ];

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

            <SectionCard className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md flex-1 flex flex-col" noPadding>
                <div className="flex-1 flex flex-col min-h-[400px] h-[calc(100vh-280px)] p-3">
                    <DataTable
                        columns={columns}
                        rows={logs}
                        rowKey="id"
                        emptyTitle="No audit records found"
                        emptyDescription="Logs will appear here as system actions are performed."
                    />
                </div>
            </SectionCard>
        </div>
    );
};

export default AuditLogsPage;
