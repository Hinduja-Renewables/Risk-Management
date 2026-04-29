import { useState } from 'react';
import PageTitleBar from '../components/common/PageTitleBar';
import UserManagementPage from './UserManagementPage';
import AdminDepartments from './admin/AdminDepartments';
import AdminRoles from './admin/AdminRoles';
import { Users, Building2, Shield, Settings } from 'lucide-react';
import clsx from 'clsx';

const AdminSettingsPage = () => {
    const [activeTab, setActiveTab] = useState('users');

    const tabs = [
        { id: 'users', label: 'User Management', icon: Users },
        { id: 'departments', label: 'Departments', icon: Building2 },
        { id: 'roles', label: 'Roles & Permissions', icon: Shield },
    ];

    const renderContent = () => {
        switch (activeTab) {
            case 'users': return <UserManagementPage />;
            case 'departments': return <AdminDepartments />;
            case 'roles': return <AdminRoles />;
            default: return null;
        }
    };

    return (
        <div className="space-y-6 animate-slide-in">
            <PageTitleBar 
                title="System Settings" 
                subtitle="Configure users, departments, and granular role permissions" 
            />

            <div className="flex gap-1 p-1 bg-slate-100 rounded-xl w-fit">
                {tabs.map(tab => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={clsx(
                                "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all duration-200",
                                isActive 
                                    ? "bg-white text-blue-600 shadow-sm" 
                                    : "text-slate-500 hover:text-slate-900 hover:bg-white/50"
                            )}
                        >
                            <Icon size={16} />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            <div className="mt-4">
                {renderContent()}
            </div>
        </div>
    );
};

export default AdminSettingsPage;
