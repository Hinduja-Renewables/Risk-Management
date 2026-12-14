import { createContext, useCallback, useContext, useMemo, useState, useEffect } from 'react';
import axios from 'axios';

const AuthContext = createContext(null);

// Ensure credentials (cookies) are sent with every axios request
axios.defaults.withCredentials = true;

const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const fetchMe = useCallback(async () => {
        try {
            const res = await axios.get('/api/profiles/me/');
            setUser(res.data);
            return res.data;
        } catch (err) {
            // Silence expected 401 Unauthorized errors on initial page load / unauthenticated state
            if (err.response?.status !== 401) {
                console.error("Failed to fetch user profile", err);
            }
            setUser(null);
            throw err;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchMe().catch(() => {
            setLoading(false);
        });
    }, [fetchMe]);

    const login = async (username, password) => {
        const res = await axios.post('/api/auth/login/', { username, password });
        const me = await fetchMe();
        return { ...me, is_first_login: Boolean(res.data?.user?.is_first_login) };
    };

    const loginWithTokens = useCallback(async () => {
        const me = await fetchMe();
        return me;
    }, [fetchMe]);

    const logout = useCallback(async () => {
        try {
            await axios.post('/api/auth/logout/');
        } catch (err) {
            console.error("Failed to logout on server", err);
        } finally {
            setUser(null);
        }
    }, []);

    const refreshUser = useCallback(async () => {
        await fetchMe().catch(() => {});
    }, [fetchMe]);

    // Check permissions
    const canView = (moduleName) => {
        if (user?.user?.is_superuser) return true;
        const allPerm = user?.role_details?.module_permissions?.all;
        if (allPerm === 'edit' || allPerm === 'view') return true;
        const perm = user?.role_details?.module_permissions?.[moduleName];
        if (moduleName.endsWith('_approvals') && user?.role_details?.module_permissions?.system_approvals) {
            return true;
        }
        if (moduleName === 'risks' && typeof perm === 'string') {
            return perm === 'all' || perm === 'all_view' || perm === 'department' || perm === 'department_view' || perm === 'all_edit_own';
        }
        if (typeof perm === 'object' && perm !== null) {
            return perm.view === true || perm.edit === true || perm.project === true || perm.system === true;
        }
        return perm === 'view' || perm === 'edit';
    };

    const canEdit = (moduleName) => {
        if (user?.user?.is_superuser) return true;
        const allPerm = user?.role_details?.module_permissions?.all;
        if (allPerm === 'edit') return true;
        const perm = user?.role_details?.module_permissions?.[moduleName];
        if (moduleName.endsWith('_approvals') && user?.role_details?.module_permissions?.system_approvals) {
            return true;
        }
        if (typeof perm === 'object' && perm !== null) {
            return perm.edit === true || perm.project === true || perm.system === true;
        }
        return perm === 'edit';
    };

    const canSystemApprove = () => Boolean(user?.user?.is_superuser || user?.role_details?.module_permissions?.system_approvals);

    const canProjectApprove = () => {
        const perm = user?.role_details?.module_permissions?.risk_approvals;
        if (perm === true) return true;
        if (typeof perm === 'object' && perm !== null) {
            return perm.project === true || perm.view === true || perm.edit === true;
        }
        return perm === 'view' || perm === 'edit';
    };

    // Member of a PSP L1/L2 approval flow (see Settings > PSP approval flow).
    const isPspApprover = () => (user?.psp_stage_orders || []).length > 0;

    const canViewApprovals = () => canSystemApprove() || canProjectApprove() || isPspApprover();
    const canEditApprovals = () => canSystemApprove() || canProjectApprove() || isPspApprover();

    const canEditColumn = (columnName) => {
        if (user?.user?.is_superuser) return true;
        const perms = user?.role_details?.column_permissions;
        // No granular column config on this role (the "Refine role" modal doesn't expose one) → don't block editing.
        if (!perms || Object.keys(perms).length === 0 || perms.all === 'edit') return true;
        return perms[columnName] === 'edit';
    };

    const getRiskAccess = () => {
        if (user?.user?.is_superuser) return 'all';
        return user?.risk_access || 'all';
    };

    const getUserDepartmentId = () => {
        return user?.department || getUserDepartmentIds()[0] || null;
    };

    // user.departments is the profile's department M2M field (array of department IDs).
    const getUserDepartmentIds = () => {
        return user?.departments || [];
    };

    const getHeadedDepartments = () => user?.departments_headed || [];
    const isLeadership = () => (user?.role_details?.name || '').trim().toLowerCase() === 'leadership';
    const isDepartmentHead = () => getHeadedDepartments().length > 0 || isLeadership();

    const value = useMemo(() => ({
        user,
        loading,
        isAuthenticated: !!user,
        login,
        loginWithTokens,
        logout,

        refreshUser,
        canView,
        canEdit,
        canSystemApprove,
        canProjectApprove,
        isPspApprover,
        canViewApprovals,
        canEditApprovals,
        canEditColumn,
        getRiskAccess,
        getUserDepartmentId,
        getUserDepartmentIds,
        getHeadedDepartments,
        isDepartmentHead,
        isLeadership
    }), [user, loading, logout, refreshUser, loginWithTokens]);

    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
};

const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within AuthProvider');
    return context;
};

export { AuthProvider, useAuth };

