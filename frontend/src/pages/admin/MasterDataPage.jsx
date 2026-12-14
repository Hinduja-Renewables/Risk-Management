import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import PageTitleBar from '../../components/common/PageTitleBar';
import DataTable from '../../components/common/DataTable';
import Modal from '../../components/common/Modal';
import { Database, Plus, Edit2, Trash2, AlertCircle } from 'lucide-react';
import { useLiveRefresh } from '../../contexts/RealtimeContext';
import { useForm } from 'react-hook-form';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

const PspBadge = () => (
    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">PSP</span>
);

const MasterDataPage = () => {
    const { canSystemApprove } = useAuth();
    const { pushToast } = useToast();
    const [risks, setRisks] = useState([]);
    const [categories, setCategories] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingRisk, setEditingRisk] = useState(null);
    const [newCategory, setNewCategory] = useState(null); // null = hidden, string = input open

    const { register, handleSubmit, reset, setValue, formState: { errors } } = useForm();

    const addCategory = async () => {
        const name = (newCategory || '').trim();
        if (!name) return;
        try {
            const { data } = await axios.post('/api/risk-categories/', {
                name,
                display_order: Math.max(0, ...categories.map(c => c.display_order || 0)) + 1,
            });
            setCategories(prev => [...prev, data]);
            setValue('category_id', String(data.id), { shouldValidate: true });
            setNewCategory(null);
            pushToast({ type: 'success', title: 'Success', message: `Category "${data.name}" created` });
        } catch (err) {
            const msg = err.response?.data?.name?.[0] || err.response?.data?.detail || 'Failed to create category';
            pushToast({ type: 'error', title: 'Error', message: msg });
        }
    };

    const fetchData = useCallback(async (silent = false) => {
        try {
            if (!silent) setLoading(true);
            const [risksRes, catsRes, deptsRes, projsRes] = await Promise.all([
                axios.get('/api/risks/master_list/'),
                axios.get('/api/risk-categories/'),
                axios.get('/api/departments/'),
                axios.get('/api/projects/')
            ]);
            setRisks(risksRes.data);
            setCategories(catsRes.data);
            setDepartments(deptsRes.data);
            setProjects(projsRes.data);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: "Failed to load master data" });
        } finally {
            setLoading(false);
        }
    }, [pushToast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    useLiveRefresh(['master-data', 'risks', 'admin'], () => fetchData(true));

    const openAddModal = () => {
        setEditingRisk(null);
        setNewCategory(null);
        reset({
            category_id: '',
            sub_risk_name: '',
            description: '',
            owner: ''
        });
        setIsModalOpen(true);
    };

    const openEditModal = (risk) => {
        setEditingRisk(risk);
        reset({
            sub_risk: risk.sub_risk,
            description: risk.description,
            owner: risk.owner?.id || risk.owner || '',
        });
        setIsModalOpen(true);
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Are you sure you want to delete this risk from ALL projects?")) return;
        try {
            await axios.delete(`/api/risks/${id}/?apply_to_all_projects=true`);
            pushToast({ type: 'success', title: 'Success', message: "Risk deleted successfully from all projects" });
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: "Failed to delete risk" });
        }
    };

    const onSubmit = async (data) => {
        try {
            if (editingRisk) {
                // UPDATE
                // We patch the existing risk, which triggers sync_superuser_risk_across_projects
                await axios.patch(`/api/risks/${editingRisk.id}/`, { ...data, apply_to_all_projects: true });
                pushToast({ type: 'success', title: 'Success', message: "Risk updated across all projects" });
            } else {
                // CREATE
                // Needs a project to anchor the creation. We pick the first available project.
                if (projects.length === 0) {
                    pushToast({ type: 'error', title: 'Error', message: "You need at least one project in the system to create a risk." });
                    return;
                }
                const payload = {
                    ...data,
                    apply_to_all_projects: true,
                    project: projects[0].id,
                    likelihood: 1, // Default required fields
                    impact: 1,
                    weightage: 1.0,
                };
                await axios.post('/api/risks/', payload);
                pushToast({ type: 'success', title: 'Success', message: "New risk created and synced across projects" });
            }
            setIsModalOpen(false);
            fetchData();
        } catch (err) {
            pushToast({ 
                type: 'error', 
                title: 'Error', 
                message: err.response?.data?.detail || "Failed to save risk" 
            });
        }
    };

    const pspOnlyNames = new Set(categories.filter(c => c.psp_only).map(c => c.name));

    const columns = [
        {
            key: 'category_name',
            label: 'Category',
            render: (val, row) => (
                <div className="flex items-center gap-2">
                    <div 
                        className="w-3 h-3 rounded-full" 
                        style={{ backgroundColor: row.category_color || '#ccc' }} 
                    />
                    <span className="font-medium text-slate-700 dark:text-slate-200">{val}</span>
                    {pspOnlyNames.has(val) && <PspBadge />}
                </div>
            )
        },
        {
            key: 'sub_risk_details',
            label: 'Sub Risk',
            filter: (val, query) => (val?.name || '').toLowerCase().includes(query.toLowerCase()),
            render: (val) => <span className="font-bold">{val?.name}</span>
        },
        {
            key: 'description',
            label: 'Description',
            render: (val) => <div className="max-w-xs truncate" title={val}>{val}</div>
        },
        {
            key: 'owner_name',
            label: 'Owner (Department)',
        },
        {
            key: 'actions',
            label: 'Actions',
            render: (_, row) => (
                <div className="flex gap-2">
                    <button 
                        onClick={() => openEditModal(row)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded"
                        title="Edit Risk"
                    >
                        <Edit2 size={16} />
                    </button>
                    <button 
                        onClick={() => handleDelete(row.id)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded"
                        title="Delete Risk"
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            )
        }
    ];

    if (!canSystemApprove()) {
        return (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center">
                <AlertCircle size={48} className="text-rose-500 mb-4" />
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Access Denied</h2>
                <p className="text-slate-500 dark:text-slate-400">You do not have permission to view master data.</p>
            </div>
        );
    }

    return (
        <div className="w-full flex-1 min-h-0 flex flex-col space-y-3">
            <PageTitleBar 
                title="Risk Master Data" 
            />

            <div className="flex justify-between items-center bg-white dark:bg-slate-900 py-2 px-4 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm shrink-0">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <Database size={16} className="text-emerald-600" />
                    <span className="font-medium text-xs">Central repository of risks. Changes here affect all projects.</span>
                </div>
                <button 
                    onClick={openAddModal}
                    className="btn-primary h-8 px-3.5 text-xs font-bold"
                >
                    <Plus size={14} /> Add new risk
                </button>
            </div>

            <div className="flex-1 min-h-0 p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-visible flex flex-col">
                {loading ? (
                    <div className="flex-1 flex items-center justify-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
                    </div>
                ) : (
                    <DataTable 
                        columns={columns} 
                        rows={risks} 
                        rowKey="id"
                        emptyTitle="No master risks found"
                        emptyDescription="Click 'Add new risk' to create one."
                    />
                )}
            </div>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingRisk ? "Edit Master Risk" : "Add New Master Risk"}
            >
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    {!editingRisk && (
                        <>
                            <div>
                                <label className="block text-sm font-bold mb-1">Category *</label>
                                <select 
                                    {...register('category_id', { required: "Category is required" })}
                                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm outline-none"
                                >
                                    <option value="">Select Category</option>
                                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}{c.psp_only ? ' (PSP)' : ''}</option>)}
                                </select>
                                {errors.category_id && <p className="text-xs text-rose-500 mt-1">{errors.category_id.message}</p>}
                                {newCategory === null ? (
                                    <button type="button" onClick={() => setNewCategory('')} className="text-xs font-bold text-emerald-600 hover:underline mt-1.5 inline-flex items-center gap-1">
                                        <Plus size={12} /> Add new category
                                    </button>
                                ) : (
                                    <div className="flex gap-2 mt-2">
                                        <input
                                            autoFocus
                                            value={newCategory}
                                            maxLength={255}
                                            onChange={(e) => setNewCategory(e.target.value)}
                                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategory(); } }}
                                            placeholder="New category name"
                                            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-sm outline-none"
                                        />
                                        <button type="button" onClick={addCategory} className="btn-primary px-3 text-xs font-bold">Add</button>
                                        <button type="button" onClick={() => setNewCategory(null)} className="px-3 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">Cancel</button>
                                    </div>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-bold mb-1">Sub Risk Name *</label>
                                <input 
                                    {...register('sub_risk_name', { required: "Sub Risk Name is required" })}
                                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm outline-none"
                                    placeholder="e.g. New Regulation Impact"
                                />
                                {errors.sub_risk_name && <p className="text-xs text-rose-500 mt-1">{errors.sub_risk_name.message}</p>}
                            </div>
                        </>
                    )}

                    {editingRisk && (
                        <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700">
                            <p className="text-xs text-slate-500 font-bold mb-1">Editing Sub Risk</p>
                            <p className="text-sm font-bold">{editingRisk.sub_risk_details?.name}</p>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-bold mb-1">Description *</label>
                        <textarea 
                            {...register('description', { required: "Description is required" })}
                            rows={3}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm outline-none"
                            placeholder="Default description..."
                        />
                        {errors.description && <p className="text-xs text-rose-500 mt-1">{errors.description.message}</p>}
                    </div>

                    <div>
                        <label className="block text-sm font-bold mb-1">Owner (Department) *</label>
                        <select 
                            {...register('owner', { required: "Owner is required" })}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm outline-none"
                        >
                            <option value="">Select Department</option>
                            {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </select>
                        {errors.owner && <p className="text-xs text-rose-500 mt-1">{errors.owner.message}</p>}
                    </div>

                    <div className="flex justify-end gap-2 pt-4">
                        <button 
                            type="button" 
                            onClick={() => setIsModalOpen(false)}
                            className="px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                        >
                            Cancel
                        </button>
                        <button 
                            type="submit"
                            className="btn-primary px-4 py-2 text-sm font-bold"
                        >
                            {editingRisk ? 'Save Changes' : 'Create Risk'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

export default MasterDataPage;