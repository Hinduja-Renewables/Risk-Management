import { useState } from 'react';
import PageTitleBar from '../components/common/PageTitleBar';
import UserManagementPage from './UserManagementPage';
import AdminDepartments from './admin/AdminDepartments';
import AdminRoles from './admin/AdminRoles';
import AdminNotifications from './admin/AdminNotifications';
import { Users, Building2, Shield, Settings, UserPlus, Plus, Mail } from 'lucide-react';
import clsx from 'clsx';

const AdminSettingsPage = () => {
    const [activeTab, setActiveTab] = useState('users');

    const tabs = [
        { id: 'users', label: 'User Management', icon: Users },
        { id: 'departments', label: 'Departments', icon: Building2 },
        { id: 'roles', label: 'Roles & Permissions', icon: Shield },
        { id: 'notifications', label: 'Email Notifications', icon: Mail },
    ];

    const renderContent = () => {
        switch (activeTab) {
            case 'users': return <UserManagementPage />;
            case 'departments': return <AdminDepartments />;
            case 'roles': return <AdminRoles />;
            case 'notifications': return <AdminNotifications />;
            default: return null;
        }
    };

    return (
        <div className="w-full flex-1 flex flex-col space-y-6 overflow-hidden">
            <PageTitleBar 
                title="System Settings" 
                subtitle="Configure users, departments, and roles" 
            />

            <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-1.5 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm shrink-0">
                <div className="flex gap-1">
                    {tabs.map(tab => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={clsx(
                                    "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-black uppercase tracking-wider transition-all duration-200",
                                    isActive 
                                        ? "bg-slate-900 dark:bg-emerald-600 text-white shadow-md" 
                                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                                )}
                            >
                                <Icon size={14} />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                <div className="flex gap-2 pr-1.5">
                    {activeTab === 'users' && (
                        <button 
                            onClick={() => window.dispatchEvent(new Event('open-provision-modal'))}
                            className="btn-primary h-9 px-4 text-sm font-bold uppercase tracking-widest"
                        >
                            <UserPlus size={16} /> Provision User
                        </button>
                    )}
                    {activeTab === 'departments' && (
                        <button 
                            onClick={() => window.dispatchEvent(new Event('open-department-modal'))}
                            className="btn-primary h-9 px-4 text-sm font-bold uppercase tracking-widest"
                        >
                            <Plus size={16} /> Add Department
                        </button>
                    )}
                    {activeTab === 'roles' && (
                        <button 
                            onClick={() => window.dispatchEvent(new Event('open-role-modal'))}
                            className="btn-primary h-9 px-4 text-sm font-bold uppercase tracking-widest"
                        >
                            <Plus size={16} /> Define Role
                        </button>
                    )}
                    {activeTab === 'notifications' && (
                        <button 
                            onClick={() => window.dispatchEvent(new Event('open-notification-modal'))}
                            className="btn-primary h-9 px-4 text-sm font-bold uppercase tracking-widest"
                        >
                            <Plus size={16} /> Add Rule
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 min-h-0 mt-1 flex flex-col">
                {renderContent()}
            </div>
        </div>
    );
};

export default AdminSettingsPage;
