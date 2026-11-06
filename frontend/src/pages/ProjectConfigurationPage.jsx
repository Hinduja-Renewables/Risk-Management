import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import DataTable from '../components/common/DataTable';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { Plus, X, Edit2, Trash2, Filter, Activity, Zap, Layers, Calendar, Upload, ChevronLeft, ChevronRight } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import clsx from 'clsx';
import { loadXlsx } from '../utils/lazyXlsx';

const MonthPicker = ({ value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const date = value ? new Date(value + '-01') : new Date();
  const [currentYear, setCurrentYear] = useState(date.getFullYear());

  useEffect(() => {
    if (value) {
      const parsedYear = new Date(value + '-01').getFullYear();
      setCurrentYear(parsedYear);
    }
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const months = [
    { label: 'Jan', value: '01' },
    { label: 'Feb', value: '02' },
    { label: 'Mar', value: '03' },
    { label: 'Apr', value: '04' },
    { label: 'May', value: '05' },
    { label: 'Jun', value: '06' },
    { label: 'Jul', value: '07' },
    { label: 'Aug', value: '08' },
    { label: 'Sep', value: '09' },
    { label: 'Oct', value: '10' },
    { label: 'Nov', value: '11' },
    { label: 'Dec', value: '12' },
  ];

  const handleMonthSelect = (monthVal) => {
    const formatted = `${currentYear}-${monthVal}`;
    onChange(formatted);
    setIsOpen(false);
  };

  const getDisplayLabel = () => {
    if (!value) return 'Select Month';
    const [year, mIndex] = value.split('-');
    const mName = months[parseInt(mIndex) - 1]?.label || '';
    return `${mName} ${year}`;
  };

  const [selectedY, selectedM] = value ? value.split('-') : ['', ''];

  return (
    <div className="relative inline-block w-full" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-sm font-semibold text-slate-700 dark:text-slate-200 min-w-[180px]"
      >
        <span className="flex items-center gap-2">
          <Calendar size={15} className="text-slate-400 dark:text-slate-500" />
          <span className="font-semibold">{getDisplayLabel()}</span>
        </span>
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-2 z-50 w-64 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl animate-slide-in">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setCurrentYear(prev => prev - 1)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
            >
              <ChevronLeft size={16} className="text-slate-600 dark:text-slate-400" />
            </button>
            <span className="text-sm font-black text-slate-800 dark:text-white">{currentYear}</span>
            <button
              type="button"
              onClick={() => setCurrentYear(prev => prev + 1)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
            >
              <ChevronRight size={16} className="text-slate-600 dark:text-slate-400" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {months.map((m) => {
              const isSelected = selectedY === currentYear.toString() && selectedM === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => handleMonthSelect(m.value)}
                  className={`py-2 text-[12px] font-bold rounded-lg transition-all duration-150 ${
                    isSelected
                      ? 'bg-blue-500 text-white shadow-md shadow-blue-500/10'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const ProjectConfigurationPage = () => {
    const auth = useAuth();
    const canSystemApprove = auth.canSystemApprove;
    const [loading, setLoading] = useState(true);
    const [projects, setProjects] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProject, setEditingProject] = useState(null);
    
    // Monthly Snapshot Import state
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [importMonth, setImportMonth] = useState('');
    const [importFile, setImportFile] = useState(null);
    const [isImporting, setIsImporting] = useState(false);
    // 'snapshot' = monthly HREPL register; 'psp' = PSP (Beta) template into one project
    const [importMode, setImportMode] = useState('snapshot');
    const [importProjectId, setImportProjectId] = useState('');
    const [importSheets, setImportSheets] = useState([]);
    const [importSheet, setImportSheet] = useState('');

    const [formData, setFormData] = useState({ 
        name: '', 
        code: '', 
        stage: 'Pipeline', 
        operational_status: 'Active',
        location: '', 
        technology: 'Solar',
        taken_type: '',
        installation_type: '',
        capacity_mw: '',
        is_psp: false,
        next_review_date: '',
        assessment_date: ''
    });
    const { pushToast } = useToast();
    const { canEdit } = auth;

    useEffect(() => {
        fetchProjects();
    }, []);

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

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const payload = { ...formData };
            if (payload.capacity_mw === '') payload.capacity_mw = null;
            if (payload.next_review_date === '') payload.next_review_date = null;
            if (payload.assessment_date === '') payload.assessment_date = null;

            if (editingProject) {
                await axios.patch(`/api/projects/${editingProject.id}/`, payload);
                pushToast({ type: 'success', title: 'Updated', message: 'Project configuration saved.' });
            } else {
                await axios.post('/api/projects/', payload);
                pushToast({ type: 'success', title: 'Success', message: 'New project configuration created.' });
            }
            setIsModalOpen(false);
            setEditingProject(null);
            resetForm();
            fetchProjects();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Operation failed.' });
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this project? This action cannot be undone.')) return;
        try {
            await axios.delete(`/api/projects/${id}/`);
            pushToast({ type: 'success', title: 'Deleted', message: 'Project removed successfully.' });
            fetchProjects();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to delete project.' });
        }
    };

    const resetForm = () => {
        setFormData({ 
            name: '', 
            code: '', 
            stage: 'Pipeline', 
            operational_status: 'Active',
            location: '', 
            technology: 'Solar',
            taken_type: '',
            capacity_mw: '',
            is_psp: false,
            next_review_date: '',
            assessment_date: ''
        });
    };

    const openEditModal = (project) => {
        setEditingProject(project);
        setFormData({
            name: project.name,
            code: project.code,
            stage: project.stage,
            operational_status: project.operational_status || 'Active',
            location: project.location,
            technology: project.technology,
            taken_type: project.taken_type || '',
            installation_type: project.installation_type || '',
            capacity_mw: project.capacity_mw || '',
            is_psp: !!project.is_psp,
            next_review_date: project.next_review_date || '',
            assessment_date: project.assessment_date || ''
        });
        setIsModalOpen(true);
    };

    const openCreateModal = () => {
        setEditingProject(null);
        resetForm();
        setIsModalOpen(true);
    };

    const openImportModal = (mode = 'snapshot') => {
        setImportMode(mode);
        setImportMonth('');
        setImportFile(null);
        setImportProjectId('');
        setImportSheets([]);
        setImportSheet('');
        setIsImportModalOpen(true);
    };

    const pspProjects = projects.filter(p => p.is_psp);

    // Default the sheet to the one named after the project code, else one named *PSP*, else the first.
    const pickSheet = (sheets, projectId) => {
        const code = projects.find(p => String(p.id) === String(projectId))?.code;
        if (sheets.includes(code)) return code;
        return sheets.find(name => /psp/i.test(name)) || sheets[0] || '';
    };

    const handleImportFileChange = async (file) => {
        setImportFile(file);
        setImportSheets([]);
        setImportSheet('');
        if (!file || importMode !== 'psp') return;
        try {
            const XLSX = await loadXlsx();
            const sheets = XLSX.read(await file.arrayBuffer(), { bookSheets: true }).SheetNames;
            setImportSheets(sheets);
            setImportSheet(pickSheet(sheets, importProjectId));
        } catch {
            pushToast({ type: 'error', title: 'Unreadable file', message: 'Could not read sheets from this workbook.' });
        }
    };

    const handlePspImportSubmit = async () => {
        if (!importProjectId || !importFile) {
            pushToast({ type: 'error', title: 'Missing fields', message: 'Please select a PSP project and upload an Excel file.' });
            return;
        }
        setIsImporting(true);
        try {
            const formDataObj = new FormData();
            formDataObj.append('file', importFile);
            formDataObj.append('sheet', importSheet);
            const res = await axios.post(`/api/projects/${importProjectId}/import_psp/`, formDataObj, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            pushToast({ type: 'success', title: 'Import Successful', message: res.data.message });
            setIsImportModalOpen(false);
            fetchProjects();
        } catch (err) {
            pushToast({ type: 'error', title: 'Import Failed', message: err.response?.data?.detail || 'Failed to import PSP register.' });
        } finally {
            setIsImporting(false);
        }
    };

    const handleImportSubmit = async (e) => {
        e.preventDefault();
        if (importMode === 'psp') return handlePspImportSubmit();
        if (!importMonth || !importFile) {
            pushToast({ type: 'error', title: 'Missing fields', message: 'Please select a month and upload an Excel file.' });
            return;
        }

        setIsImporting(true);
        try {
            const formDataObj = new FormData();
            formDataObj.append('month', importMonth);
            formDataObj.append('file', importFile);

            const res = await axios.post('/api/projects/import_snapshot/', formDataObj, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });

            pushToast({ 
                type: 'success', 
                title: 'Import Successful', 
                message: res.data.message || 'Monthly snapshot data imported successfully.' 
            });
            setIsImportModalOpen(false);
            setImportFile(null);
            setImportMonth('');
            fetchProjects();
        } catch (err) {
            const errMsg = err.response?.data?.detail || err.response?.data?.message || 'Failed to import snapshot.';
            pushToast({ 
                type: 'error', 
                title: 'Import Failed', 
                message: errMsg 
            });
        } finally {
            setIsImporting(false);
        }
    };


    const columns = [
        {
            key: 'name',
            label: 'Project Details',
            render: (_val, project) => (
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 border border-emerald-100 dark:border-emerald-500/20 font-bold">
                        {project.code.substring(0, 2)}
                    </div>
                    <div>
                        <p className="font-bold !text-black dark:!text-white !mb-0">
                            {project.name}
                            {project.is_psp && (
                                <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-50 text-violet-700 border border-violet-100 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/20 align-middle">PSP (Beta)</span>
                            )}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">{project.code} • {project.location || 'No Location'}</p>
                    </div>
                </div>
            ),
        },
        {
            key: 'stage',
            label: 'Current Stage',
            filterType: 'select',
            filterOptions: [...new Set(projects.map(p => p.stage).filter(Boolean))],
            render: (val) => (
                <span className={clsx(
                    "px-2.5 py-1 rounded-full text-[10px] font-bold border flex items-center gap-1.5 w-fit",
                    val === 'Operational' ? 'bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20' :
                    val === 'Under Construction' ? 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20' :
                    'bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20'
                )}>
                    <Activity size={10} />
                    {val}
                </span>
            ),
        },
        {
            key: 'operational_status',
            label: 'Op. Status',
            filterType: 'select',
            filterOptions: [...new Set(projects.map(p => p.operational_status).filter(Boolean))],
            render: (val) => (
                <div className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
                    <div className={clsx("h-1.5 w-1.5 rounded-full", val === 'Active' ? 'bg-emerald-500' : 'bg-slate-300')} />
                    {val || 'N/A'}
                </div>
            ),
        },
        {
            key: 'technology',
            label: 'Tech & Type',
            render: (val, project) => (
                <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-bold">
                        <Zap size={12} className="text-amber-500" />
                        {val || 'Solar'}
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <Layers size={12} />
                        {[project.taken_type, project.installation_type].filter(Boolean).join(' • ') || '—'}
                    </div>
                </div>
            ),
        },
        {
            key: 'next_review_date',
            label: 'Oversight Dates',
            filterType: 'date-range',
            render: (val, project) => (
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <Calendar size={12} className="text-slate-400" />
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            Next Review: {val ? new Date(val).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'TBD'}
                        </span>
                    </div>
                    <div className="pl-5 text-[10px] text-slate-500">
                        Assessment: {project.assessment_date ? new Date(project.assessment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Pending'}
                    </div>
                </div>
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            sortable: false,
            filterable: false,
            exportable: false,
            className: 'text-right',
            render: (_val, project) => canSystemApprove() && (
                <div className="flex justify-end gap-2">
                    <button
                        onClick={() => openEditModal(project)}
                        className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-all"
                        title="Edit Project"
                    >
                        <Edit2 size={16} />
                    </button>
                    <button
                        onClick={() => handleDelete(project.id)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-all"
                        title="Delete Project"
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            ),
        },
    ];

    if (loading) return <div className="p-8 space-y-4"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-64" /></div>;

    const renderModal = () => {
        if (!isModalOpen) return null;

        const modalContent = (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm animate-fade-in">
                <div
                    className="w-full max-w-6xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden animate-slide-in border border-slate-200 dark:border-slate-800"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="py-4 px-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                                {editingProject ? 'Edit Project' : 'Add New Project'}
                            </h2>
                        </div>
                        <button 
                            onClick={() => setIsModalOpen(false)} 
                            className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-400"
                        >
                            <X size={20} />
                        </button>
                    </div>
                    
                    <form onSubmit={handleSubmit} className="p-0 flex flex-col max-h-[90vh]">
                        <div className="p-8 overflow-y-auto space-y-10">
                            {/* Section 1: Core Information */}
                            <div className="space-y-6">
                                <div className="flex items-center gap-3">
                                    <div className="h-6 w-1 bg-emerald-500 rounded-full" />
                                    <h3 className="text-[11px] font-bold text-slate-900 dark:text-white">01 Core metadata</h3>
                                </div>
                                
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <div className="md:col-span-2">
                                        <label className="field-label">Project name</label>
                                        <input 
                                            className="field-input h-10" 
                                            value={formData.name}
                                            onChange={e => setFormData({...formData, name: e.target.value})}
                                            required
                                            placeholder="Enter asset name"
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label">Project code</label>
                                        <input 
                                            className="field-input h-10 font-mono" 
                                            value={formData.code}
                                            onChange={e => setFormData({...formData, code: e.target.value})}
                                            required
                                            placeholder="HRSPL-000"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section 2: Lifecycle & Technology */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10">
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3">
                                        <div className="h-6 w-1 bg-blue-500 rounded-full" />
                                        <h3 className="text-[11px] font-bold text-slate-900 dark:text-white">02 Lifecycle status</h3>
                                    </div>
                                    <div className="space-y-4">
                                        <div>
                                            <label className="field-label">Current stage</label>
                                            <select 
                                                className="field-input h-10"
                                                value={formData.stage}
                                                onChange={e => setFormData({...formData, stage: e.target.value})}
                                            >
                                                <option value="Pipeline">Pipeline</option>
                                                <option value="Under Construction">Under Construction</option>
                                                <option value="Operational">Operational</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="field-label">Operational status</label>
                                            <input 
                                                className="field-input h-10" 
                                                value={formData.operational_status}
                                                onChange={e => setFormData({...formData, operational_status: e.target.value})}
                                                placeholder="e.g. Active, Suspended"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <div className="flex items-center gap-3">
                                        <div className="h-6 w-1 bg-amber-500 rounded-full" />
                                        <h3 className="text-[11px] font-bold text-slate-900 dark:text-white">03 Technical parameters</h3>
                                    </div>
                                    <div className="space-y-4">
                                        <div>
                                            <label className="field-label">Technology</label>
                                            <input 
                                                className="field-input h-10" 
                                                value={formData.technology}
                                                onChange={e => setFormData({...formData, technology: e.target.value})}
                                                placeholder="e.g. Solar PV"
                                            />
                                        </div>
                                        <div>
                                            <label className="field-label">Taken type</label>
                                            <select
                                                className="field-input h-10"
                                                value={formData.taken_type}
                                                onChange={e => setFormData({...formData, taken_type: e.target.value})}
                                            >
                                                <option value="">Select taken type</option>
                                                <option value="Utility">Utility</option>
                                                <option value="C&I">C&I</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="field-label">Installation type</label>
                                            <select
                                                className="field-input h-10"
                                                value={formData.installation_type}
                                                onChange={e => setFormData({...formData, installation_type: e.target.value})}
                                            >
                                                <option value="">Select installation type</option>
                                                <option value="Ground Mount">Ground Mount</option>
                                                <option value="Roof Top">Roof Top</option>
                                            </select>
                                        </div>
                                        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                className="h-4 w-4 rounded border-slate-300"
                                                checked={formData.is_psp}
                                                onChange={e => setFormData({...formData, is_psp: e.target.checked})}
                                            />
                                            PSP (Beta)
                                            <span className="text-[11px] font-normal text-slate-400">Risk register follows the PSP Excel template</span>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {/* Section 3: Logistics & Oversight */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10">
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3">
                                        <div className="h-6 w-1 bg-indigo-500 rounded-full" />
                                        <h3 className="text-[11px] font-bold text-slate-900 dark:text-white">04 Logistics</h3>
                                    </div>
                                    <div className="space-y-4">
                                        <div>
                                            <label className="field-label">Location</label>
                                            <input 
                                                className="field-input h-10" 
                                                value={formData.location}
                                                onChange={e => setFormData({...formData, location: e.target.value})}
                                                placeholder="City, State"
                                            />
                                        </div>
                                        <div>
                                            <label className="field-label">Capacity (MW)</label>
                                            <input 
                                                type="number"
                                                step="0.01"
                                                className="field-input h-10" 
                                                value={formData.capacity_mw}
                                                onChange={e => setFormData({...formData, capacity_mw: e.target.value})}
                                                placeholder="0.00"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <div className="flex items-center gap-3">
                                        <div className="h-6 w-1 bg-rose-500 rounded-full" />
                                        <h3 className="text-[11px] font-bold text-slate-900 dark:text-white">05 Oversight schedule</h3>
                                    </div>
                                    <div className="space-y-4">
                                        <div>
                                            <label className="field-label">Next review date</label>
                                            <input 
                                                type="date"
                                                className="field-input h-10" 
                                                value={formData.next_review_date}
                                                onChange={e => {
                                                    const reviewDate = e.target.value;
                                                    let assessmentDate = '';
                                                    if (reviewDate) {
                                                        let curr = new Date(reviewDate);
                                                        let count = 0;
                                                        while (count < 5) {
                                                            curr.setDate(curr.getDate() - 1);
                                                            let day = curr.getDay();
                                                            if (day !== 0 && day !== 6) count++;
                                                        }
                                                        assessmentDate = curr.toISOString().split('T')[0];
                                                    }
                                                    setFormData({
                                                        ...formData, 
                                                        next_review_date: reviewDate,
                                                        assessment_date: assessmentDate
                                                    });
                                                }}
                                            />
                                        </div>
                                        <div>
                                            <label className="field-label">Assessment deadline</label>
                                            <div className="h-10 px-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-500 flex items-center gap-2 text-[0.75rem] italic">
                                                <Calendar size={14} />
                                                {formData.assessment_date || 'Calculated automatically'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="btn-secondary h-10 px-6"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary h-10 px-8 shadow-lg shadow-blue-500/20"
                            >
                                {editingProject ? 'Save Changes' : 'Create Project'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        );

        return createPortal(modalContent, document.body);
    };

    const renderImportModal = () => {
        if (!isImportModalOpen) return null;

        const modalContent = (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm animate-fade-in">
                <div
                    className="w-full max-w-6xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-visible animate-slide-in border border-slate-200 dark:border-slate-800"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="py-4 px-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                                {importMode === 'psp' ? 'Import PSP Register (Beta)' : 'Import Monthly Snapshot'}
                            </h2>
                        </div>
                        <button 
                            onClick={() => setIsImportModalOpen(false)} 
                            className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-400"
                            disabled={isImporting}
                        >
                            <X size={20} />
                        </button>
                    </div>
                    
                    <form onSubmit={handleImportSubmit} className="p-0 flex flex-col">
                        <div className="p-8 space-y-6 overflow-visible">
                            {importMode === 'psp' ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="field-label">PSP Project</label>
                                    <select
                                        className="field-input h-10"
                                        value={importProjectId}
                                        onChange={e => {
                                            setImportProjectId(e.target.value);
                                            if (importSheets.length) setImportSheet(pickSheet(importSheets, e.target.value));
                                        }}
                                        disabled={isImporting}
                                        required
                                    >
                                        <option value="">Select PSP project</option>
                                        {pspProjects.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
                                    </select>
                                    <p className="text-[10px] text-slate-400 mt-1 italic">
                                        {pspProjects.length ? 'Rated rows are created or updated on this project; unrated rows are skipped.' : 'No projects are flagged PSP (Beta) yet.'}
                                    </p>
                                </div>
                                <div>
                                    <label className="field-label">Sheet</label>
                                    <select
                                        className="field-input h-10"
                                        value={importSheet}
                                        onChange={e => setImportSheet(e.target.value)}
                                        disabled={isImporting || !importSheets.length}
                                    >
                                        {!importSheets.length && <option value="">Choose a file first</option>}
                                        {importSheets.map(name => <option key={name} value={name}>{name}</option>)}
                                    </select>
                                </div>
                            </div>
                            ) : (
                            <div className="relative z-50">
                                <label className="field-label">Select Month</label>
                                <MonthPicker 
                                    value={importMonth}
                                    onChange={setImportMonth}
                                    disabled={isImporting}
                                />
                                <p className="text-[10px] text-slate-400 mt-1 italic">
                                    All risks will be imported and stamped on the last day of this month.
                                </p>
                            </div>
                            )}

                            {/* File field */}
                            <div>
                                <label className="field-label font-bold mb-1 block">Excel Register File</label>
                                <div className={clsx(
                                    "border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center transition-all bg-slate-50/50 dark:bg-slate-800/10 cursor-pointer",
                                    importFile ? "border-emerald-300 dark:border-emerald-700/50 bg-emerald-50/10" : "border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700"
                                )}>
                                    <input 
                                        type="file"
                                        accept=".xlsm,.xlsx"
                                        id="import-file-input"
                                        className="hidden"
                                        onChange={e => handleImportFileChange(e.target.files[0] || null)}
                                        disabled={isImporting}
                                        required
                                    />
                                    <label htmlFor="import-file-input" className="w-full flex flex-col items-center justify-center cursor-pointer">
                                        <div className={clsx(
                                            "h-12 w-12 rounded-xl flex items-center justify-center mb-3 transition-colors",
                                            importFile ? "bg-emerald-100 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                                        )}>
                                            <Upload size={20} />
                                        </div>
                                        {importFile ? (
                                            <div className="text-center">
                                                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{importFile.name}</p>
                                                <p className="text-[10px] text-slate-400 mt-1">{(importFile.size / 1024).toFixed(1)} KB • Click to change file</p>
                                            </div>
                                        ) : (
                                            <div className="text-center">
                                                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Click to choose Excel sheet</p>
                                                <p className="text-[10px] text-slate-400 mt-1">Supports .xlsm and .xlsx files</p>
                                            </div>
                                        )}
                                    </label>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setIsImportModalOpen(false)}
                                className="btn-secondary h-10 px-6"
                                disabled={isImporting}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary h-10 px-8 shadow-lg shadow-blue-500/20 flex items-center gap-2"
                                disabled={isImporting}
                            >
                                {isImporting ? (
                                    <>
                                        <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        <span>Importing...</span>
                                    </>
                                ) : (
                                    <>
                                        <Upload size={16} />
                                        <span>{importMode === 'psp' ? 'Import Register' : 'Import Snapshot'}</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        );

        return createPortal(modalContent, document.body);
    };

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <div className="animate-slide-in flex-1 min-h-0 flex flex-col gap-6">
                <PageTitleBar 
                    title="Project Configuration" 
                    rightNode={
                        canSystemApprove() && (
                            <div className="flex gap-3">
                                <button onClick={() => openImportModal('psp')} className="btn-secondary flex items-center gap-2">
                                    <Upload size={18} /> Import PSP Register (Beta)
                                </button>
                                <button onClick={() => openImportModal('snapshot')} className="btn-secondary flex items-center gap-2">
                                    <Upload size={18} /> Import Monthly Snapshot
                                </button>
                                <button onClick={openCreateModal} className="btn-primary flex items-center gap-2">
                                    <Plus size={18} /> Add New Project
                                </button>
                            </div>
                        )
                    }
                />

                <SectionCard className="border-none shadow-xl shadow-slate-200/50 dark:shadow-none !overflow-visible flex-1 min-h-0">
                    <DataTable
                        columns={columns}
                        rows={projects}
                        rowKey="id"
                        exportFileName="Projects"
                        emptyTitle="No projects found"
                        emptyDescription="Adjust the search or filters, or add a project."
                    />
                </SectionCard>
            </div>
            {renderModal()}
            {renderImportModal()}
        </div>
    );
};

export default ProjectConfigurationPage;
