import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../../components/common/SectionCard';
import { Building2, Edit2, Trash2, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useUi } from '../../contexts/UiContext';
import clsx from 'clsx';

const AdminDepartments = () => {
    const { sidebarCollapsed } = useUi();
    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingDept, setEditingDept] = useState(null);
    const [formData, setFormData] = useState({ name: '', description: '' });
    const { pushToast } = useToast();

    useEffect(() => {
        fetchDepartments();
        
        const openModal = () => {
            setEditingDept(null);
            setFormData({ name: '', description: '' });
            setIsModalOpen(true);
        };
        
        window.addEventListener('open-department-modal', openModal);
        return () => window.removeEventListener('open-department-modal', openModal);
    }, []);

    const fetchDepartments = async () => {
        try {
            const res = await axios.get('/api/departments/');
            setDepartments(res.data);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch departments", err);
            setLoading(false);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            if (editingDept) {
                await axios.patch(`/api/departments/${editingDept.id}/`, formData);
                pushToast({ type: 'success', title: 'Updated', message: 'Department details refreshed.' });
            } else {
                await axios.post('/api/departments/', formData);
                pushToast({ type: 'success', title: 'Created', message: 'New department added.' });
            }
            setIsModalOpen(false);
            fetchDepartments();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to save department.' });
        }
    };

    return (
        <>
            <div className="flex-1 animate-slide-in flex flex-col min-h-0">
                <SectionCard noPadding className="flex-1 flex flex-col border border-slate-200 shadow-sm rounded-md overflow-hidden min-h-0">
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                        <div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-tight">System Access Directory</h3>
                            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-widest">Manage user provisioning and roles</p>
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto overflow-x-auto min-h-0">
                        <table className="w-full text-left text-base border-separate border-spacing-0">
                            <thead>
                                <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest text-sm">
                                    <th className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10 p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 pl-5 w-1/3">Department Name</th>
                                    <th className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10 p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 w-1/2">Description</th>
                                    <th className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10 p-2 py-1.5 border-b border-slate-100 dark:border-slate-800 text-right pr-5">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {departments.map((dept, idx) => (
                                    <tr key={dept.id} className={clsx(
                                        "hover:bg-blue-50/50 dark:hover:bg-blue-500/5 transition-colors group border-b border-slate-50 dark:border-slate-800",
                                        idx % 2 === 1 ? 'bg-slate-50/30 dark:bg-slate-800/20' : 'bg-white dark:bg-slate-900'
                                    )}>
                                        <td className="py-2.5 px-3 pl-5 font-bold text-slate-900 dark:text-slate-100">
                                            <div className="flex items-center gap-2">
                                                <div className="p-1.5 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-md">
                                                    <Building2 size={14} />
                                                </div>
                                                {dept.name}
                                            </div>
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 font-medium">
                                            {dept.description || 'Enterprise Operational Unit'}
                                        </td>
                                        <td className="py-1.5 px-3 text-right pr-5">
                                            <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button 
                                                    onClick={() => {
                                                        setEditingDept(dept);
                                                        setFormData({ name: dept.name, description: dept.description });
                                                        setIsModalOpen(true);
                                                    }}
                                                    className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition"
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                                <button className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-sm transition">
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </SectionCard>
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
                    <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-slide-in flex flex-col max-h-[90vh]">
                        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white uppercase tracking-tight">{editingDept ? 'Refine Department' : 'New Department'}</h2>
                                <p className="text-[12px] font-semibold text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-widest">Configure departmental mapping and descriptions</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-5">
                            <div className="space-y-4">
                                <div>
                                    <label className="field-label">Department Name</label>
                                    <input 
                                        className="field-input" 
                                        value={formData.name}
                                        onChange={e => setFormData({...formData, name: e.target.value})}
                                        required
                                        placeholder="e.g. Asset Management"
                                    />
                                </div>
                                <div>
                                    <label className="field-label">Brief Description</label>
                                    <textarea 
                                        className="field-input" 
                                        rows={3}
                                        value={formData.description}
                                        onChange={e => setFormData({...formData, description: e.target.value})}
                                        placeholder="Define the primary focus of this unit..."
                                    />
                                </div>
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1 py-2.5 text-sm font-bold uppercase tracking-widest">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 py-2.5 text-sm font-bold uppercase tracking-widest shadow-blue-600/20">Save Department</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
};

export default AdminDepartments;
