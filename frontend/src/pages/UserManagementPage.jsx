import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { useToast } from '../contexts/ToastContext';
import { useUi } from '../contexts/UiContext';
import { Plus, Edit2, Trash2, X, UserPlus, Mail, Briefcase, ShieldCheck, Search } from 'lucide-react';
import clsx from 'clsx';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const UserDeptChart = ({ users }) => {
    const counts = {};
    users.forEach(u => {
        const depts = u.departments_details || [];
        if (depts.length === 0) {
            counts['Unassigned'] = (counts['Unassigned'] || 0) + 1;
        } else {
            depts.forEach(d => {
                counts[d.name] = (counts[d.name] || 0) + 1;
            });
        }
    });
    const chartData = Object.entries(counts).map(([name, count]) => ({ name, count }));

    if (chartData.length === 0) return null;

    return (
        <div className="h-[280px] w-full px-4 py-2">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart 
                    data={chartData} 
                    layout="vertical" 
                    margin={{ top: 20, right: 40, left: 20, bottom: 10 }}
                >
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis 
                        dataKey="name" 
                        type="category" 
                        tick={{ fill: '#64748b', fontSize: 10, fontWeight: 600 }}
                        tickLine={false}
                        axisLine={{ stroke: '#e2e8f0' }}
                        width={100}
                    />
                    <Tooltip 
                        cursor={{ fill: '#f8fafc' }}
                        contentStyle={{ 
                            backgroundColor: '#0f172a', 
                            border: '1px solid #1e293b', 
                            borderRadius: '6px',
                            boxShadow: '0 4px 12px -2px rgb(0 0 0 / 0.05)',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: '#f8fafc'
                        }}
                    />
                    <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} maxBarSize={24} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const UserManagementPage = () => {
    const { sidebarCollapsed } = useUi();
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [depts, setDepts] = useState([]);
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [formData, setFormData] = useState({
        username: '', email: '', first_name: '', last_name: '',
        role: '', departments: [], assigned_projects: []
    });
    const [assignStageFilter, setAssignStageFilter] = useState('');
    const [assignTakenTypeFilter, setAssignTakenTypeFilter] = useState('');
    const { pushToast } = useToast();
    const [usersView, setUsersView] = useState('table');
    const [searchQuery, setSearchQuery] = useState('');

    const filteredUsers = users.filter(profile => {
        const query = searchQuery.trim().toLowerCase();
        if (!query) return true;
        return (
            profile.user?.username?.toLowerCase().includes(query) ||
            profile.user?.email?.toLowerCase().includes(query) ||
            profile.user?.first_name?.toLowerCase().includes(query) ||
            profile.user?.last_name?.toLowerCase().includes(query) ||
            profile.role_details?.name?.toLowerCase().includes(query) ||
            profile.departments_details?.some(d => d.name?.toLowerCase().includes(query))
        );
    });

    const filteredAssignProjects = projects.filter(proj =>
        (assignStageFilter === '' || proj.stage === assignStageFilter) &&
        (assignTakenTypeFilter === '' || proj.taken_type === assignTakenTypeFilter)
    );

    useEffect(() => {
        fetchData();

        const openModal = () => {
            setEditingUser(null);
            setFormData({ username: '', email: '', first_name: '', last_name: '', role: '', departments: [], assigned_projects: [] });
            setIsModalOpen(true);
        };
        
        window.addEventListener('open-provision-modal', openModal);
        return () => window.removeEventListener('open-provision-modal', openModal);
    }, []);

    const fetchData = async () => {
        try {
            const [uRes, rRes, dRes, pRes] = await Promise.all([
                axios.get('/api/profiles/'),
                axios.get('/api/roles/'),
                axios.get('/api/departments/'),
                axios.get('/api/projects/')
            ]);
            setUsers(uRes.data);
            setRoles(rRes.data);
            setDepts(dRes.data);
            setProjects(pRes.data);
            setLoading(false);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to load user data.' });
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        let submissionData = { ...formData };
        if (submissionData.email && !submissionData.email.includes('@')) {
            submissionData.email = `${submissionData.email}@hindujarenewables.com`;
        } else if (submissionData.email && !submissionData.email.endsWith('@hindujarenewables.com')) {
            pushToast({ type: 'error', title: 'Invalid Email', message: 'Emails must belong to @hindujarenewables.com' });
            return;
        }
        if (!submissionData.role) {
            pushToast({ type: 'error', title: 'Role required', message: 'Please assign a security role.' });
            return;
        }
        if (!submissionData.assigned_projects || submissionData.assigned_projects.length === 0) {
            pushToast({ type: 'error', title: 'Project required', message: 'Please assign at least one project.' });
            return;
        }
        try {
            if (editingUser) {
                await axios.patch(`/api/profiles/${editingUser.id}/`, submissionData);
                pushToast({ type: 'success', title: 'Updated', message: 'User profile updated.' });
            } else {
                await axios.post('/api/profiles/', submissionData);
                pushToast({ type: 'success', title: 'Created', message: 'New user account initialized.' });
            }
            setIsModalOpen(false);
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Operation failed.' });
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm("Are you sure you want to delete this user?")) {
            try {
                await axios.delete(`/api/profiles/${id}/`);
                pushToast({ type: 'success', title: 'Deleted', message: 'User has been purged from access directory.' });
                fetchData();
            } catch (err) {
                pushToast({ type: 'error', title: 'Error', message: 'Deletion procedure blocked.' });
            }
        }
    };

    const handleSendWelcomeEmail = async (profile) => {
        if (window.confirm(`Are you sure you want to send the welcome email to ${profile.user?.username || 'this user'}? This will reset their temporary password.`)) {
            try {
                await axios.post(`/api/profiles/${profile.id}/send-welcome-email/`);
                pushToast({ type: 'success', title: 'Email Sent', message: `Welcome credentials email sent to ${profile.user?.email || 'user'}.` });
            } catch (err) {
                const errMsg = err.response?.data?.error || 'Failed to trigger welcome email.';
                pushToast({ type: 'error', title: 'Error', message: errMsg });
            }
        }
    };

    if (loading) return <Skeleton className="h-64" />;

    return (
        <>
            <div className="flex-1 animate-slide-in flex flex-col min-h-0 space-y-3">
                <div className="relative w-72 shrink-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={16} />
                    <input
                        type="text"
                        placeholder="Search users..."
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
                <SectionCard noPadding className="flex-1 flex flex-col border border-slate-200 dark:border-slate-800 shadow-sm rounded-md overflow-hidden min-h-0">
                    {usersView === 'viz' ? (
                        <div className="flex-1 min-h-0 overflow-y-auto">
                            <UserDeptChart users={users} />
                        </div>
                    ) : (
                        <div className="flex-1 overflow-y-auto overflow-x-auto min-h-0">
                            <table className="w-full text-left text-base border-separate border-spacing-0">
                                 <thead>
                                    <tr className="bg-slate-50 dark:bg-slate-900 text-slate-400 font-bold text-xs tracking-tight">
                                        <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800 pl-4">Username</th>
                                        <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800">Email</th>
                                        <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800">Department</th>
                                        <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800">System role</th>
                                        <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800">Projects</th>
                                        <th className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 p-3 border-b border-slate-100 dark:border-slate-800 text-right pr-4">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                                    {filteredUsers.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="py-8 text-center text-sm text-slate-400 italic">
                                                No users match "{searchQuery}".
                                            </td>
                                        </tr>
                                    )}
                                    {filteredUsers.map((profile, idx) => (
                                        <tr key={profile.id} className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/80 transition-colors group ${idx % 2 === 1 ? 'bg-slate-50 dark:bg-slate-800/20' : 'bg-white dark:bg-slate-900'}`}>
                                            <td className="py-1 px-3 pl-4">
                                                <div className="flex items-center gap-2">
                                                    <div className="h-9 w-9 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 font-bold text-base shrink-0">
                                                        {profile.user?.username?.[0]?.toUpperCase()}
                                                    </div>
                                                    <p className="font-bold text-slate-900 dark:text-slate-100 text-sm capitalize leading-none">{profile.user?.username}</p>
                                                </div>
                                            </td>
                                            <td className="py-2 px-3 text-slate-700 dark:text-slate-300 font-normal text-sm">
                                                <div className="flex items-center gap-1.5">
                                                    <Mail size={12} className="text-slate-400 shrink-0" />
                                                    {profile.user?.email}
                                                </div>
                                            </td>
                                            <td className="py-2 px-3">
                                                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-normal text-sm">
                                                    <Briefcase size={12} className="text-slate-300" />
                                                    {profile.departments_details?.map(d => d.name).join(', ') || 'N/A'}
                                                </div>
                                            </td>
                                            <td className="py-2 px-3">
                                                <div className="flex items-center gap-2">
                                                    <span className={clsx(
                                                        "badge border",
                                                        profile.role_details?.name === 'Admin' ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-100 dark:border-indigo-500/20' : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-100 dark:border-slate-700'
                                                    )}>
                                                        {profile.role_details?.name || 'Staff'}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="py-2 px-3">
                                                <div className="flex items-center gap-1">
                                                    {profile.assigned_projects?.length > 0 ? (
                                                        <span className="bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-500/20 badge">
                                                            {profile.assigned_projects.length} Proj
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-400 text-xs font-medium italic">None</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-1 px-3 text-right pr-4">
                                                <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <button 
                                                        onClick={() => handleSendWelcomeEmail(profile)} 
                                                        title="Send welcome email manually"
                                                        className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-sm transition"
                                                    >
                                                        <Mail size={14} />
                                                    </button>
                                                    <button 
                                                        onClick={() => { 
                                                            setEditingUser(profile); 
                                                            setFormData({ 
                                                                username: profile.user?.username || '', 
                                                                email: profile.user?.email || '', 
                                                                first_name: profile.user?.first_name || '', 
                                                                last_name: profile.user?.last_name || '', 
                                                                role: profile.role || '', 
                                                                departments: profile.departments || [],
                                                                assigned_projects: profile.assigned_projects || []
                                                            });
                                                            setIsModalOpen(true); 
                                                        }} 
                                                        className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition"
                                                    >
                                                        <Edit2 size={14} />
                                                    </button>
                                                    <button 
                                                        onClick={() => handleDelete(profile.id)} 
                                                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-sm transition"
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
                    )}
                </SectionCard>
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-slide-in flex flex-col max-h-[90vh]">
                        <div className="py-4 px-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                    {editingUser ? 'Edit User' : 'Add User'}
                                </h2>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
                            <div className="space-y-3">
                                {!editingUser && (
                                    <div>
                                        <label className="field-label">Username</label>
                                        <input className="field-input" required value={formData.username} onChange={e => setFormData({...formData, username: e.target.value})} />
                                    </div>
                                )}
                                <div>
                                    <label className="field-label">Email address</label>
                                    <input 
                                        type="email" 
                                        className="field-input" 
                                        required 
                                        value={formData.email} 
                                        onChange={e => setFormData({...formData, email: e.target.value})} 
                                        placeholder="e.g. user@example.com"
                                    />
                                </div>
                                <div>
                                    <div className="flex justify-between items-center mb-1.5">
                                        <label className="field-label mb-0">Departmental association</label>
                                        {depts.length > 0 && (
                                            <button 
                                                type="button"
                                                onClick={() => {
                                                    const allIds = depts.map(d => d.id);
                                                    const isAllSelected = formData.departments.length === depts.length;
                                                    setFormData({...formData, departments: isAllSelected ? [] : allIds});
                                                }}
                                                className="text-[11px] font-bold text-blue-600 hover:text-blue-800 transition-colors"
                                            >
                                                {formData.departments.length === depts.length ? 'Deselect all' : 'Select all'}
                                            </button>
                                        )}
                                    </div>
                                    <div className="border border-slate-200 dark:border-slate-800 rounded-sm bg-slate-50 dark:bg-slate-800/50 p-3 max-h-32 overflow-y-auto space-y-2">
                                        {depts.map(d => (
                                            <label key={d.id} className="flex items-center gap-3 cursor-pointer group">
                                                <input 
                                                    type="checkbox" 
                                                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-blue-600 focus:ring-blue-500"
                                                    checked={formData.departments.includes(d.id)}
                                                    onChange={e => {
                                                        const current = formData.departments;
                                                        const updated = e.target.checked 
                                                            ? [...current, d.id]
                                                            : current.filter(id => id !== d.id);
                                                        setFormData({...formData, departments: updated});
                                                    }}
                                                />
                                                <span className="text-sm font-medium text-slate-600 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors tracking-tight">
                                                    {d.name}
                                                </span>
                                            </label>
                                        ))}
                                        {depts.length === 0 && <p className="text-[11px] text-slate-400 italic">No departments available</p>}
                                    </div>
                                </div>
                                <div>
                                    <label className="field-label">Security role *</label>
                                    <select className="field-input" required value={formData.role} onChange={e => setFormData({...formData, role: e.target.value})}>
                                        <option value="">-- Choose role --</option>
                                        {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <div className="flex justify-between items-center mb-1.5">
                                        <label className="field-label mb-0">Assigned projects *</label>
                                        {projects.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const visibleIds = filteredAssignProjects.map(p => p.id);
                                                    const isAllSelected = visibleIds.length > 0 && visibleIds.every(id => formData.assigned_projects.includes(id));
                                                    setFormData({
                                                        ...formData,
                                                        assigned_projects: isAllSelected
                                                            ? formData.assigned_projects.filter(id => !visibleIds.includes(id))
                                                            : [...new Set([...formData.assigned_projects, ...visibleIds])]
                                                    });
                                                }}
                                                className="text-[11px] font-bold text-blue-600 hover:text-blue-800 transition-colors"
                                            >
                                                {filteredAssignProjects.length > 0 && filteredAssignProjects.every(p => formData.assigned_projects.includes(p.id)) ? 'Deselect all' : 'Select all'}
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex gap-2 mb-2">
                                        <select
                                            className="field-input flex-1 text-sm"
                                            value={assignStageFilter}
                                            onChange={e => setAssignStageFilter(e.target.value)}
                                        >
                                            <option value="">All stages</option>
                                            <option value="Pipeline">Pipeline</option>
                                            <option value="Under Construction">Under Construction</option>
                                            <option value="Operational">Operational</option>
                                        </select>
                                        <select
                                            className="field-input flex-1 text-sm"
                                            value={assignTakenTypeFilter}
                                            onChange={e => setAssignTakenTypeFilter(e.target.value)}
                                        >
                                            <option value="">Utility & C&I</option>
                                            <option value="Utility">Utility</option>
                                            <option value="C&I">C&I</option>
                                        </select>
                                    </div>
                                    <div className="border border-slate-200 dark:border-slate-800 rounded-sm bg-slate-50 dark:bg-slate-800/50 p-3 max-h-32 overflow-y-auto space-y-2">
                                        {filteredAssignProjects.map(proj => (
                                            <label key={proj.id} className="flex items-center gap-3 cursor-pointer group">
                                                <input 
                                                    type="checkbox" 
                                                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-blue-600 focus:ring-blue-500"
                                                    checked={formData.assigned_projects.includes(proj.id)}
                                                    onChange={e => {
                                                        const current = formData.assigned_projects;
                                                        const updated = e.target.checked 
                                                            ? [...current, proj.id]
                                                            : current.filter(id => id !== proj.id);
                                                        setFormData({...formData, assigned_projects: updated});
                                                    }}
                                                />
                                                <span className="text-sm font-medium text-slate-600 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors tracking-tight">
                                                    {proj.name} ({proj.code})
                                                </span>
                                            </label>
                                        ))}
                                        {projects.length === 0 && <p className="text-[11px] text-slate-400 italic">No projects available</p>}
                                        {projects.length > 0 && filteredAssignProjects.length === 0 && <p className="text-[11px] text-slate-400 italic">No projects match this filter</p>}
                                    </div>
                                </div>
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 shadow-blue-600/20">{editingUser ? 'Edit User' : 'Add User'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
};

export default UserManagementPage;
