import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { Plus, X, Edit2, Trash2, Search, Filter, Activity, Zap, Layers, Calendar, Info } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import clsx from 'clsx';

const ProjectConfigurationPage = () => {
    const auth = useAuth();
    const canSystemApprove = auth.canSystemApprove;
    const [loading, setLoading] = useState(true);
    const [projects, setProjects] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProject, setEditingProject] = useState(null);
    const [formData, setFormData] = useState({ 
        name: '', 
        code: '', 
        stage: 'Pipeline', 
        operational_status: 'Active',
        location: '', 
        technology: 'Solar',
        generation_type: '',
        capacity_mw: '',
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
            generation_type: '',
            capacity_mw: '',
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
            generation_type: project.generation_type || '',
            capacity_mw: project.capacity_mw || '',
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

    const filteredProjects = projects.filter(p => 
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        p.code.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (loading) return <div className="p-8 space-y-4"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-64" /></div>;

    const renderModal = () => {
        if (!isModalOpen) return null;

        const modalContent = (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm animate-fade-in">
                <div 
                    className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden animate-slide-in border border-slate-200 dark:border-slate-800"
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Modal Header */}
                    <div className="px-8 py-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                                {editingProject ? 'Edit Project Configuration' : 'Add New Project Asset'}
                            </h2>
                            <p className="text-[11px] text-slate-400 mt-0.5 font-medium">Asset metadata & oversight parameters</p>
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
                                            <label className="field-label">Generation type</label>
                                            <input 
                                                className="field-input h-10" 
                                                value={formData.generation_type}
                                                onChange={e => setFormData({...formData, generation_type: e.target.value})}
                                                placeholder="e.g. Utility Scale"
                                            />
                                        </div>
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
                        <div className="px-8 py-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex justify-end gap-3">
                            <button 
                                type="button" 
                                onClick={() => setIsModalOpen(false)} 
                                className="btn-secondary h-10 px-6"
                            >
                                Cancel
                            </button>
                            <button 
                                type="submit" 
                                className="btn-primary h-10 px-8 shadow-lg shadow-emerald-500/20"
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

    return (
        <div className="space-y-6">
            <div className="animate-slide-in space-y-6">
                <PageTitleBar 
                    title="Project Configuration" 
                    subtitle="Master data management for assets, operational status, and oversight schedules"
                    rightNode={
                        canSystemApprove() && (
                            <button onClick={openCreateModal} className="btn-primary flex items-center gap-2">
                                <Plus size={18} /> Add New Project
                            </button>
                        )
                    }
                />

                <SectionCard className="border-none shadow-xl shadow-slate-200/50 dark:shadow-none overflow-hidden">
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row gap-4 justify-between items-center bg-slate-50/30 dark:bg-slate-900/30">
                        <div className="relative w-full md:w-96">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                            <input 
                                type="text"
                                placeholder="Search by name or code..."
                                className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 transition-all outline-none"
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="flex gap-2 w-full md:w-auto">
                            <div className="text-xs font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-lg flex items-center gap-2">
                                <Info size={14} /> {filteredProjects.length} Projects listed
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                            <thead>
                                <tr className="bg-slate-50/50 dark:bg-slate-900/50 text-slate-500 font-bold text-[11px]">
                                    <th className="p-4 border-b border-slate-100 dark:border-slate-800 pl-6">Project details</th>
                                    <th className="p-4 border-b border-slate-100 dark:border-slate-800">Current stage</th>
                                    <th className="p-4 border-b border-slate-100 dark:border-slate-800">Op. status</th>
                                    <th className="p-4 border-b border-slate-100 dark:border-slate-800">Tech & type</th>
                                    <th className="p-4 border-b border-slate-100 dark:border-slate-800">Oversight dates</th>
                                    <th className="p-4 border-b border-slate-100 dark:border-slate-800 text-right pr-6">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                                {filteredProjects.map((project, idx) => (
                                    <tr 
                                        key={project.id} 
                                        className="hover:bg-blue-50/30 dark:hover:bg-blue-500/5 transition-colors even:bg-slate-50/50 dark:even:bg-slate-800/20 group"
                                    >
                                        <td className="p-4 pl-6">
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 border border-emerald-100 dark:border-emerald-500/20 font-bold">
                                                    {project.code.substring(0, 2)}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-900 dark:text-slate-100">{project.name}</p>
                                                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">{project.code} • {project.location || 'No Location'}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <span className={clsx(
                                                "px-2.5 py-1 rounded-full text-[10px] font-bold border flex items-center gap-1.5 w-fit",
                                                project.stage === 'Operational' ? 'bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20' :
                                                project.stage === 'Under Construction' ? 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20' :
                                                'bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20'
                                            )}>
                                                <Activity size={10} />
                                                {project.stage}
                                            </span>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
                                                <div className={clsx("h-1.5 w-1.5 rounded-full", project.operational_status === 'Active' ? 'bg-emerald-500' : 'bg-slate-300')} />
                                                {project.operational_status || 'N/A'}
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-bold">
                                                    <Zap size={12} className="text-amber-500" />
                                                    {project.technology || 'Solar'}
                                                </div>
                                                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                                    <Layers size={12} />
                                                    {project.generation_type || 'Commercial Utility'}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <Calendar size={12} className="text-slate-400" />
                                                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                                        Next Review: {project.next_review_date ? new Date(project.next_review_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'TBD'}
                                                    </span>
                                                </div>
                                                <div className="pl-5 text-[10px] text-slate-500">
                                                    Assessment: {project.assessment_date ? new Date(project.assessment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Pending'}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4 text-right pr-6">
                                            <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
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
                                        </td>
                                    </tr>
                                ))}
                                {filteredProjects.length === 0 && (
                                    <tr>
                                        <td colSpan="6" className="p-12 text-center text-slate-500 italic bg-slate-50/20">
                                            No projects found matching your search.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </SectionCard>
            </div>
            {renderModal()}
        </div>
    );
};

export default ProjectConfigurationPage;
