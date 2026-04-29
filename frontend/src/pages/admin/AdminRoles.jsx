import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../../components/common/SectionCard';
import { Shield, Plus, Edit2, Trash2, X, Check, Lock } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import clsx from 'clsx';

const AdminRoles = () => {
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState(null);
    const [formData, setFormData] = useState({ name: '', permissions: {} });
    const { pushToast } = useToast();

    // Default modules for permissions
    const modules = ['dashboard', 'projects', 'users', 'departments', 'roles', 'audit_logs'];

    useEffect(() => {
        fetchRoles();
    }, []);

    const fetchRoles = async () => {
        try {
            const res = await axios.get('/api/roles/');
            setRoles(res.data);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch roles", err);
            setLoading(false);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            if (editingRole) {
                await axios.patch(`/api/roles/${editingRole.id}/`, formData);
                pushToast({ type: 'success', title: 'Updated', message: 'Role permissions saved.' });
            } else {
                await axios.post('/api/roles/', formData);
                pushToast({ type: 'success', title: 'Created', message: 'New security role initialized.' });
            }
            setIsModalOpen(false);
            fetchRoles();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to save role.' });
        }
    };

    const togglePermission = (module, type) => {
        const current = formData.permissions[module] || { view: false, edit: false };
        setFormData({
            ...formData,
            permissions: {
                ...formData.permissions,
                [module]: {
                    ...current,
                    [type]: !current[type]
                }
            }
        });
    };

    return (
        <div className="space-y-6 animate-slide-in">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-bold text-slate-900">Security Roles</h3>
                <button 
                    onClick={() => {
                        setEditingRole(null);
                        setFormData({ name: '', permissions: {} });
                        setIsModalOpen(true);
                    }}
                    className="btn-primary flex items-center gap-2"
                >
                    <Plus size={18} /> Define Role
                </button>
            </div>

            <div className="max-h-[400px] overflow-y-auto overflow-x-auto border border-slate-200 rounded-md bg-white shadow-sm">
                <table className="w-full text-left text-xs border-separate border-spacing-0">
                    <thead>
                        <tr className="bg-slate-50 text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                            <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100 pl-5 w-1/4">Role Name</th>
                            <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100 w-2/3">Permissions Matrix</th>
                            <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100 text-right pr-5">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {roles.map((role, idx) => (
                            <tr key={role.id} className={`hover:bg-slate-50/80 transition-colors group ${idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}`}>
                                <td className="py-1.5 px-3 pl-5 font-bold text-slate-900">
                                    <div className="flex items-center gap-2">
                                        <div className="p-1.5 bg-blue-50 text-blue-600 rounded-md">
                                            <Shield size={14} />
                                        </div>
                                        {role.name}
                                    </div>
                                </td>
                                <td className="py-1.5 px-3">
                                    <div className="flex flex-wrap gap-1.5">
                                        {modules.map(mod => {
                                            const perms = role.permissions?.[mod] || { view: false, edit: false };
                                            if (!perms.view && !perms.edit) return null;
                                            return (
                                                <div key={mod} className="flex items-center gap-1.5 px-1.5 py-0.5 bg-slate-50/50 rounded border border-slate-100">
                                                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tight">{mod.replace('_', ' ')}</span>
                                                    <div className="flex gap-1">
                                                        {perms.view && <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1 rounded-sm border border-blue-100">View</span>}
                                                        {perms.edit && <span className="text-[8px] font-black text-indigo-600 bg-indigo-50 px-1 rounded-sm border border-indigo-100">Edit</span>}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </td>
                                <td className="py-1.5 px-3 text-right pr-5">
                                    <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button 
                                            onClick={() => {
                                                setEditingRole(role);
                                                setFormData({ name: role.name, permissions: role.permissions || {} });
                                                setIsModalOpen(true);
                                            }}
                                            className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition"
                                        >
                                            <Edit2 size={14} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
                    <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">{editingRole ? 'Refine Role' : 'New Security Role'}</h2>
                                <p className="text-xs text-slate-500 mt-1">Configure modular access control and functional permissions</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-white rounded-xl transition shadow-sm"><X size={20} /></button>
                        </div>
                        <form onSubmit={handleSave} className="p-8 overflow-y-auto space-y-8">
                            <div>
                                <label className="field-label">Role Identifier</label>
                                <input 
                                    className="field-input" 
                                    value={formData.name}
                                    onChange={e => setFormData({...formData, name: e.target.value})}
                                    required
                                    placeholder="e.g. Risk Analyst, Regional Head"
                                />
                            </div>

                            <div className="space-y-4">
                                <label className="field-label flex items-center gap-2"><Lock size={14} /> Modular Permissions Matrix</label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {modules.map(mod => {
                                        const perms = formData.permissions[mod] || { view: false, edit: false };
                                        return (
                                            <div key={mod} className="p-5 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col gap-4">
                                                <h4 className="text-xs font-black uppercase tracking-widest text-slate-900">{mod.replace('_', ' ')}</h4>
                                                <div className="flex gap-4">
                                                    <label className="flex items-center gap-2 cursor-pointer group">
                                                        <input 
                                                            type="checkbox" 
                                                            className="hidden" 
                                                            checked={perms.view}
                                                            onChange={() => togglePermission(mod, 'view')}
                                                        />
                                                        <div className={clsx("h-5 w-5 rounded-lg flex items-center justify-center transition-all", perms.view ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : "bg-white border-2 border-slate-200")}>
                                                            {perms.view && <Check size={12} />}
                                                        </div>
                                                        <span className="text-xs font-bold text-slate-600">View Access</span>
                                                    </label>
                                                    <label className="flex items-center gap-2 cursor-pointer group">
                                                        <input 
                                                            type="checkbox" 
                                                            className="hidden" 
                                                            checked={perms.edit}
                                                            onChange={() => togglePermission(mod, 'edit')}
                                                        />
                                                        <div className={clsx("h-5 w-5 rounded-lg flex items-center justify-center transition-all", perms.edit ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20" : "bg-white border-2 border-slate-200")}>
                                                            {perms.edit && <Check size={12} />}
                                                        </div>
                                                        <span className="text-xs font-bold text-slate-600">Edit Access</span>
                                                    </label>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1 py-3">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 py-3 shadow-blue-600/20">Save Permissions</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminRoles;
