import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import DataTable from '../components/common/DataTable';
import MultiSelect from '../components/common/MultiSelect';
import { useToast } from '../contexts/ToastContext';
import { useUi } from '../contexts/UiContext';
import { useLiveRefresh } from '../contexts/RealtimeContext';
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
        role: '', departments: [], assigned_projects: [], utility_access: true, psp_access: false
    });
    const [assignStageFilter, setAssignStageFilter] = useState('');
    const [assignTakenTypeFilter, setAssignTakenTypeFilter] = useState('');
    const { pushToast } = useToast();
    const [usersView, setUsersView] = useState('table');
    // Flat row shape so DataTable's search / per-column filters / sorting /
    // export all work off the values themselves; `profile` rides along for the
    // row actions.
    const userRows = users.map((profile) => ({
        id: profile.id,
        username: profile.user?.username || '',
        email: profile.user?.email || '',
        department: profile.departments_details?.map(d => d.name).join(', ') || 'N/A',
        role: profile.role_details?.name || 'Staff',
        projects: profile.assigned_projects?.length || 0,
        profile,
    }));

    // Only projects of the portfolios this user is being granted can be assigned.
    const matchesAccess = (proj, access) => (proj.is_psp ? access.psp_access : access.utility_access);
    const withAccess = (patch) => {
        const next = { ...formData, ...patch };
        const allowed = new Set(projects.filter(p => matchesAccess(p, next)).map(p => p.id));
        setFormData({ ...next, assigned_projects: next.assigned_projects.filter(id => allowed.has(id)) });
    };

    const filteredAssignProjects = projects.filter(proj =>
        matchesAccess(proj, formData) &&
        (assignStageFilter === '' || proj.stage === assignStageFilter) &&
        (assignTakenTypeFilter === '' || proj.taken_type === assignTakenTypeFilter)
    );

    useEffect(() => {
        fetchData();

        const openModal = () => {
            setEditingUser(null);
            setFormData({ username: '', email: '', first_name: '', last_name: '', role: '', departments: [], assigned_projects: [], utility_access: true, psp_access: false });
            setIsModalOpen(true);
        };
        
        window.addEventListener('open-provision-modal', openModal);
        return () => window.removeEventListener('open-provision-modal', openModal);
    }, []);

    useLiveRefresh(['admin', 'projects'], () => fetchData());

    const fetchData = async () => {
        try {
            const [uRes, rRes, dRes, pRes] = await Promise.all([
                axios.get('/api/profiles/'),
                axios.get('/api/roles/'),
                axios.get('/api/departments/'),
                axios.get('/api/projects/', { headers: { 'X-Portfolio': 'utility,psp' } })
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
        if (!submissionData.utility_access && !submissionData.psp_access) {
            pushToast({ type: 'error', title: 'Access required', message: 'Grant Utility access, PSP access, or both.' });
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
        if (window.confirm(`Send a password setup link to ${profile.user?.username || 'this user'}?`)) {
            try {
                await axios.post(`/api/profiles/${profile.id}/send-welcome-email/`);
                pushToast({ type: 'success', title: 'Email Sent', message: `Setup link emailed to ${profile.user?.email || 'user'}.` });
            } catch (err) {
                const errMsg = err.response?.data?.error || 'Failed to trigger welcome email.';
                pushToast({ type: 'error', title: 'Error', message: errMsg });
            }
        }
    };

    const openEditUser = (profile) => {
        setEditingUser(profile);
        setFormData({
            username: profile.user?.username || '',
            email: profile.user?.email || '',
            first_name: profile.user?.first_name || '',
            last_name: profile.user?.last_name || '',
            role: profile.role || '',
            departments: profile.departments || [],
            assigned_projects: profile.assigned_projects || [],
            utility_access: profile.utility_access !== false,
            psp_access: !!profile.psp_access,
        });
        setIsModalOpen(true);
    };

    const userColumns = [
        {
            key: 'username',
            label: 'Username',
            render: (val) => (
                <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 font-bold shrink-0">
                        {val?.[0]?.toUpperCase()}
                    </div>
                    <p className="font-bold text-slate-900 dark:text-slate-100 capitalize leading-none">{val}</p>
                </div>
            ),
        },
        {
            key: 'email',
            label: 'Email',
            render: (val) => (
                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                    <Mail size={12} className="text-slate-400 shrink-0" />
                    {val}
                </div>
            ),
        },
        {
            key: 'department',
            label: 'Department',
            filterType: 'select',
            filterOptions: depts.map(d => d.name),
            // Multi-department cells hold a joined list, so an equality match would miss them.
            filter: (val, selected) => String(val).split(', ').includes(selected),
            render: (val) => (
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <Briefcase size={12} className="text-slate-300" />
                    {val}
                </div>
            ),
        },
        {
            key: 'role',
            label: 'System role',
            filterType: 'select',
            filterOptions: roles.map(r => r.name),
            render: (val) => (
                <span className={clsx(
                    "badge border",
                    val === 'Admin' ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-100 dark:border-indigo-500/20' : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-100 dark:border-slate-700'
                )}>
                    {val}
                </span>
            ),
        },
        {
            key: 'projects',
            label: 'Projects',
            render: (val) => (val > 0 ? (
                <span className="bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-500/20 badge">
                    {val} Proj
                </span>
            ) : (
                <span className="text-slate-400 text-xs font-medium italic">None</span>
            )),
        },
        {
            key: 'actions',
            label: 'Actions',
            sortable: false,
            filterable: false,
            exportable: false,
            className: 'text-right',
            render: (_val, row) => (
                <div className="flex justify-end gap-1">
                    <button
                        onClick={() => handleSendWelcomeEmail(row.profile)}
                        title="Send welcome email manually"
                        className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-sm transition"
                    >
                        <Mail size={14} />
                    </button>
                    <button
                        onClick={() => openEditUser(row.profile)}
                        className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition"
                    >
                        <Edit2 size={14} />
                    </button>
                    <button
                        onClick={() => handleDelete(row.id)}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-sm transition"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            ),
        },
    ];

    if (loading) return <Skeleton className="h-64" />;

    return (
        <>
            <div className="flex-1 animate-slide-in flex flex-col min-h-0 space-y-3">
                <SectionCard noPadding className="flex-1 flex flex-col border border-slate-200 dark:border-slate-800 shadow-sm rounded-md overflow-hidden min-h-0">
                    {usersView === 'viz' ? (
                        <div className="flex-1 min-h-0 overflow-y-auto">
                            <UserDeptChart users={users} />
                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col min-h-0 p-3">
                            <DataTable
                                columns={userColumns}
                                rows={userRows}
                                rowKey="id"
                                exportFileName="Users"
                                emptyTitle="No users found"
                                emptyDescription="Adjust the search or filters, or add a user."
                            />
                        </div>
                    )}
                </SectionCard>
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 animate-slide-in flex flex-col max-h-[90vh]">
                        <div className="py-4 px-6 rounded-t-xl border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 shrink-0 min-h-[58px]">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white leading-tight my-0">
                                {editingUser ? 'Edit User' : 'Add User'}
                            </h2>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center"><X size={18} /></button>
                        </div>
                        {/* No overflow clipping here: the MultiSelect panels are
                            absolutely positioned and a scroll container would cut
                            them off at the modal's edge. */}
                        <form onSubmit={handleSubmit} className="p-6 space-y-5">
                            <div className="space-y-3">
                                <div className={clsx("grid gap-3", !editingUser && "grid-cols-2")}>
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
                                </div>
                                <div className="grid grid-cols-2 gap-3">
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
                                        <MultiSelect
                                            columns={2}
                                            options={depts.map(d => ({ id: d.id, label: d.name }))}
                                            selected={formData.departments}
                                            onChange={departments => setFormData({...formData, departments})}
                                            placeholder="-- Choose departments --"
                                            emptyLabel="No departments available"
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label">Security role *</label>
                                        <select className="field-input" required value={formData.role} onChange={e => setFormData({...formData, role: e.target.value})}>
                                            <option value="">-- Choose role --</option>
                                            {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                                        </select>
                                    </div>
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
                                    <MultiSelect
                                        openUp
                                        options={filteredAssignProjects.map(p => ({ id: p.id, label: `${p.name} (${p.code})` }))}
                                        selected={formData.assigned_projects}
                                        onChange={assigned_projects => setFormData({...formData, assigned_projects})}
                                        placeholder="-- Choose projects --"
                                        emptyLabel={projects.length === 0 ? 'No projects available' : 'No projects match this filter'}
                                        headerNode={
                                            <div className="flex gap-2">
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
                                        }
                                    />
                                </div>
                                <label className="flex items-start gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="h-4 w-4 mt-0.5 rounded border-slate-300"
                                        checked={formData.utility_access}
                                        onChange={e => withAccess({ utility_access: e.target.checked })}
                                    />
                                    <span>
                                        Grant Utility access
                                        <span className="block text-[11px] font-normal text-slate-400">Allows this user to open solar, wind and hybrid projects</span>
                                    </span>
                                </label>
                                <label className="flex items-start gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="h-4 w-4 mt-0.5 rounded border-slate-300"
                                        checked={formData.psp_access}
                                        onChange={e => withAccess({ psp_access: e.target.checked })}
                                    />
                                    <span>
                                        Grant PSP access
                                        <span className="block text-[11px] font-normal text-slate-400">Allows this user to open and work in the PSP section</span>
                                    </span>
                                </label>
                            </div>
                            <div className="flex justify-end gap-2.5 pt-2">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary">Cancel</button>
                                <button type="submit" className="btn-primary">{editingUser ? 'Edit User' : 'Add User'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
};

export default UserManagementPage;
