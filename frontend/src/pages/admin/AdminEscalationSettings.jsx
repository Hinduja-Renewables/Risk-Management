import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../../components/common/SectionCard';
import { Edit2, Trash2, X, Briefcase, Globe, Check, Users, UserCog } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import clsx from 'clsx';

const AdminEscalationSettings = () => {
    const [settings, setSettings] = useState([]);
    const [projects, setProjects] = useState([]);
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSetting, setEditingSetting] = useState(null);
    const [formData, setFormData] = useState({ recipients: [], cc_recipients: [], project: '', is_active: true });

    const { pushToast } = useToast();

    useEffect(() => {
        fetchData();
        const openModal = () => {
            setEditingSetting(null);
            setFormData({ recipients: [], cc_recipients: [], project: '', is_active: true });
            setIsModalOpen(true);
        };
        window.addEventListener('open-escalation-modal', openModal);
        return () => window.removeEventListener('open-escalation-modal', openModal);
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [settingsRes, projectsRes, usersRes] = await Promise.all([
                axios.get('/api/escalation-settings/'),
                axios.get('/api/projects/'),
                axios.get('/api/users/')
            ]);
            setSettings(settingsRes.data);
            setProjects(projectsRes.data);
            setUsers(usersRes.data);
        } catch (err) {
            console.error("Failed to fetch escalation data", err);
            pushToast({ type: 'error', title: 'Error', message: 'Failed to load configuration.' });
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (formData.recipients.length === 0 && formData.cc_recipients.length === 0) {
            pushToast({ type: 'warning', title: 'Selection Required', message: 'Please select at least one recipient or CC.' });
            return;
        }

        try {
            const payload = { ...formData, project: formData.project || null };
            if (editingSetting) {
                await axios.patch(`/api/escalation-settings/${editingSetting.id}/`, payload);
                pushToast({ type: 'success', title: 'Updated', message: 'Escalation rule updated.' });
            } else {
                await axios.post('/api/escalation-settings/', payload);
                pushToast({ type: 'success', title: 'Created', message: 'New escalation rule added.' });
            }
            setIsModalOpen(false);
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to save escalation rule.' });
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this escalation rule?')) return;
        try {
            await axios.delete(`/api/escalation-settings/${id}/`);
            pushToast({ type: 'success', title: 'Deleted', message: 'Escalation rule removed.' });
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to delete rule.' });
        }
    };

    const toggleItem = (listName, id) => {
        const current = [...formData[listName]];
        if (current.includes(id)) {
            setFormData({ ...formData, [listName]: current.filter(item => item !== id) });
        } else {
            setFormData({ ...formData, [listName]: [...current, id] });
        }
    };

    const renderUserChecklist = (listName, icon) => {
        const Icon = icon;
        return (
            <div className="bg-slate-50/50 dark:bg-slate-800/50 rounded-xl p-2 border border-slate-100 dark:border-slate-800 max-h-[260px] overflow-y-auto space-y-1">
                {users.map(u => {
                    const isSelected = formData[listName].includes(u.id);
                    return (
                        <div
                            key={u.id}
                            onClick={() => toggleItem(listName, u.id)}
                            className={clsx(
                                "flex items-center justify-between p-2 rounded-lg transition-all cursor-pointer group",
                                isSelected ? "bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-500/30 shadow-sm" : "hover:bg-white/50 dark:hover:bg-slate-800/50 border border-transparent"
                            )}
                        >
                            <div className="flex items-center gap-2">
                                <div className={clsx(
                                    "w-7 h-7 rounded flex items-center justify-center font-bold text-[11px] transition-all",
                                    isSelected ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500"
                                )}>
                                    {u.username[0].toUpperCase()}
                                </div>
                                <div>
                                    <div className="text-[12px] font-bold text-slate-900 dark:text-white">{u.first_name ? `${u.first_name} ${u.last_name}` : u.username}</div>
                                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{u.email}</div>
                                </div>
                            </div>
                            <div className={clsx(
                                "h-4 w-4 rounded flex items-center justify-center transition-all",
                                isSelected ? "bg-emerald-600 text-white shadow-sm" : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                            )}>
                                {isSelected && <Check size={10} strokeWidth={4} />}
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    };

    return (
        <>
            <div className="flex-1 animate-slide-in flex flex-col pb-2 min-h-0">
                <SectionCard noPadding className="flex-1 flex flex-col border border-slate-200 shadow-sm rounded-xl overflow-hidden min-h-0">
                    <div className="flex-1 overflow-y-auto overflow-x-auto min-h-0">
                        <table className="w-full text-left border-separate border-spacing-0">
                            <thead>
                                <tr className="bg-slate-50/50 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 font-bold text-xs tracking-tight">
                                    <th className="sticky top-0 bg-slate-50/50 dark:bg-slate-800 backdrop-blur-md z-10 p-3 border-b border-slate-100 dark:border-slate-800 pl-6">Recipients</th>
                                    <th className="sticky top-0 bg-slate-50/50 dark:bg-slate-800 backdrop-blur-md z-10 p-3 border-b border-slate-100 dark:border-slate-800">CC</th>
                                    <th className="sticky top-0 bg-slate-50/50 dark:bg-slate-800 backdrop-blur-md z-10 p-3 border-b border-slate-100 dark:border-slate-800">Scope</th>
                                    <th className="sticky top-0 bg-slate-50/50 dark:bg-slate-800 backdrop-blur-md z-10 p-3 border-b border-slate-100 dark:border-slate-800 text-right pr-6">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {loading ? (
                                    <tr><td colSpan="4" className="px-4 py-8 text-center font-bold text-slate-400">Loading...</td></tr>
                                ) : settings.length === 0 ? (
                                    <tr><td colSpan="4" className="px-4 py-8 text-center font-bold text-slate-400">No escalation rules configured.</td></tr>
                                ) : settings.map((setting, idx) => (
                                    <tr key={setting.id} className={clsx(
                                        "hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors group border-b border-slate-50 dark:border-slate-800",
                                        idx % 2 === 1 ? 'bg-slate-50/30 dark:bg-slate-800/20' : 'bg-white dark:bg-slate-900'
                                    )}>
                                        <td className="p-2 pl-6">
                                            <div className="flex flex-col">
                                                {setting.recipient_details?.slice(0, 2).map(r => (
                                                    <div key={r.id} className="flex items-center gap-2 text-[12px] font-bold text-slate-900 dark:text-slate-100">
                                                        <div className="w-1 h-1 rounded-full bg-emerald-500" />
                                                        {r.first_name ? `${r.first_name} ${r.last_name}` : r.username}
                                                    </div>
                                                ))}
                                                {setting.recipient_details?.length > 2 && (
                                                    <span className="text-xs text-slate-400 font-bold pl-3 italic">+ {setting.recipient_details.length - 2} more</span>
                                                )}
                                                {setting.recipient_details?.length === 0 && (
                                                    <span className="text-xs text-slate-300 italic">None</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-2">
                                            <div className="flex flex-col">
                                                {setting.cc_recipient_details?.slice(0, 2).map(r => (
                                                    <div key={r.id} className="flex items-center gap-2 text-[12px] font-bold text-slate-700 dark:text-slate-300">
                                                        <div className="w-1 h-1 rounded-full bg-blue-400" />
                                                        {r.first_name ? `${r.first_name} ${r.last_name}` : r.username}
                                                    </div>
                                                ))}
                                                {setting.cc_recipient_details?.length > 2 && (
                                                    <span className="text-xs text-slate-400 font-bold pl-3 italic">+ {setting.cc_recipient_details.length - 2} more</span>
                                                )}
                                                {setting.cc_recipient_details?.length === 0 && (
                                                    <span className="text-xs text-slate-300 italic">None</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-2">
                                            {setting.project_details ? (
                                                <div className="flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-300">
                                                    <Briefcase size={12} className="text-blue-500" />
                                                    {setting.project_details.code}
                                                </div>
                                            ) : (
                                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 italic">
                                                    <Globe size={12} /> Global
                                                </div>
                                            )}
                                        </td>
                                        <td className="p-2 text-right pr-6">
                                            <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200">
                                                <button
                                                    onClick={() => {
                                                        setEditingSetting(setting);
                                                        setFormData({
                                                            recipients: setting.recipients,
                                                            cc_recipients: setting.cc_recipients,
                                                            project: setting.project || '',
                                                            is_active: setting.is_active
                                                        });
                                                        setIsModalOpen(true);
                                                    }}
                                                    className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition"
                                                >
                                                    <Edit2 size={12} />
                                                </button>
                                                <button onClick={() => handleDelete(setting.id)} className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition">
                                                    <Trash2 size={12} />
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
                    <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-200 dark:border-slate-800 animate-slide-in">
                        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{editingSetting ? 'Edit escalation rule' : 'New escalation rule'}</h2>
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">Configure who is notified when a risk is escalated, in addition to the department head</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSave} className="p-6 space-y-6 overflow-y-auto">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-4">
                                    <label className="field-label flex items-center gap-2">
                                        <Users size={14} className="text-emerald-600" /> Recipients (To)
                                    </label>
                                    {renderUserChecklist('recipients', Users)}
                                </div>

                                <div className="space-y-4">
                                    <label className="field-label flex items-center gap-2">
                                        <UserCog size={14} className="text-emerald-600" /> CC Recipients
                                    </label>
                                    {renderUserChecklist('cc_recipients', UserCog)}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-end">
                                <div className="space-y-2">
                                    <label className="field-label flex items-center gap-2">
                                        <Briefcase size={14} /> Project Scope
                                    </label>
                                    <select
                                        className="field-input h-9 text-[12px]"
                                        value={formData.project}
                                        onChange={e => setFormData({...formData, project: e.target.value})}
                                    >
                                        <option value="">Global (all projects)</option>
                                        {projects.map(p => (
                                            <option key={p.id} value={p.id}>{p.code}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="flex items-center gap-3 pt-1">
                                    <div
                                        className={clsx(
                                            "w-10 h-5 rounded-full transition-all relative cursor-pointer",
                                            formData.is_active ? "bg-emerald-500" : "bg-slate-300"
                                        )}
                                        onClick={() => setFormData({...formData, is_active: !formData.is_active})}
                                    >
                                        <div className={clsx(
                                            "absolute top-1 left-1 w-3 h-3 rounded-full bg-white transition-all",
                                            formData.is_active ? "translate-x-5" : "translate-x-0"
                                        )} />
                                    </div>
                                    <label className="text-[10px] font-bold text-slate-400">Active status</label>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1 py-2.5 text-sm font-bold">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 py-2.5 text-sm font-bold shadow-emerald-600/20">Save</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
};

export default AdminEscalationSettings;
