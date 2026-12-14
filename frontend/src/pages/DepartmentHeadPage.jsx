import { useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import DataTable from '../components/common/DataTable';

const scoreBadgeClass = (score) => {
    if (score >= 3.5) return 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400';
    if (score >= 2.8) return 'bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400';
    if (score >= 2.0) return 'bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400';
    return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400';
};

const DepartmentHeadPage = () => {
    const [loading, setLoading] = useState(true);
    const [rows, setRows] = useState([]);
    const [selectedDepts, setSelectedDepts] = useState([]); // empty = all

    useEffect(() => {
        axios.get('/api/departments/my_head_scores/')
            .then((res) => setRows(res.data))
            .finally(() => setLoading(false));
    }, []);

    const byDepartment = rows.reduce((acc, r) => {
        (acc[r.department_name] ||= []).push(r);
        return acc;
    }, {});

    const allDeptNames = Object.keys(byDepartment).sort();
    const visibleDeptEntries = Object.entries(byDepartment).filter(
        ([deptName]) => selectedDepts.length === 0 || selectedDepts.includes(deptName)
    );
    const toggleDept = (deptName) => {
        setSelectedDepts((prev) => (
            prev.includes(deptName) ? prev.filter((d) => d !== deptName) : [...prev, deptName]
        ));
    };

    const columns = [
        { key: 'project_code', label: 'Code' },
        {
            key: 'project_name',
            label: 'Project',
            render: (val, row) => <Link to={`/projects/${row.project_id}/risks`} className="text-blue-600 hover:underline font-semibold">{val}</Link>,
        },
        {
            key: 'avg_score',
            label: 'Department Score',
            className: 'text-center',
            render: (val) => <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold ${scoreBadgeClass(val)}`}>{val.toFixed(1)}</span>,
        },
        { key: 'risk_count', label: 'Risks', className: 'text-center' },
    ];

    return (
        <div className="flex-1 min-h-0 flex flex-col gap-6 animate-fade-in">
            <PageTitleBar
                title="My Department"
                sticky
                rightNode={allDeptNames.length > 1 && (
                    <details className="relative">
                        <summary className="list-none cursor-pointer select-none rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                            Departments {selectedDepts.length > 0 ? `(${selectedDepts.length})` : '(All)'}
                        </summary>
                        <div className="absolute right-0 z-20 mt-2 w-64 max-h-80 overflow-auto rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-2 space-y-1">
                            <button
                                type="button"
                                onClick={() => setSelectedDepts([])}
                                className="w-full text-left text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline px-2 py-1"
                            >
                                Show all
                            </button>
                            {allDeptNames.map((deptName) => (
                                <label key={deptName} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-sm">
                                    <input
                                        type="checkbox"
                                        checked={selectedDepts.includes(deptName)}
                                        onChange={() => toggleDept(deptName)}
                                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                    />
                                    <span className="truncate text-slate-700 dark:text-slate-300">{deptName}</span>
                                </label>
                            ))}
                        </div>
                    </details>
                )}
            />

            {loading ? (
                <Skeleton className="h-64 rounded-2xl" />
            ) : rows.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 shadow-sm text-center">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">No department headship found</h3>
                    <p className="text-sm text-slate-500 mt-1 max-w-sm">You aren't currently set as the head of a department.</p>
                </div>
            ) : (
                visibleDeptEntries.map(([deptName, deptRows]) => (
                    <SectionCard key={deptName} title={`${deptName} -- Score by Project`} className="flex-1 min-h-0 border border-slate-200 dark:border-slate-800 shadow-md rounded-2xl overflow-hidden">
                        <div className="flex-1 min-h-0 flex flex-col">
                            <DataTable columns={columns} rows={deptRows} rowKey="project_id" defaultSort={{ key: 'avg_score', direction: 'desc' }} />
                        </div>
                    </SectionCard>
                ))
            )}
        </div>
    );
};

export default DepartmentHeadPage;
