import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../../components/common/SectionCard';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { Shield, Plus, Edit2, Trash2, X, Check, Lock } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useUi } from '../../contexts/UiContext';
import clsx from 'clsx';

const AdminRoles = () => {
    const { sidebarCollapsed } = useUi();
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [roleToDelete, setRoleToDelete] = useState(null);
    const [formData, setFormData] = useState({ name: '', permissions: {} });
    const { pushToast } = useToast();

    // New permission matrix modules
    const standardModules = [
        { id: 'dashboard', label: 'Dashboard', noEdit: true },
        { id: 'projects', label: 'Projects' },
        { id: 'enterprise_risk', label: 'Enterprise Risks' },
        { id: 'system_settings', label: 'System Settings' },
        { id: 'audit_logs', label: 'Audit Logs', noEdit: true },
    ];

    useEffect(() => {
        fetchRoles();
        
        const openModal = () => {
            setEditingRole(null);
            setFormData({ name: '', permissions: {} });
            setIsModalOpen(true);
        };
        
        window.addEventListener('open-role-modal', openModal);
        return () => window.removeEventListener('open-role-modal', openModal);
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

    const handleDelete = async () => {
        if (!roleToDelete) return;
        try {
            await axios.delete(`/api/roles/${roleToDelete.id}/`);
            pushToast({ type: 'success', title: 'Deleted', message: 'Security role removed successfully.' });
            setIsDeleteDialogOpen(false);
            setRoleToDelete(null);
            fetchRoles();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to delete role. It may be in use.' });
        }
    };

    const togglePermission = (module, type) => {
        const current = formData.permissions[module] || { view: false, edit: false };
        const newTypeVal = !current[type];
        
        let newPerms = {
            ...current,
            [type]: newTypeVal
        };

        // If edit is being enabled, automatically enable view
        if (type === 'edit' && newTypeVal === true) {
            newPerms.view = true;
        }

        setFormData({
            ...formData,
            permissions: {
                ...formData.permissions,
                [module]: newPerms
            }
        });
    };

    const setRisksPermission = (level) => {
        setFormData({
            ...formData,
            permissions: {
                ...formData.permissions,
                risks: level  // "all" | "all_view" | "department" | "department_view" | "none"
            }
        });
    };

    const setSystemApprovalsPermission = (enabled) => {
        setFormData({
            ...formData,
            permissions: {
                ...formData.permissions,
                system_approvals: enabled
            }
        });
    };

    const setProjectApprovalsPermission = (enabled) => {
        setFormData({
            ...formData,
            permissions: {
                ...formData.permissions,
                risk_approvals: {
                    view: enabled,
                    edit: enabled,
                    project: enabled
                }
            }
        });
    };

    const getRisksDisplayBadge = (perms) => {
        const risksPerm = perms?.risks;
        if (risksPerm === 'all') return { label: 'All', color: 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-100 dark:border-indigo-500/20' };
        if (risksPerm === 'all_view') return { label: 'All View', color: 'bg-cyan-50 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-100 dark:border-cyan-500/20' };
        if (risksPerm === 'department') return { label: 'Dept', color: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-100 dark:border-amber-500/20' };
        if (risksPerm === 'department_view') return { label: 'Dept View', color: 'bg-cyan-50 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-100 dark:border-cyan-500/20' };
        if (risksPerm === 'all_edit_own') return { label: 'All View / Own Edit', color: 'bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-100 dark:border-teal-500/20' };
        return null;
    };

    const getApprovalsDisplayBadges = (perms) => {
        const badges = [];
        if (perms?.system_approvals) {
            badges.push({ label: 'System Approvals', color: 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-100 dark:border-rose-500/20' });
        }
        const riskApprovals = perms?.risk_approvals;
        const projectEnabled =
            (typeof riskApprovals === 'object' && riskApprovals !== null)
                ? (riskApprovals.project || riskApprovals.view || riskApprovals.edit)
                : Boolean(riskApprovals);
        if (projectEnabled) {
            badges.push({ label: 'Project Approvals', color: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/20' });
        }
        return badges;
    };

    return (
        <>
            <div className="flex-1 animate-slide-in flex flex-col min-h-0">
                <SectionCard noPadding className="flex-1 flex flex-col border border-slate-200 shadow-sm rounded-md overflow-hidden min-h-0">
                    <div className="flex-1 overflow-y-auto overflow-x-auto min-h-0">
                        <table className="w-full text-left border-separate border-spacing-0">
                            <thead>
                                <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 font-bold text-xs tracking-tight">
                                    <th className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10 p-3 border-b border-slate-100 dark:border-slate-800 pl-5 w-1/4">Role name</th>
                                    <th className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10 p-3 border-b border-slate-100 dark:border-slate-800 w-2/3">Permissions matrix</th>
                                    <th className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10 p-3 border-b border-slate-100 dark:border-slate-800 text-right pr-5">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {roles.map((role, idx) => (
                                    <tr key={role.id} className={clsx(
                                        "hover:bg-blue-50/50 dark:hover:bg-blue-500/5 transition-colors group border-b border-slate-50 dark:border-slate-800",
                                        idx % 2 === 1 ? 'bg-slate-50/30 dark:bg-slate-800/20' : 'bg-white dark:bg-slate-900'
                                    )}>
                                        <td className="py-2 px-3 pl-5 font-normal text-slate-700 dark:text-slate-200">
                                            <div className="flex items-center gap-2">
                                                <div className="p-1.5 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-md">
                                                    <Shield size={14} />
                                                </div>
                                                {role.name}
                                            </div>
                                        </td>
                                        <td className="py-2 px-3">
                                            <div className="flex flex-wrap gap-1.5">
                                                {/* Standard modules */}
                                                {standardModules.map(mod => {
                                                    const perms = role.permissions?.[mod.id] || { view: false, edit: false };
                                                    if (!perms.view && !perms.edit) return null;
                                                    return (
                                                        <div key={mod.id} className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-50/50 dark:bg-slate-800/50 rounded border border-slate-100 dark:border-slate-800">
                                                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{mod.label}</span>
                                                            <div className="flex gap-1">
                                                                {perms.view && <span className="badge text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/20">View</span>}
                                                                {perms.edit && <span className="badge text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20">Edit</span>}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                                {/* Risks module */}
                                                {(() => {
                                                    const badge = getRisksDisplayBadge(role.permissions);
                                                    const approvalBadges = getApprovalsDisplayBadges(role.permissions);
                                                    if (!badge && approvalBadges.length === 0) return null;
                                                    return (
                                                        <div className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-50/50 dark:bg-slate-800/50 rounded border border-slate-100 dark:border-slate-800">
                                                            {badge && <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Risks</span>}
                                                            {badge && <span className={clsx("badge border", badge.color)}>{badge.label}</span>}
                                                            {approvalBadges.map((approvalBadge) => (
                                                                <span key={approvalBadge.label} className={clsx("badge border", approvalBadge.color)}>{approvalBadge.label}</span>
                                                            ))}
                                                        </div>
                                                    );
                                                })()}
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
                                                    title="Edit Role"
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                                <button 
                                                    onClick={() => {
                                                        setRoleToDelete(role);
                                                        setIsDeleteDialogOpen(true);
                                                    }}
                                                    className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-sm transition"
                                                    title="Delete Role"
                                                >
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
                    <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-200 dark:border-slate-800 animate-slide-in">
                        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                             <div>
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{editingRole ? 'Refine role' : 'New security role'}</h2>
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">Configure modular access control and functional permissions</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-6">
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
                                <label className="field-label flex items-center gap-2"><Lock size={14} /> Modular permissions matrix</label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {/* Standard modules: View / Edit */}
                                    {standardModules.map(mod => {
                                        const perms = formData.permissions[mod.id] || { view: false, edit: false };
                                        return (
                                            <div key={mod.id} className="p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-col gap-4">
                                                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{mod.label}</h4>
                                                <div className="flex gap-4">
                                                    <label className="flex items-center gap-2 cursor-pointer group">
                                                        <input 
                                                            type="checkbox" 
                                                            className="hidden" 
                                                            checked={perms.view}
                                                            onChange={() => togglePermission(mod.id, 'view')}
                                                        />
                                                        <div className={clsx("h-5 w-5 rounded-lg flex items-center justify-center transition-all", perms.view ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : "bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700")}>
                                                            {perms.view && <Check size={12} />}
                                                        </div>
                                                        <span className="text-sm font-bold text-slate-600 dark:text-slate-400">View Access</span>
                                                    </label>
                                                    {!mod.noEdit && (
                                                        <label className="flex items-center gap-2 cursor-pointer group">
                                                            <input 
                                                                type="checkbox" 
                                                                className="hidden" 
                                                                checked={perms.edit}
                                                                onChange={() => togglePermission(mod.id, 'edit')}
                                                            />
                                                            <div className={clsx("h-5 w-5 rounded-lg flex items-center justify-center transition-all", perms.edit ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20" : "bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700")}>
                                                                {perms.edit && <Check size={12} />}
                                                            </div>
                                                            <span className="text-sm font-bold text-slate-600 dark:text-slate-400">Edit Access</span>
                                                        </label>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {/* Risks module: Department-level / All */}
                                    <div className="p-5 bg-gradient-to-br from-amber-50/80 to-orange-50/40 dark:from-amber-500/5 dark:to-orange-500/5 rounded-2xl border border-amber-200/60 dark:border-amber-500/20 flex flex-col gap-4 md:col-span-2">
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Risks</h4>
                                            <span className="inline-flex items-center rounded-sm border border-amber-200 bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold leading-none text-amber-600 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400">Special</span>
                                        </div>
                                        <div className="flex gap-3">
                                            {[
                                                { value: 'none', label: 'No Access', color: 'slate' },
                                                { value: 'department', label: 'Department Level', color: 'amber' },
                                                { value: 'all_edit_own', label: 'View All, Edit Own Dept', color: 'teal' },
                                                { value: 'all', label: 'All Risks', color: 'indigo' },
                                            ].map(opt => {
                                                const currentRiskPerm = formData.permissions.risks || 'none';
                                                const isActive =
                                                    (opt.value === 'department' && (currentRiskPerm === 'department' || currentRiskPerm === 'department_view')) ||
                                                    (opt.value === 'all' && (currentRiskPerm === 'all' || currentRiskPerm === 'all_view')) ||
                                                    (opt.value !== 'department' && opt.value !== 'all' && currentRiskPerm === opt.value);
                                                const colors = {
                                                    slate: isActive ? 'bg-slate-600 text-white shadow-lg shadow-slate-600/20 border-slate-600' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300',
                                                    amber: isActive ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/20 border-amber-600' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-amber-300',
                                                    teal: isActive ? 'bg-teal-600 text-white shadow-lg shadow-teal-600/20 border-teal-600' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-teal-300',
                                                    indigo: isActive ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 border-indigo-600' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-300',
                                                };
                                                return (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() => {
                                                            if (opt.value === 'department') {
                                                                setRisksPermission(currentRiskPerm === 'department_view' ? 'department_view' : 'department');
                                                            } else if (opt.value === 'all') {
                                                                setRisksPermission(currentRiskPerm === 'all_view' ? 'all_view' : 'all');
                                                            } else {
                                                                setRisksPermission(opt.value);
                                                            }
                                                        }}
                                                        className={clsx(
                                                            "flex-1 p-3 rounded-xl border-2 transition-all duration-200 text-left",
                                                            colors[opt.color]
                                                        )}
                                                    >
                                                        <div className={clsx("text-xs font-bold tracking-tight", isActive ? 'text-white' : 'text-slate-700 dark:text-slate-300')}>
                                                            {opt.label}
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-6 pt-1">
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={['department_view', 'all_view'].includes(formData.permissions.risks || 'none')}
                                                    disabled={!['department', 'department_view', 'all', 'all_view'].includes(formData.permissions.risks || 'none')}
                                                    onChange={(e) => {
                                                        const current = formData.permissions.risks || 'none';
                                                        if (current === 'department' || current === 'department_view') {
                                                            setRisksPermission(e.target.checked ? 'department_view' : 'department');
                                                            return;
                                                        }
                                                        if (current === 'all' || current === 'all_view') {
                                                            setRisksPermission(e.target.checked ? 'all_view' : 'all');
                                                        }
                                                    }}
                                                />
                                                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">View-only</span>
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(formData.permissions.system_approvals)}
                                                    onChange={(e) => setSystemApprovalsPermission(e.target.checked)}
                                                />
                                                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">System Approvals</span>
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(formData.permissions.risk_approvals?.project || formData.permissions.risk_approvals?.view || formData.permissions.risk_approvals?.edit)}
                                                    onChange={(e) => setProjectApprovalsPermission(e.target.checked)}
                                                />
                                                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Project Level Approvals</span>
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 shadow-blue-600/20">Save permissions</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {isDeleteDialogOpen && (
                <ConfirmDialog
                    isOpen={isDeleteDialogOpen}
                    title="Delete Security Role"
                    message={`Are you sure you want to delete the "${roleToDelete?.name}" role? This action cannot be undone and may affect users assigned to this role.`}
                    confirmText="Delete Role"
                    cancelText="Cancel"
                    onConfirm={handleDelete}
                    onCancel={() => {
                        setIsDeleteDialogOpen(false);
                        setRoleToDelete(null);
                    }}
                    tone="danger"
                />
            )}
        </>
    );
};

export default AdminRoles;
