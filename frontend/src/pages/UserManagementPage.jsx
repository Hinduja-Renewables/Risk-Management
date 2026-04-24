import { useEffect, useState } from 'react';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import FormField from '../components/common/FormField';
import { UserPlus, Search, Mail, Shield, MoreVertical, Edit2, Trash2, X, Check } from 'lucide-react';
import { fetchUsers, createUser, updateUser, deleteUser } from '../services/usersService.js';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

const EditUserModal = ({ isOpen, onClose, onUpdate, user }) => {
    const { user: currentUser } = useAuth();
    const [formData, setFormData] = useState({ firstName: '', lastName: '', email: '', role: 'staff', is_active: true });
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (user) {
            let role = 'staff';
            if (user.is_superuser) role = 'admin';
            else if (user.is_staff) role = 'staff';

            setFormData({
                firstName: user.first_name || '',
                lastName: user.last_name || '',
                email: user.email || '',
                role: role,
                is_active: user.is_active
            });
        }
    }, [user, isOpen]);

    if (!isOpen || !user) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            await onUpdate(user.id, formData);
            onClose();
        } catch (err) {
            console.error(err);
        } finally {
            setIsSubmitting(false);
        }
    };

    const isEditingSelf = currentUser && user && String(currentUser.id) === String(user.id);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-enterprise-line overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="px-6 py-4 border-b border-enterprise-line flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                    <h3 className="text-[16px] font-bold text-enterprise-text flex items-center gap-2">
                        <Edit2 size={18} className="text-blue-600" /> Edit User
                    </h3>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                        <X size={18} className="text-enterprise-muted" />
                    </button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <FormField label="First Name" value={formData.firstName} onChange={(e) => setFormData({...formData, firstName: e.target.value})} required />
                        <FormField label="Last Name" value={formData.lastName} onChange={(e) => setFormData({...formData, lastName: e.target.value})} required />
                    </div>
                    <FormField label="Email Address" type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} required />
                    
                    <div>
                        <label className="field-label">System Role {isEditingSelf && <span className="text-amber-600 ml-1">(Cannot change own role)</span>}</label>
                        <select 
                            className="field-input disabled:bg-slate-100 disabled:cursor-not-allowed" 
                            value={formData.role} 
                            onChange={(e) => setFormData({...formData, role: e.target.value})}
                            disabled={isEditingSelf}
                        >
                            <option value="staff">Staff (Evaluator)</option>
                            <option value="admin">Administrator (Full Access)</option>
                        </select>
                    </div>

                    <div className="flex items-center gap-3 py-2 px-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-enterprise-line">
                        <div className="flex-1">
                            <span className="text-[12px] font-bold text-enterprise-text">Account Status</span>
                            <p className="text-[10px] text-enterprise-muted">Disable user access temporarily</p>
                        </div>
                        <button 
                            type="button"
                            onClick={() => setFormData({...formData, is_active: !formData.is_active})}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${formData.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`}
                        >
                            <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ${formData.is_active ? 'translate-x-4' : 'translate-x-0'}`} />
                        </button>
                    </div>

                    <div className="pt-2 flex gap-3">
                        <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
                        <button type="submit" disabled={isSubmitting} className="btn-primary flex-1">
                            {isSubmitting ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const AddUserModal = ({ isOpen, onClose, onAdd }) => {
    const [formData, setFormData] = useState({ firstName: '', lastName: '', email: '', role: 'staff' });
    const [isSubmitting, setIsSubmitting] = useState(false);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            await onAdd(formData);
            onClose();
            setFormData({ firstName: '', lastName: '', email: '', role: 'staff' });
        } catch (err) {
            console.error(err);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-enterprise-line overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="px-6 py-4 border-b border-enterprise-line flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                    <h3 className="text-[16px] font-bold text-enterprise-text flex items-center gap-2">
                        <UserPlus size={18} className="text-emerald-600" /> Add New User
                    </h3>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                        <X size={18} className="text-enterprise-muted" />
                    </button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <FormField label="First Name" value={formData.firstName} onChange={(e) => setFormData({...formData, firstName: e.target.value})} required />
                        <FormField label="Last Name" value={formData.lastName} onChange={(e) => setFormData({...formData, lastName: e.target.value})} required />
                    </div>
                    <FormField label="Email Address" type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} required />
                    <div>
                        <label className="field-label">System Role</label>
                        <select 
                            className="field-input" 
                            value={formData.role} 
                            onChange={(e) => setFormData({...formData, role: e.target.value})}
                        >
                            <option value="staff">Staff (Evaluator)</option>
                            <option value="admin">Administrator (Full Access)</option>
                        </select>
                        <p className="mt-1.5 text-[10px] text-enterprise-muted leading-relaxed">
                            <strong>Note:</strong> New users will be invited to set their password upon first login attempt.
                        </p>
                    </div>
                    <div className="pt-2 flex gap-3">
                        <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
                        <button type="submit" disabled={isSubmitting} className="btn-primary flex-1">
                            {isSubmitting ? 'Creating...' : 'Create User'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const UserManagementPage = () => {
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [users, setUsers] = useState([]);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const { pushToast } = useToast();

    useEffect(() => {
        loadUsers();
    }, []);

    const loadUsers = async () => {
        try {
            setLoading(true);
            const data = await fetchUsers();
            setUsers(data);
        } catch (err) {
            pushToast({ type: 'error', title: 'Fetch Failed', message: 'Could not load user list.' });
        } finally {
            setLoading(false);
        }
    };

    const handleAddUser = async (formData) => {
        try {
            await createUser(formData);
            pushToast({ type: 'success', title: 'User Created', message: `${formData.firstName} has been added successfully.` });
            loadUsers();
        } catch (err) {
            pushToast({ type: 'error', title: 'Creation Failed', message: err.response?.data?.error || 'Could not create user.' });
            throw err;
        }
    };

    const handleEditUser = async (id, formData) => {
        try {
            await updateUser(id, formData);
            pushToast({ type: 'success', title: 'User Updated', message: `${formData.firstName} has been updated successfully.` });
            loadUsers();
        } catch (err) {
            pushToast({ type: 'error', title: 'Update Failed', message: err.response?.data?.error || 'Could not update user.' });
            throw err;
        }
    };

    const handleDeleteUser = async (user) => {
        if (!window.confirm(`Are you sure you want to remove ${user.name}? This action cannot be undone.`)) return;
        
        try {
            await deleteUser(user.id);
            pushToast({ type: 'success', title: 'User Removed', message: `${user.name} has been removed.` });
            loadUsers();
        } catch (err) {
            pushToast({ type: 'error', title: 'Removal Failed', message: err.response?.data?.error || 'Could not remove user.' });
        }
    };

    const filteredUsers = users.filter(u => 
        u.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        u.email.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (loading && users.length === 0) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-10 w-48" />
                <Skeleton className="h-96" />
            </div>
        );
    }

    return (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
            <PageTitleBar 
                title="User Management" 
                rightNode={
                    <button className="btn-primary" id="add-user-btn" onClick={() => setIsAddModalOpen(true)}>
                        <UserPlus size={14} /> Add User
                    </button>
                }
            />

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-sm w-full">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-enterprise-muted" />
                    <input 
                        className="field-input pl-9" 
                        placeholder="Search by name or email..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        id="search-users"
                    />
                </div>
                <div className="flex items-center gap-4 text-[11px] text-enterprise-muted bg-white dark:bg-slate-800/50 px-3 py-2 rounded-lg border border-enterprise-line">
                    <div className="flex items-center gap-1.5"><div className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {users.length} Total</div>
                    <div className="flex items-center gap-1.5"><div className="h-1.5 w-1.5 rounded-full bg-blue-500" /> {users.filter(u => u.is_staff).length} Staff</div>
                </div>
            </div>

            <SectionCard title={`${filteredUsers.length} Users Listed`} id="user-list-card">
                <div className="overflow-x-auto -mx-3 -mb-3">
                    <table className="w-full text-left text-[12px]">
                        <thead className="bg-slate-50 dark:bg-slate-800 text-enterprise-muted font-bold tracking-wider uppercase text-[10px]">
                            <tr>
                                <th className="px-5 py-3 border-b border-enterprise-line">User Profile</th>
                                <th className="px-5 py-3 border-b border-enterprise-line">Access Role</th>
                                <th className="px-5 py-3 border-b border-enterprise-line">Status</th>
                                <th className="px-5 py-3 border-b border-enterprise-line text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-enterprise-line">
                            {filteredUsers.map((u) => (
                                <tr key={u.id} className="hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors group">
                                    <td className="px-5 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-bold text-[13px] ${u.is_staff ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                                                {u.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-bold text-enterprise-text leading-tight">{u.name}</p>
                                                <p className="text-[11px] text-enterprise-muted flex items-center gap-1 mt-0.5">{u.email}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="flex flex-col gap-1">
                                            <span className={`inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${u.is_staff ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' : 'bg-slate-100 dark:bg-slate-700 text-enterprise-muted'}`}>
                                                <Shield size={10} /> {u.is_superuser ? 'Admin' : 'Evaluator'}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="flex items-center gap-2">
                                            <div className={`h-1.5 w-1.5 rounded-full ${u.is_active ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]' : 'bg-slate-300'}`} />
                                            <span className={`font-semibold ${u.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-enterprise-muted'}`}>
                                                {u.is_active ? 'Active' : 'Disabled'}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-5 py-4 text-right">
                                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button 
                                                className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 text-enterprise-muted hover:text-enterprise-text transition-colors" 
                                                title="Edit"
                                                onClick={() => {
                                                    setSelectedUser(u);
                                                    setIsEditModalOpen(true);
                                                }}
                                            >
                                                <Edit2 size={13} />
                                            </button>
                                            <button 
                                                className="p-2 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/20 text-enterprise-muted hover:text-rose-600 transition-colors" 
                                                title="Remove"
                                                onClick={() => handleDeleteUser(u)}
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </SectionCard>

            <AddUserModal 
                isOpen={isAddModalOpen} 
                onClose={() => setIsAddModalOpen(false)} 
                onAdd={handleAddUser}
            />

            <EditUserModal 
                isOpen={isEditModalOpen} 
                onClose={() => {
                    setIsEditModalOpen(false);
                    setSelectedUser(null);
                }} 
                onUpdate={handleEditUser}
                user={selectedUser}
            />
        </div>
    );
};

export default UserManagementPage;
