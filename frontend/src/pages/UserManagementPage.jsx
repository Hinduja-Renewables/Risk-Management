import { useEffect, useState } from 'react';
import axios from 'axios';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { useToast } from '../contexts/ToastContext';
import { Plus, Edit2, Trash2, X, UserPlus, Mail, Briefcase, ShieldCheck } from 'lucide-react';
import clsx from 'clsx';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const UserDeptChart = ({ users }) => {
    const counts = {};
    users.forEach(u => {
        const dept = u.department_details?.name || 'Unassigned';
        counts[dept] = (counts[dept] || 0) + 1;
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
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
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
                            backgroundColor: '#ffffff', 
                            border: '1px solid #e2e8f0', 
                            borderRadius: '6px',
                            boxShadow: '0 4px 12px -2px rgb(0 0 0 / 0.05)',
                            fontSize: '11px',
                            fontWeight: 700
                        }}
                    />
                    <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} maxBarSize={24} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

const UserManagementPage = () => {
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [depts, setDepts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [formData, setFormData] = useState({ 
        username: '', email: '', first_name: '', last_name: '',
        role: '', department: ''
    });
    const { pushToast } = useToast();
    const [usersView, setUsersView] = useState('table');

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const [uRes, rRes, dRes] = await Promise.all([
                axios.get('/api/profiles/'),
                axios.get('/api/roles/'),
                axios.get('/api/departments/')
            ]);
            setUsers(uRes.data);
            setRoles(rRes.data);
            setDepts(dRes.data);
            setLoading(false);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to load user data.' });
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            if (editingUser) {
                await axios.patch(`/api/profiles/${editingUser.id}/`, formData);
                pushToast({ type: 'success', title: 'Updated', message: 'User profile updated.' });
            } else {
                await axios.post('/api/profiles/', formData);
                pushToast({ type: 'success', title: 'Created', message: 'New user account initialized.' });
            }
            setIsModalOpen(false);
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Operation failed.' });
        }
    };

    if (loading) return <Skeleton className="h-64" />;

    return (
        <div className="space-y-6 animate-slide-in">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-bold text-slate-900">Active Directory</h3>
                <button 
                    onClick={() => { setEditingUser(null); setIsModalOpen(true); }}
                    className="btn-primary flex items-center gap-2"
                >
                    <UserPlus size={18} /> Provision User
                </button>
            </div>

            <SectionCard className="border border-slate-200 shadow-sm rounded-md overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">System Access Directory</h3>
                        <p className="text-[10px] text-slate-500 mt-0.5">Manage user provisioning and roles</p>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                        <button 
                            onClick={() => setUsersView('table')}
                            className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", usersView === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                        >
                            Table
                        </button>
                        <button 
                            onClick={() => setUsersView('viz')}
                            className={clsx("p-1 rounded-sm transition-all text-[9px] font-bold uppercase px-2", usersView === 'viz' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400')}
                        >
                            Chart
                        </button>
                    </div>
                </div>

                {usersView === 'viz' ? (
                    <UserDeptChart users={users} />
                ) : (
                    <div className="max-h-[400px] overflow-y-auto overflow-x-auto">
                        <table className="w-full text-left text-xs border-separate border-spacing-0">
                            <thead>
                                <tr className="bg-slate-50 text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                                    <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100 pl-5">User Identity</th>
                                    <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100">Department</th>
                                    <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100">System Role</th>
                                    <th className="sticky top-0 bg-slate-50 z-10 p-2 py-1.5 border-b border-slate-100 text-right pr-5">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {users.map((profile, idx) => (
                                    <tr key={profile.id} className={`hover:bg-slate-50/80 transition-colors group ${idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}`}>
                                        <td className="py-1.5 px-3 pl-5">
                                            <div className="flex items-center gap-3">
                                                <div className="h-8 w-8 rounded-md bg-slate-100 flex items-center justify-center text-slate-400 font-bold text-sm">
                                                    {profile.user?.username?.[0]?.toUpperCase()}
                                                </div>
                                                <div className="space-y-0.5">
                                                    <p className="font-bold text-slate-900 text-sm capitalize">{profile.user?.username}</p>
                                                    <p className="text-slate-400 font-medium flex items-center gap-1 text-[10px]">
                                                        <Mail size={10} /> {profile.user?.email}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-1.5 px-3">
                                            <div className="flex items-center gap-2 text-slate-600 font-bold uppercase tracking-tight text-[10px]">
                                                <Briefcase size={12} className="text-slate-300" />
                                                {profile.department_details?.name || 'N/A'}
                                            </div>
                                        </td>
                                        <td className="py-1.5 px-3">
                                            <div className="flex items-center gap-2">
                                                <span className={clsx(
                                                    "px-2 py-0.5 rounded-sm text-[9px] font-black uppercase tracking-widest border",
                                                    profile.role_details?.name === 'Admin' ? 'bg-indigo-50 text-indigo-700 border-indigo-100' : 'bg-slate-50 text-slate-600 border-slate-100'
                                                )}>
                                                    {profile.role_details?.name || 'Staff'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="py-1.5 px-3 text-right pr-5">
                                            <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button onClick={() => { setEditingUser(profile); setIsModalOpen(true); }} className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-sm transition">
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
                )}
            </SectionCard>

            {isModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
                    <div className="w-full max-w-md bg-white rounded-md shadow-xl overflow-hidden">
                        <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">{editingUser ? 'Update Profile' : 'New User Account'}</h2>
                                <p className="text-xs text-slate-500 mt-1">Configure system access and organizational mapping</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-white rounded-sm transition shadow-sm"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-8 space-y-6">
                            <div className="space-y-4">
                                {!editingUser && (
                                    <div>
                                        <label className="field-label">Username</label>
                                        <input className="field-input" required value={formData.username} onChange={e => setFormData({...formData, username: e.target.value})} />
                                    </div>
                                )}
                                <div>
                                    <label className="field-label">Departmental Association</label>
                                    <select className="field-input" value={formData.department} onChange={e => setFormData({...formData, department: e.target.value})}>
                                        <option value="">-- Choose Department --</option>
                                        {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="field-label">Security Role</label>
                                    <select className="field-input" value={formData.role} onChange={e => setFormData({...formData, role: e.target.value})}>
                                        <option value="">-- Choose Role --</option>
                                        {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="flex gap-3 pt-4">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1 py-3">Cancel</button>
                                <button type="submit" className="btn-primary flex-1 py-3 shadow-blue-600/20">{editingUser ? 'Update Access' : 'Provision User'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default UserManagementPage;
