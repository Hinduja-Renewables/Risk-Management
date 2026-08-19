import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../../components/common/SectionCard';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import DataTable from '../../components/common/DataTable';
import { Building2, Edit2, Trash2, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useUi } from '../../contexts/UiContext';
import { useLiveRefresh } from '../../contexts/RealtimeContext';

const AdminDepartments = () => {
    const { sidebarCollapsed } = useUi();
    const [departments, setDepartments] = useState([]);
    const [profiles, setProfiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingDept, setEditingDept] = useState(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [deptToDelete, setDeptToDelete] = useState(null);
    const [formData, setFormData] = useState({ name: '', description: '', head: '' });
    const { pushToast } = useToast();

    useEffect(() => {
        fetchDepartments();
        fetchProfiles();

        const openModal = () => {
            setEditingDept(null);
            setFormData({ name: '', description: '', head: '' });
            setIsModalOpen(true);
        };

        window.addEventListener('open-department-modal', openModal);
        return () => window.removeEventListener('open-department-modal', openModal);
    }, []);

    useLiveRefresh('admin', () => {
        fetchDepartments();
        fetchProfiles();
    });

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

    const fetchProfiles = async () => {
        try {
            const res = await axios.get('/api/profiles/');
            setProfiles(res.data);
        } catch (err) {
            console.error("Failed to fetch users", err);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            const payload = { ...formData, head: formData.head || null };
            if (editingDept) {
                await axios.patch(`/api/departments/${editingDept.id}/`, payload);
                pushToast({ type: 'success', title: 'Updated', message: 'Department details refreshed.' });
            } else {
                await axios.post('/api/departments/', payload);
                pushToast({ type: 'success', title: 'Created', message: 'New department added.' });
            }
            setIsModalOpen(false);
            fetchDepartments();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to save department.' });
        }
    };

    const handleDelete = async () => {
        if (!deptToDelete) return;
        try {
            await axios.delete(`/api/departments/${deptToDelete.id}/`);
            pushToast({ type: 'success', title: 'Deleted', message: 'Department removed successfully.' });
            setIsDeleteDialogOpen(false);
            setDeptToDelete(null);
            fetchDepartments();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to delete department. It may be in use.' });
        }
    };

    const columns = [
        {
            key: 'name',
            label: 'Department name',
            render: (val) => (
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    <div className="p-1.5 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-md">
                        <Building2 size={14} />
                    </div>
                    {val}
                </div>
            ),
        },
        {
            key: 'description',
            label: 'Description',
            render: (val) => <span className="text-slate-500 dark:text-slate-400">{val || 'Enterprise Operational Unit'}</span>,
        },
        {
            key: 'head_name',
            label: 'Department Head',
            render: (val) => val || <span className="italic text-slate-300 dark:text-slate-600">Not set</span>,
        },
        {
            key: 'actions',
            label: 'Actions',
            sortable: false,
            filterable: false,
            exportable: false,
            className: 'text-right',
            render: (_val, dept) => (
                <div className="flex justify-end gap-1">
                    <button
                        onClick={() => {
                            setEditingDept(dept);
                            setFormData({ name: dept.name, description: dept.description, head: dept.head || '' });
                            setIsModalOpen(true);
                        }}
                        className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition"
                    >
                        <Edit2 size={14} />
                    </button>
                    <button
                        onClick={() => {
                            setDeptToDelete(dept);
                            setIsDeleteDialogOpen(true);
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-sm transition"
                        title="Delete Department"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <>
            <div className="flex-1 animate-slide-in flex flex-col min-h-0">
                <SectionCard noPadding className="flex-1 flex flex-col border border-enterprise-line shadow-sm rounded-md overflow-hidden min-h-0">
                    <div className="flex-1 flex flex-col min-h-0 p-3">
                        <DataTable
                            columns={columns}
                            rows={departments}
                            rowKey="id"
                            loading={loading}
                            exportFileName="Departments"
                            emptyTitle="No departments yet"
                            emptyDescription="Add a department to map ownership across the register."
                        />
                    </div>
                </SectionCard>
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
                    <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-slide-in flex flex-col max-h-[90vh]">
                        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{editingDept ? 'Refine department' : 'New department'}</h2>
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">Configure departmental mapping and descriptions</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-5">
                            <div className="space-y-4">
                                <div>
                                    <label className="field-label">Department name</label>
                                    <input 
                                        className="field-input" 
                                        value={formData.name}
                                        onChange={e => setFormData({...formData, name: e.target.value})}
                                        required
                                        placeholder="e.g. Asset Management"
                                    />
                                </div>
                                <div>
                                    <label className="field-label">Brief description</label>
                                    <textarea 
                                        className="field-input" 
                                        rows={3}
                                        value={formData.description}
                                        onChange={e => setFormData({...formData, description: e.target.value})}
                                        placeholder="Define the primary focus of this unit..."
                                    />
                                </div>
                                <div>
                                    <label className="field-label">Department head</label>
                                    <select
                                        className="field-input"
                                        value={formData.head}
                                        onChange={e => setFormData({...formData, head: e.target.value})}
                                    >
                                        <option value="">No head assigned</option>
                                        {profiles
                                            .filter(p => editingDept && p.departments.includes(editingDept.id))
                                            .map(p => (
                                                <option key={p.user.id} value={p.user.id}>{p.user.first_name ? `${p.user.first_name} ${p.user.last_name}` : p.user.username}</option>
                                            ))}
                                    </select>
                                    <p className="text-[10px] text-slate-400 mt-1">Receives risk escalation emails for this department's risks.</p>
                                </div>
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1 py-2.5 text-sm font-bold">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 py-2.5 text-sm font-bold shadow-blue-600/20">Save department</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {isDeleteDialogOpen && (
                <ConfirmDialog
                    isOpen={isDeleteDialogOpen}
                    title="Delete Department"
                    message={`Are you sure you want to delete the department "${deptToDelete?.name}"? This action cannot be undone and may affect roles or user profiles assigned to this department.`}
                    confirmText="Delete Department"
                    cancelText="Cancel"
                    onConfirm={handleDelete}
                    onCancel={() => {
                        setIsDeleteDialogOpen(false);
                        setDeptToDelete(null);
                    }}
                    tone="danger"
                />
            )}
        </>
    );
};

export default AdminDepartments;
