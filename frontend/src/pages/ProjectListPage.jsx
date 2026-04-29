import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { LayoutGrid, List, MapPin, Zap, Plus, X, Edit2, ChevronRight, Activity } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import clsx from 'clsx';

const ProjectListPage = () => {
    const [loading, setLoading] = useState(true);
    const [projects, setProjects] = useState([]);
    const [viewMode, setViewMode] = useState('grid');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProject, setEditingProject] = useState(null);
    const [formData, setFormData] = useState({ name: '', code: '', stage: 'Pipeline', location: '', technology: '' });
    const { pushToast } = useToast();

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
            if (editingProject) {
                await axios.patch(`/api/projects/${editingProject.id}/`, formData);
                pushToast({ type: 'success', title: 'Updated', message: 'Project details refreshed.' });
            } else {
                await axios.post('/api/projects/', formData);
                pushToast({ type: 'success', title: 'Success', message: 'New project initialized.' });
            }
            setIsModalOpen(false);
            setEditingProject(null);
            setFormData({ name: '', code: '', stage: 'Pipeline', location: '', technology: '' });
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
            technology: project.technology
        });
        setIsModalOpen(true);
    };

    const openCreateModal = () => {
        setEditingProject(null);
        setFormData({ name: '', code: '', stage: 'Pipeline', location: '', technology: '' });
        setIsModalOpen(true);
    };

    if (loading) return <div className="p-8 space-y-4"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-64" /></div>;

    return (
        <div className="space-y-8 animate-slide-in">
            <PageTitleBar 
                title="Project Portfolio" 
                subtitle="Manage and monitor risk profiles across the entire asset portfolio"
                rightNode={
                    <div className="flex items-center gap-4">
                        <div className="flex bg-slate-100 p-1 rounded-md shadow-inner">
                            <button 
                                onClick={() => setViewMode('grid')}
                                className={clsx("p-2 rounded-sm transition-all", viewMode === 'grid' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                            >
                                <LayoutGrid size={18} />
                            </button>
                            <button 
                                onClick={() => setViewMode('list')}
                                className={clsx("p-2 rounded-sm transition-all", viewMode === 'list' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                            >
                                <List size={18} />
                            </button>
                        </div>
                        <button onClick={openCreateModal} className="btn-primary flex items-center gap-2">
                            <Plus size={18} /> Add Project
                        </button>
                    </div>
                }
            />

            {viewMode === 'grid' ? (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {projects.map(project => (
                        <div key={project.id} className="group relative bg-white rounded-md border border-slate-200 p-6 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                            <div className="flex justify-between items-start mb-6">
                                <span className={clsx(
                                    "px-2 py-0.5 rounded-sm text-[9px] font-black uppercase tracking-wider",
                                    project.stage === 'Operational' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' :
                                    project.stage === 'Under Construction' ? 'bg-amber-50 text-amber-600 border border-amber-100' :
                                    'bg-blue-50 text-blue-600 border border-blue-100'
                                )}>
                                    {project.stage}
                                </span>
                                <div className="flex gap-1">
                                    <button 
                                        onClick={() => openEditModal(project)}
                                        className="p-1.5 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition opacity-0 group-hover:opacity-100"
                                    >
                                        <Edit2 size={14} />
                                    </button>
                                </div>
                            </div>

                            <Link to={`/projects/${project.id}/risks`} className="block">
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.1em] mb-1">{project.code}</p>
                                <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition truncate mb-3">
                                    {project.name}
                                </h3>

                                <div className="space-y-2 mb-4">
                                    <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                                        <div className="p-1 bg-slate-50 rounded-sm"><MapPin size={12} className="text-slate-400" /></div>
                                        <span className="truncate">{project.location || 'Location Pending'}</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                                        <div className="p-1 bg-slate-50 rounded-sm"><Zap size={12} className="text-slate-400" /></div>
                                        <span className="truncate">{project.technology || 'Technology N/A'}</span>
                                    </div>
                                </div>

                                <div className="pt-3 border-t border-slate-100 flex justify-between items-center group/btn">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 group-hover:text-blue-600 transition">Analyze Risks</span>
                                    <div className="h-6 w-6 rounded-sm bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-blue-600 group-hover:text-white transition-all duration-300 group-hover:translate-x-0.5">
                                        <ChevronRight size={14} />
                                    </div>
                                </div>
                            </Link>
                        </div>
                    ))}
                </div>
            ) : (
                <SectionCard className="border-none shadow-xl shadow-slate-200/50 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="bg-slate-50/50 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                                    <th className="p-2 py-1.5 border-b border-slate-100 pl-5">Project Code</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100">Project Name</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100">Stage</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100">Location</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100">Technology</th>
                                    <th className="p-2 py-1.5 border-b border-slate-100 text-right pr-5">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {projects.map(project => (
                                    <tr key={project.id} className="hover:bg-slate-50/80 even:bg-slate-50 transition group">
                                        <td className="py-1.5 px-3 pl-5 font-mono font-bold text-blue-600">{project.code}</td>
                                        <td className="py-1.5 px-3 font-bold text-slate-900 text-sm">{project.name}</td>
                                        <td className="py-1.5 px-3">
                                            <span className={clsx(
                                                "px-2 py-0.5 rounded-sm text-[9px] font-black uppercase tracking-wider border",
                                                project.stage === 'Operational' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' :
                                                project.stage === 'Under Construction' ? 'bg-amber-50 text-amber-600 border-amber-100' :
                                                'bg-blue-50 text-blue-600 border-blue-100'
                                            )}>
                                                {project.stage}
                                            </span>
                                        </td>
                                        <td className="py-1.5 px-3 text-slate-500 font-medium">{project.location}</td>
                                        <td className="py-1.5 px-3 text-slate-500 font-medium">{project.technology}</td>
                                        <td className="py-1.5 px-3 text-right pr-5">
                                            <div className="flex justify-end gap-2">
                                                <Link 
                                                    to={`/projects/${project.id}/risks`}
                                                    className="px-3 py-1 bg-blue-50 text-blue-600 rounded-md font-bold hover:bg-blue-600 hover:text-white transition-all duration-300 text-xs"
                                                >
                                                    Open Dashboard
                                                </Link>
                                                <button onClick={() => openEditModal(project)} className="p-1 text-slate-300 hover:text-blue-600 transition">
                                                    <Edit2 size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </SectionCard>
            )}

            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="w-full max-w-md bg-white rounded-md shadow-xl overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">{editingProject ? 'Refine Project' : 'Initiate Project'}</h2>
                                <p className="text-xs text-slate-500 mt-1">Configure asset details and tracking parameters</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-white rounded-sm transition shadow-sm"><X size={18} /></button>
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
                            </div>
                            <div className="flex gap-3 pt-4">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1 py-3">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 py-3 shadow-blue-600/20">{editingProject ? 'Update Project' : 'Create Project'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ProjectListPage;
