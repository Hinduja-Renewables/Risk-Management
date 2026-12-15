import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import DataTable from '../components/common/DataTable';
import { LayoutGrid, List, MapPin, Zap, Plus, X, Edit2, ChevronRight, Activity, Search, Download } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { usePortfolio } from '../contexts/PortfolioContext';
import { useLiveRefresh } from '../contexts/RealtimeContext';
import clsx from 'clsx';

const ProjectListPage = () => {
    const auth = useAuth();
    const { pspOnly, hasBoth } = usePortfolio();
    const canSystemApprove = auth.canSystemApprove;
    const canProjectApprove = auth.canProjectApprove;
    const [loading, setLoading] = useState(true);
    const [projects, setProjects] = useState([]);
    const [viewMode, setViewMode] = useState('grid');
    const [searchQuery, setSearchQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState('All');
    const [stageFilter, setStageFilter] = useState('All');
    const [stateFilter, setStateFilter] = useState('All');
    const [exporting, setExporting] = useState(false);
    const navigate = useNavigate();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProject, setEditingProject] = useState(null);
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [exportMonth, setExportMonth] = useState('live');
    const [exportSelectedProjects, setExportSelectedProjects] = useState([]);
    const [availableSnapshotMonths, setAvailableSnapshotMonths] = useState([]);
    const [formData, setFormData] = useState({ 
        name: '', 
        code: '', 
        stage: 'Pipeline', 
        location: '', 
        technology: '',
        is_psp: pspOnly,
        next_review_date: '',
        assessment_date: ''
    });
    const { pushToast } = useToast();
    const { canEdit, getRiskAccess } = auth;

    const getRiskScoreBadgeClass = (score) => {
        const s = Number(score);
        if (s >= 3.5) return "bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400";
        if (s >= 2.8) return "bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400";
        if (s >= 2.0) return "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400";
        return "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400";
    };

    // ponytail: location is free-text "City, State" — state is the segment after the last comma.
    const getState = (location) => (location || '').split(',').pop().trim();

    const stateOptions = Array.from(new Set(projects.map(p => getState(p.location)).filter(Boolean))).sort();

    const filteredProjects = projects.filter(project => {
        if (typeFilter !== 'All' && project.taken_type !== typeFilter) return false;
        if (stageFilter !== 'All' && project.stage !== stageFilter) return false;
        if (stateFilter !== 'All' && getState(project.location) !== stateFilter) return false;
        const query = searchQuery.trim().toLowerCase();
        if (!query) return true;
        return (
            (project.name && project.name.toLowerCase().includes(query)) ||
            (project.code && project.code.toLowerCase().includes(query)) ||
            (project.stage && project.stage.toLowerCase().includes(query)) ||
            (project.location && project.location.toLowerCase().includes(query)) ||
            (project.technology && project.technology.toLowerCase().includes(query))
        );
    }).sort((a, b) => Number(Boolean(b.has_pending_approvals)) - Number(Boolean(a.has_pending_approvals)));

    useEffect(() => {
        fetchProjects();
    }, []);

    useLiveRefresh(['projects', 'risks', 'snapshots'], () => fetchProjects());

    const fetchProjects = async () => {
        try {
            const res = await axios.get('/api/projects/');
            setProjects(res.data);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch projects", err);
            setLoading(false);
        }
    };

    const fetchSnapshotMonths = () => {
        // Only fetch if not already loaded
        if (availableSnapshotMonths.length > 0) return;
        axios.get('/api/projects/history/')
            .then(res => {
                const dates = Array.from(new Set(res.data.map(item => item.snapshot_date.substring(0, 7)))).sort().reverse();
                setAvailableSnapshotMonths(dates.map(d => {
                    const [yr, mn] = d.split('-');
                    const dateObj = new Date(parseInt(yr), parseInt(mn) - 1, 1);
                    return {
                        value: d,
                        label: dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
                    };
                }));
            })
            .catch(err => {
                console.error("Failed to load snapshot months", err);
                // Fallback months
                setAvailableSnapshotMonths([
                    { value: '2026-05', label: 'May 2026' },
                    { value: '2026-04', label: 'April 2026' },
                    { value: '2026-03', label: 'March 2026' }
                ]);
            });
    };

    const openExportModal = () => {
        setExportSelectedProjects(projects.map(p => p.code));
        setExportMonth('live');
        fetchSnapshotMonths();
        setIsExportModalOpen(true);
    };

    const handleExport = async (month, selectedProjects) => {
        setIsExportModalOpen(false);
        setExporting(true);
        try {
            const projectsParam = selectedProjects.join(',');
            const res = await axios.get(`/api/projects/export_portfolio/?month=${month}&projects=${projectsParam}`, {
                responseType: 'blob'
            });
            
            const blob = new Blob([res.data], { type: 'application/vnd.ms-excel.sheet.macroEnabled.12' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', month === 'live' ? 'HREPL_RiskRegister_Live.xlsm' : `HREPL_RiskRegister_Snapshot_${month}.xlsm`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            
            pushToast({ type: 'success', title: 'Export Complete', message: 'Risk portfolio workbook downloaded.' });
        } catch (err) {
            console.error("Export failed", err);
            pushToast({ type: 'error', title: 'Export Failed', message: 'Unable to export portfolio. Please try again.' });
        } finally {
            setExporting(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            if (editingProject) {
                await axios.patch(`/api/projects/${editingProject.id}/`, formData);
                pushToast({ type: 'success', title: 'Updated', message: 'Project details refreshed.' });
            } else {
                await axios.post('/api/projects/', formData);
                pushToast({ type: 'success', title: 'Success', message: 'New project initialized.' });
            }
            setIsModalOpen(false);
            setEditingProject(null);
            setFormData({ 
                name: '', 
                code: '', 
                stage: 'Pipeline', 
                location: '', 
                technology: '',
                is_psp: pspOnly,
                next_review_date: '',
                assessment_date: ''
            });
            fetchProjects();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Operation failed.' });
        }
    };

    const openEditModal = (project) => {
        setEditingProject(project);
        setFormData({
            name: project.name,
            code: project.code,
            stage: project.stage,
            location: project.location,
            technology: project.technology,
            is_psp: !!project.is_psp,
            next_review_date: project.next_review_date || '',
            assessment_date: project.assessment_date || ''
        });
        setIsModalOpen(true);
    };

    const openCreateModal = () => {
        setEditingProject(null);
        setFormData({ 
            name: '', 
            code: '', 
            stage: 'Pipeline', 
            location: '', 
            technology: '',
            is_psp: pspOnly,
            next_review_date: '',
            assessment_date: ''
        });
        setIsModalOpen(true);
    };

    if (loading) return <div className="p-8 space-y-4"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-64" /></div>;

    const renderModal = () => {
        if (!isModalOpen) return null;
        
        const modalContent = (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                <div
                    className="w-full max-w-6xl bg-white dark:bg-slate-900 rounded-md shadow-xl overflow-hidden animate-slide-in"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="py-4 px-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                        <div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{editingProject ? 'Edit Project' : 'Add Project'}</h2>
                        </div>
                        <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-white dark:hover:bg-slate-800 rounded-sm transition shadow-sm"><X size={18} /></button>
                    </div>
                    <form onSubmit={handleSubmit} className="p-8 space-y-6">
                        <div className="space-y-4">
                            <div>
                                <label className="field-label">Full Project Name</label>
                                <input 
                                    className="field-input" 
                                    value={formData.name}
                                    onChange={e => setFormData({...formData, name: e.target.value})}
                                    required
                                    placeholder="e.g. Baramati Solar 112 MWp"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="field-label">Project Code</label>
                                    <input 
                                        className="field-input" 
                                        value={formData.code}
                                        onChange={e => setFormData({...formData, code: e.target.value})}
                                        required
                                        placeholder="HRSPL-123"
                                    />
                                </div>
                                <div>
                                    <label className="field-label">Current Stage</label>
                                    <select 
                                        className="field-input"
                                        value={formData.stage}
                                        onChange={e => setFormData({...formData, stage: e.target.value})}
                                    >
                                        <option value="Pipeline">Pipeline</option>
                                        <option value="Under Construction">Under Construction</option>
                                        <option value="Operational">Operational</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="field-label">Project Location</label>
                                <input 
                                    className="field-input" 
                                    value={formData.location}
                                    onChange={e => setFormData({...formData, location: e.target.value})}
                                    placeholder="City, State"
                                />
                            </div>
                            <div>
                                <label className="field-label">Generation Technology</label>
                                <input 
                                    className="field-input" 
                                    value={formData.technology}
                                    onChange={e => setFormData({...formData, technology: e.target.value})}
                                    placeholder="e.g. Solar Photovoltaic"
                                />
                            </div>
                            {hasBoth && (
                                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="h-4 w-4 rounded border-slate-300"
                                        checked={!!formData.is_psp}
                                        onChange={e => setFormData({...formData, is_psp: e.target.checked})}
                                    />
                                    PSP project
                                    <span className="text-[11px] font-normal text-slate-400">Tracked in the PSP portfolio instead of RE</span>
                                </label>
                            )}
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="field-label">Next Review Date</label>
                                    <input 
                                        type="date"
                                        className="field-input" 
                                        value={formData.next_review_date}
                                        onChange={e => {
                                            const reviewDate = e.target.value;
                                            // Calculate assessment date: 5 weekdays prior
                                            let assessmentDate = '';
                                            if (reviewDate) {
                                                let curr = new Date(reviewDate);
                                                let count = 0;
                                                while (count < 5) {
                                                    curr.setDate(curr.getDate() - 1);
                                                    let day = curr.getDay();
                                                    if (day !== 0 && day !== 6) {
                                                        count++;
                                                    }
                                                }
                                                assessmentDate = curr.toISOString().split('T')[0];
                                            }
                                            setFormData({
                                                ...formData, 
                                                next_review_date: reviewDate,
                                                assessment_date: assessmentDate
                                            });
                                        }}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="field-label">Assessment Date (Auto)</label>
                                    <input 
                                        type="date"
                                        className="field-input bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed" 
                                        value={formData.assessment_date}
                                        readOnly
                                        disabled
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="flex justify-end gap-2.5 pt-4">
                            <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary">Cancel</button>
                            <button type="submit" className="btn-primary">{editingProject ? 'Update Project' : 'Create Project'}</button>
                        </div>
                    </form>
                </div>
            </div>
        );

        return createPortal(modalContent, document.body);
    };

    const renderExportModal = () => {
        if (!isExportModalOpen) return null;
        
        const modalContent = (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                <div
                    className="w-full max-w-6xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden animate-slide-in flex flex-col border border-slate-100 dark:border-slate-800"
                    onClick={(e) => e.stopPropagation()}
                    style={{ maxHeight: '85vh' }}
                >
                    <div className="py-4 px-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Configure Portfolio Export</h2>
                        </div>
                        <button onClick={() => setIsExportModalOpen(false)} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-350 transition"><X size={16} /></button>
                    </div>
                    
                    <div className="p-6 space-y-6 overflow-y-auto flex-1 text-slate-700 dark:text-slate-300">
                        <div className="space-y-3">
                            <label className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Choose Data Timeframe</label>
                            <div className="grid grid-cols-2 gap-3">
                                <label className={clsx(
                                    "flex flex-col p-4 rounded-xl border-2 cursor-pointer transition-all",
                                    exportMonth === 'live' 
                                        ? "border-blue-500 bg-blue-50/20 dark:bg-blue-900/10 text-blue-600 dark:text-blue-400" 
                                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                                )}>
                                    <div className="flex items-center gap-2 font-bold text-sm">
                                        <input 
                                            type="radio" 
                                            name="exportMonthRadio" 
                                            checked={exportMonth === 'live'}
                                            onChange={() => setExportMonth('live')}
                                            className="accent-blue-600"
                                        />
                                        Live / Current
                                    </div>
                                    <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 font-medium">Real-time risk portfolio</span>
                                </label>
                                
                                <label className={clsx(
                                    "flex flex-col p-4 rounded-xl border-2 cursor-pointer transition-all",
                                    exportMonth !== 'live' 
                                        ? "border-blue-500 bg-blue-50/20 dark:bg-blue-900/10 text-blue-600 dark:text-blue-400" 
                                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                                )}>
                                    <div className="flex items-center gap-2 font-bold text-sm">
                                        <input 
                                            type="radio" 
                                            name="exportMonthRadio" 
                                            checked={exportMonth !== 'live'}
                                            onChange={() => {
                                                if (availableSnapshotMonths.length > 0) {
                                                    setExportMonth(availableSnapshotMonths[0].value);
                                                } else {
                                                    setExportMonth('2026-05');
                                                }
                                            }}
                                            className="accent-blue-600"
                                        />
                                        Snapshot History
                                    </div>
                                    <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 font-medium">Historical monthly snapshot</span>
                                </label>
                            </div>
                            
                            {exportMonth !== 'live' && (
                                <div className="mt-3 animate-fade-in">
                                    <label className="field-label">Select Month</label>
                                    <select 
                                        className="field-input"
                                        value={exportMonth}
                                        onChange={(e) => setExportMonth(e.target.value)}
                                    >
                                        {availableSnapshotMonths.map(m => (
                                            <option key={m.value} value={m.value}>{m.label}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>

                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <label className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Include Projects ({exportSelectedProjects.length})</label>
                                <div className="flex gap-2">
                                    <button 
                                        type="button" 
                                        onClick={() => setExportSelectedProjects(projects.map(p => p.code))}
                                        className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                                    >
                                        Select All
                                    </button>
                                    <span className="text-slate-300">|</span>
                                    <button 
                                        type="button" 
                                        onClick={() => setExportSelectedProjects([])}
                                        className="text-[11px] font-bold text-slate-400 hover:underline"
                                    >
                                        Deselect All
                                    </button>
                                </div>
                            </div>
                            
                            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/50">
                                <div className="max-h-[220px] overflow-y-auto p-4 space-y-2.5 divide-y divide-slate-100 dark:divide-slate-800">
                                    {projects.map((proj) => {
                                        const isChecked = exportSelectedProjects.includes(proj.code);
                                        return (
                                            <label key={proj.id} className="flex items-center gap-3 cursor-pointer pt-2 first:pt-0">
                                                <input 
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setExportSelectedProjects([...exportSelectedProjects, proj.code]);
                                                        } else {
                                                            setExportSelectedProjects(exportSelectedProjects.filter(code => code !== proj.code));
                                                        }
                                                    }}
                                                    className="rounded border-slate-350 text-blue-600 focus:ring-blue-500 h-4 w-4"
                                                />
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{proj.name}</span>
                                                    <span className="text-[10px] text-slate-400 font-semibold">{proj.code} • {proj.stage}</span>
                                                </div>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2.5 bg-slate-50/50 dark:bg-slate-800/50">
                        <button
                            type="button"
                            onClick={() => setIsExportModalOpen(false)}
                            className="btn-secondary"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => handleExport(exportMonth, exportSelectedProjects)}
                            disabled={exportSelectedProjects.length === 0}
                            className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Generate & Export
                        </button>
                    </div>
                </div>
            </div>
        );
        
        return createPortal(modalContent, document.body);
    };

    return (
        <div className="space-y-8">
            <div className="animate-fade-in space-y-8">
                <PageTitleBar 
                    title="Project Portfolio" 
                    sticky
                    rightNode={
                        <>
                            {/* Desktop: original single-row toolbar, unchanged */}
                            <div className="hidden sm:flex items-center gap-4">
                                <div className="relative w-64">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={16} />
                                    <input
                                        type="text"
                                        placeholder="Search projects..."
                                        className="w-full rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 pl-9 pr-8 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:focus:border-blue-400 dark:focus:ring-blue-400 transition"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                    />
                                    {searchQuery && (
                                        <button
                                            onClick={() => setSearchQuery('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>
                                <select
                                    value={typeFilter}
                                    onChange={(e) => setTypeFilter(e.target.value)}
                                    className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 px-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                >
                                    <option value="All">All Types</option>
                                    <option value="Utility">RE</option>
                                    <option value="C&I">C&I</option>
                                </select>
                                <select
                                    value={stageFilter}
                                    onChange={(e) => setStageFilter(e.target.value)}
                                    className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 px-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                >
                                    <option value="All">All Stages</option>
                                    <option value="Pipeline">Pipeline</option>
                                    <option value="Under Construction">Under Construction</option>
                                    <option value="Operational">Operational</option>
                                </select>
                                <select
                                    value={stateFilter}
                                    onChange={(e) => setStateFilter(e.target.value)}
                                    className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 px-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                >
                                    <option value="All">All States</option>
                                    {stateOptions.map(state => (
                                        <option key={state} value={state}>{state}</option>
                                    ))}
                                </select>
                                <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-md shadow-inner">
                                    <button
                                        onClick={() => setViewMode('grid')}
                                        className={clsx("p-2 rounded-sm transition-all", viewMode === 'grid' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                    >
                                        <LayoutGrid size={18} />
                                    </button>
                                    <button
                                        onClick={() => setViewMode('list')}
                                        className={clsx("p-2 rounded-sm transition-all", viewMode === 'list' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                    >
                                        <List size={18} />
                                    </button>
                                </div>
                                {(canSystemApprove() || canProjectApprove()) && (
                                    <button
                                        onClick={openExportModal}
                                        disabled={exporting}
                                        className="btn-secondary flex items-center gap-2"
                                    >
                                        <Download size={18} /> {exporting ? 'Exporting...' : 'Export Portfolio'}
                                    </button>
                                )}
                                {canSystemApprove() && (
                                    <button onClick={openCreateModal} className="btn-primary flex items-center gap-2">
                                        <Plus size={18} /> Add Project
                                    </button>
                                )}
                            </div>

                            {/* Mobile: search+toggle row, then buttons, then filters below */}
                            <div className="flex sm:hidden flex-col gap-2 w-full">
                                <div className="flex items-center gap-2">
                                    <div className="relative flex-1 min-w-0">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={16} />
                                        <input
                                            type="text"
                                            placeholder="Search projects..."
                                            className="w-full rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 pl-9 pr-8 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:focus:border-blue-400 dark:focus:ring-blue-400 transition"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                        {searchQuery && (
                                            <button
                                                onClick={() => setSearchQuery('')}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-md shadow-inner shrink-0">
                                        <button
                                            onClick={() => setViewMode('grid')}
                                            className={clsx("p-2 rounded-sm transition-all", viewMode === 'grid' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                        >
                                            <LayoutGrid size={18} />
                                        </button>
                                        <button
                                            onClick={() => setViewMode('list')}
                                            className={clsx("p-2 rounded-sm transition-all", viewMode === 'list' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                        >
                                            <List size={18} />
                                        </button>
                                    </div>
                                </div>
                                {(canSystemApprove() || canProjectApprove()) && (
                                    <div className="flex gap-2 w-full">
                                        <button
                                            onClick={openExportModal}
                                            disabled={exporting}
                                            className="btn-secondary flex items-center justify-center gap-2 flex-1"
                                        >
                                            <Download size={18} /> {exporting ? 'Exporting...' : 'Export Portfolio'}
                                        </button>
                                        {canSystemApprove() && (
                                            <button onClick={openCreateModal} className="btn-primary flex items-center justify-center gap-2 flex-1">
                                                <Plus size={18} /> Add Project
                                            </button>
                                        )}
                                    </div>
                                )}
                                <div className="flex gap-2 w-full">
                                    <select
                                        value={typeFilter}
                                        onChange={(e) => setTypeFilter(e.target.value)}
                                        className="flex-1 min-w-0 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 px-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                    >
                                        <option value="All">All Types</option>
                                        <option value="Utility">RE</option>
                                        <option value="C&I">C&I</option>
                                    </select>
                                    <select
                                        value={stageFilter}
                                        onChange={(e) => setStageFilter(e.target.value)}
                                        className="flex-1 min-w-0 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 px-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                    >
                                        <option value="All">All Stages</option>
                                        <option value="Pipeline">Pipeline</option>
                                        <option value="Under Construction">Under Construction</option>
                                        <option value="Operational">Operational</option>
                                    </select>
                                    <select
                                        value={stateFilter}
                                        onChange={(e) => setStateFilter(e.target.value)}
                                        className="flex-1 min-w-0 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 px-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                    >
                                        <option value="All">All States</option>
                                        {stateOptions.map(state => (
                                            <option key={state} value={state}>{state}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </>
                    }
                />

                {filteredProjects.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 shadow-sm text-center">
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-full text-slate-400 dark:text-slate-500 mb-4">
                            <Search size={32} />
                        </div>
                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">No projects found</h3>
                        <p className="text-sm text-slate-500 mt-1 max-w-sm">
                            We couldn't find any projects matching <span className="font-semibold text-slate-700 dark:text-slate-350">"{searchQuery}"</span>. Try adjusting your search query.
                        </p>
                        <button 
                            onClick={() => setSearchQuery('')}
                            className="mt-5 px-4 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400 dark:hover:bg-blue-900/50 rounded-md font-bold text-sm transition"
                        >
                            Reset Search
                        </button>
                    </div>
                ) : viewMode === 'grid' ? (
                    <>
                        {/* Mobile: compact list-row cards */}
                        <div className="sm:hidden flex flex-col gap-3">
                            {filteredProjects.map(project => (
                                <div
                                    key={project.id}
                                    onClick={(e) => {
                                        if (e.target.closest('button') || e.target.closest('a')) return;
                                        navigate(`/projects/${project.id}/risks`);
                                    }}
                                    className={clsx(
                                        "group relative bg-white dark:bg-slate-900 rounded-xl px-4 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.1)] flex items-center gap-4 transition-all duration-300 hover:shadow-md cursor-pointer border-l-4",
                                        project.is_overdue
                                            ? "border-red-500 dark:border-red-500/80"
                                            : project.has_pending_approvals
                                            ? "border-amber-400 dark:border-amber-400/80"
                                            : "border-emerald-500 dark:border-emerald-500/80"
                                    )}
                                >
                                    <div className={clsx(
                                        "p-2.5 rounded-[12px] shrink-0 transition-colors",
                                        project.stage === 'Operational' ? 'bg-[#f0fdf4] dark:bg-emerald-500/10 text-[#10b981]' :
                                        project.stage === 'Under Construction' ? 'bg-[#fffbeb] dark:bg-amber-500/10 text-[#f59e0b]' :
                                        'bg-[#eff6ff] dark:bg-blue-500/10 text-[#3b82f6]'
                                    )}>
                                        <Activity size={18} strokeWidth={2.5} />
                                    </div>

                                    <div className="flex flex-col overflow-hidden min-w-0 flex-1">
                                        <h3 className="text-[14px] font-bold text-[#1e293b] dark:text-white leading-tight truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                                            {project.name}
                                        </h3>
                                        <p className="text-[11px] font-medium text-[#64748b] mt-0.5 truncate">
                                            {project.code}
                                            {project.technology && (project.technology.toLowerCase().includes('hybrid') ? ' • Hybrid (Solar + Wind)' : ` • ${project.technology}`)}
                                        </p>
                                    </div>

                                    {getRiskAccess() !== 'none' && project.risk_score !== null && project.risk_score !== undefined && (
                                        <span className={clsx("shrink-0 inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[11px] font-bold min-w-[38px]", getRiskScoreBadgeClass(project.risk_score))}>
                                            {Number(project.risk_score).toFixed(1)}
                                        </span>
                                    )}

                                    <div className="shrink-0 flex items-center gap-2">
                                        {canSystemApprove() && (
                                            <button
                                                onClick={(e) => { e.stopPropagation(); openEditModal(project); }}
                                                className="p-1 text-slate-300 hover:text-blue-600 transition"
                                            >
                                                <Edit2 size={14} />
                                            </button>
                                        )}
                                        {getRiskAccess() !== 'none' && (
                                            <Link to={`/projects/${project.id}/risks`} className="h-6 w-6 rounded-md bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 group-hover:bg-blue-600 group-hover:text-white transition-all duration-300">
                                                <ChevronRight size={14} />
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop: original grid cards, unchanged */}
                        <div className="hidden sm:grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {filteredProjects.map(project => (
                                <div
                                    key={project.id}
                                    onClick={(e) => {
                                        if (e.target.closest('button') || e.target.closest('a')) return;
                                        navigate(`/projects/${project.id}/risks`);
                                    }}
                                    className={clsx(
                                        "group relative bg-white dark:bg-slate-900 rounded-2xl px-4 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.1)] flex flex-col min-h-[150px] transition-all duration-300 hover:shadow-md cursor-pointer border-2",
                                        project.is_overdue
                                            ? "border-red-500 dark:border-red-500/80"
                                            : project.has_pending_approvals
                                            ? "border-amber-400 dark:border-amber-400/80"
                                            : "border-emerald-500 dark:border-emerald-500/80"
                                    )}
                                >
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex flex-col overflow-hidden">
                                            <h3 className="text-[15px] font-bold text-[#1e293b] dark:text-white leading-tight truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                                                {project.name}
                                            </h3>
                                            <p className="text-[12px] font-medium text-[#64748b] mt-0.5">{project.code}</p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {getRiskAccess() !== 'none' && project.risk_score !== null && project.risk_score !== undefined && (
                                                <span className={clsx("inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[11px] font-bold min-w-[38px]", getRiskScoreBadgeClass(project.risk_score))}>
                                                    {Number(project.risk_score).toFixed(1)}
                                                </span>
                                            )}
                                            <div className={clsx(
                                                "p-2.5 rounded-[12px] shrink-0 transition-colors",
                                                project.stage === 'Operational' ? 'bg-[#f0fdf4] dark:bg-emerald-500/10 text-[#10b981]' :
                                                project.stage === 'Under Construction' ? 'bg-[#fffbeb] dark:bg-amber-500/10 text-[#f59e0b]' :
                                                'bg-[#eff6ff] dark:bg-blue-500/10 text-[#3b82f6]'
                                            )}>
                                                <Activity size={18} strokeWidth={2.5} />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-y-3 gap-x-2 mb-4">
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 mb-0.5">Current stage</p>
                                            <p className="text-[12px] font-bold text-slate-700 dark:text-slate-300 truncate">{project.stage}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 mb-0.5">Technology</p>
                                            <div className="text-[12px] font-bold text-slate-700 dark:text-slate-300 truncate">
                                                {project.technology && project.technology.toLowerCase().includes('hybrid') ? (
                                                    <div className="flex flex-col leading-none">
                                                        <span className="font-bold text-slate-800 dark:text-slate-200">Hybrid</span>
                                                        <span className="text-[9px] text-slate-400 font-semibold mt-0.5">Solar + Wind</span>
                                                    </div>
                                                ) : (
                                                    project.technology || 'N/A'
                                                )}
                                            </div>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 mb-0.5">Type</p>
                                            <p className="text-[12px] font-bold text-slate-700 dark:text-slate-300 truncate">{project.taken_type || 'N/A'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 mb-0.5">Installation</p>
                                            <p className="text-[12px] font-bold text-slate-700 dark:text-slate-300 truncate">{project.installation_type || 'N/A'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 mb-0.5">Assessment date</p>
                                            <p className="text-[12px] font-bold text-slate-700 dark:text-slate-300">
                                                {project.assessment_date ? new Date(project.assessment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Pending'}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 mb-0.5">Next review</p>
                                            <p className="text-[12px] font-bold text-slate-700 dark:text-slate-300">
                                                {project.next_review_date ? new Date(project.next_review_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'TBD'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-auto pt-3 border-t border-slate-50 dark:border-slate-800 flex justify-between items-center group/btn">
                                        {getRiskAccess() !== 'none' ? (
                                            <Link to={`/projects/${project.id}/risks`} className="text-[11px] font-bold text-[#065f46] dark:text-emerald-400 hover:text-blue-600 dark:hover:text-blue-400 transition">
                                                Analyze risks
                                            </Link>
                                        ) : (
                                            <span className="text-[11px] font-bold text-slate-400">Restricted</span>
                                        )}
                                        <div className="flex gap-2">
                                            {canSystemApprove() && (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); openEditModal(project); }}
                                                    className="p-1 text-slate-300 hover:text-blue-600 transition"
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                            )}
                                            {getRiskAccess() !== 'none' && (
                                                <Link to={`/projects/${project.id}/risks`} className="h-6 w-6 rounded-md bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 group-hover:bg-blue-600 group-hover:text-white transition-all duration-300">
                                                    <ChevronRight size={14} />
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                ) : (
                    <SectionCard className="border-none shadow-xl shadow-slate-200/50 dark:shadow-none overflow-hidden flex-1 min-h-0" noPadding>
                        <div className="p-3 flex-1 flex flex-col min-h-0">
                            <DataTable
                                rowKey="id"
                                rows={filteredProjects}
                                emptyTitle="No projects found"
                                emptyDescription="Try adjusting your filters."
                                onRowClick={(project) => navigate(`/projects/${project.id}/risks`)}
                                rowClassName={(project) => clsx(
                                    "border-l-4",
                                    project.is_overdue
                                        ? "border-l-red-500"
                                        : project.has_pending_approvals
                                        ? "border-l-amber-400"
                                        : "border-l-emerald-500"
                                )}
                                columns={[
                                    {
                                        key: 'code',
                                        label: 'Project code',
                                        render: (val) => <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{val}</span>,
                                    },
                                    {
                                        key: 'name',
                                        label: 'Project name',
                                        render: (val) => <span className="font-bold text-slate-900 dark:text-slate-100 text-base">{val}</span>,
                                    },
                                    {
                                        key: 'stage',
                                        label: 'Stage',
                                        filterType: 'select',
                                        filterOptions: ['Pipeline', 'Under Construction', 'Operational'],
                                        render: (val) => (
                                            <span className={clsx(
                                                "px-2 py-0.5 rounded-sm text-[10px] font-bold border",
                                                val === 'Operational' ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/20' :
                                                val === 'Under Construction' ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-500/20' :
                                                'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-500/20'
                                            )}>
                                                {val}
                                            </span>
                                        ),
                                    },
                                    {
                                        key: 'taken_type',
                                        label: 'Taken type',
                                        filterType: 'select',
                                        filterOptions: ['Utility', 'C&I'],
                                        render: (val) => val === 'Utility' ? 'RE' : (val || '-'),
                                    },
                                    {
                                        key: 'installation_type',
                                        label: 'Installation type',
                                        filterType: 'select',
                                        filterOptions: ['Ground Mount', 'Roof Top'],
                                        render: (val) => val || '-',
                                    },
                                    {
                                        key: 'location',
                                        label: 'Location',
                                        render: (val) => <span className="text-slate-500 font-medium">{val}</span>,
                                    },
                                    {
                                        key: 'technology',
                                        label: 'Technology',
                                        render: (val) => (
                                            val && val.toLowerCase().includes('hybrid') ? (
                                                <div className="flex flex-col leading-tight">
                                                    <span className="font-bold text-slate-800 dark:text-slate-200">Hybrid</span>
                                                    <span className="text-[9px] text-slate-400 font-semibold">Solar + Wind</span>
                                                </div>
                                            ) : (
                                                <span className="text-slate-500 font-medium">{val || '-'}</span>
                                            )
                                        ),
                                    },
                                    {
                                        key: 'risk_score',
                                        label: 'Risk score',
                                        className: 'text-center',
                                        render: (val) => (
                                            getRiskAccess() !== 'none' && val !== null && val !== undefined ? (
                                                <span className={clsx("inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[11px] font-bold min-w-[38px]", getRiskScoreBadgeClass(val))}>
                                                    {Number(val).toFixed(1)}
                                                </span>
                                            ) : '-'
                                        ),
                                    },
                                    {
                                        key: 'id',
                                        label: 'Actions',
                                        sortable: false,
                                        filterable: false,
                                        render: (_val, project) => (
                                            <div className="flex justify-end gap-2">
                                                {getRiskAccess() !== 'none' && (
                                                    <Link
                                                        to={`/projects/${project.id}/risks`}
                                                        className="px-3 py-1 bg-blue-50 text-blue-600 rounded-md font-bold hover:bg-blue-600 hover:text-white transition-all duration-300 text-sm"
                                                    >
                                                        Open Dashboard
                                                    </Link>
                                                )}
                                                {canSystemApprove() && (
                                                    <button onClick={() => openEditModal(project)} className="p-1 text-slate-300 hover:text-blue-600 transition">
                                                        <Edit2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        ),
                                    },
                                ]}
                            />
                        </div>
                    </SectionCard>
                )}
            </div>
            {exporting && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col items-center max-w-sm w-full mx-4 text-center space-y-4">
                        <div className="relative flex items-center justify-center">
                            <div className="w-12 h-12 border-4 border-blue-100 dark:border-blue-900/30 rounded-full"></div>
                            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin absolute"></div>
                        </div>
                        <div>
                            <h4 className="font-bold text-slate-800 dark:text-white">Generating Portfolio Report</h4>
                            <p className="text-xs text-slate-400 mt-1">Populating workbook and calculating risk scores. Please wait...</p>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden relative">
                            <div className="bg-blue-600 h-full rounded-full animate-loading-bar w-1/3 absolute left-0 top-0"></div>
                        </div>
                    </div>
                </div>
            )}
            {renderModal()}
            {renderExportModal()}
        </div>
    );
};

export default ProjectListPage;
