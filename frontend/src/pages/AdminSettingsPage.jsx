import { useState } from 'react';
import PageTitleBar from '../components/common/PageTitleBar';
import UserManagementPage from './UserManagementPage';
import AdminDepartments from './admin/AdminDepartments';
import AdminRoles from './admin/AdminRoles';
import AdminEscalationSettings from './admin/AdminEscalationSettings';
import AdminPspApprovalFlows from './admin/AdminPspApprovalFlows';
import { usePortfolio } from '../contexts/PortfolioContext';
import { Users, Building2, Shield, Settings, UserPlus, Plus, AlertTriangle, GitBranch } from 'lucide-react';
import clsx from 'clsx';

const AdminSettingsPage = () => {
    const [activeTab, setActiveTab] = useState('users');
    const { hasPsp } = usePortfolio();

    const tabs = [
        { id: 'users', label: 'User management', icon: Users },
        { id: 'departments', label: 'Departments', icon: Building2 },
        { id: 'roles', label: 'Roles & permissions', icon: Shield },
        { id: 'escalation', label: 'Escalation mail settings', icon: AlertTriangle },
        ...(hasPsp ? [{ id: 'psp_flow', label: 'PSP approval flow', icon: GitBranch }] : []),
    ];

    const renderContent = () => {
        switch (activeTab) {
            case 'users': return <UserManagementPage />;
            case 'departments': return <AdminDepartments />;
            case 'roles': return <AdminRoles />;
            case 'escalation': return <AdminEscalationSettings />;
            case 'psp_flow': return <AdminPspApprovalFlows />;
            default: return null;
        }
    };

    return (
        <div className="flex-1 flex flex-col space-y-6 overflow-hidden -mx-8 px-8">


            <div className="flex justify-between items-center bg-white dark:bg-slate-900 shrink-0 -mx-8 px-8 border-b border-slate-200 dark:border-slate-800 shadow-sm">
                <div className="flex items-center gap-6 overflow-x-auto">
                    {tabs.map(tab => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={clsx(
                                    "flex items-center gap-2 py-4 border-b-2 text-sm font-bold whitespace-nowrap shrink-0 transition-colors",
                                    isActive
                                        ? "border-blue-600 text-blue-600 dark:text-blue-400"
                                        : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
                                )}
                            >
                                <Icon size={16} />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                <div className="flex gap-2">
                    {activeTab === 'users' && (
                        <button 
                            onClick={() => window.dispatchEvent(new Event('open-provision-modal'))}
                            className="btn-primary h-9 px-4 text-sm font-bold"
                        >
                            <UserPlus size={16} /> Add user
                        </button>
                    )}
                    {activeTab === 'departments' && (
                        <button 
                            onClick={() => window.dispatchEvent(new Event('open-department-modal'))}
                            className="btn-primary h-9 px-4 text-sm font-bold"
                        >
                            <Plus size={16} /> Add department
                        </button>
                    )}
                    {activeTab === 'roles' && (
                        <button 
                            onClick={() => window.dispatchEvent(new Event('open-role-modal'))}
                            className="btn-primary h-9 px-4 text-sm font-bold"
                        >
                            <Plus size={16} /> Define role
                        </button>
                    )}
                    {activeTab === 'escalation' && (
                        <button
                            onClick={() => window.dispatchEvent(new Event('open-escalation-modal'))}
                            className="btn-primary h-9 px-4 text-sm font-bold"
                        >
                            <Plus size={16} /> Add rule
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
