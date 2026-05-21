import { createContext, useCallback, useContext, useMemo, useState, useEffect } from 'react';
import axios from 'axios';

const AuthContext = createContext(null);
const AUTH_KEY = 'risk.session.tokens';

const AuthProvider = ({ children }) => {
    const [tokens, setTokens] = useState(() => {
        const saved = localStorage.getItem(AUTH_KEY);
        return saved ? JSON.parse(saved) : null;
    });
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const fetchMe = useCallback(async (accessToken) => {
        try {
            const res = await axios.get('/api/profiles/me/', {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            setUser(res.data);
        } catch (err) {
            console.error("Failed to fetch user profile", err);
            logout();
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (tokens?.access) {
            fetchMe(tokens.access);
            // Set global axios auth header
            axios.defaults.headers.common['Authorization'] = `Bearer ${tokens.access}`;
        } else {
            setLoading(false);
        }
    }, [tokens, fetchMe]);

    const login = async (username, password) => {
        const res = await axios.post('/api/auth/login/', { username, password });
        const newTokens = res.data;
        setTokens(newTokens);
        localStorage.setItem(AUTH_KEY, JSON.stringify(newTokens));
        axios.defaults.headers.common['Authorization'] = `Bearer ${newTokens.access}`;
        await fetchMe(newTokens.access);
        return res.data;
    };

    const setInitialPassword = async (identifier, password) => {
        const res = await axios.post('/api/auth/set-password/', { identifier, password });
        const newTokens = res.data;
        setTokens(newTokens);
        localStorage.setItem(AUTH_KEY, JSON.stringify(newTokens));
        axios.defaults.headers.common['Authorization'] = `Bearer ${newTokens.access}`;
        await fetchMe(newTokens.access);
        return res.data;
    };

    const loginWithTokens = useCallback(async (newTokens) => {
        setTokens(newTokens);
        localStorage.setItem(AUTH_KEY, JSON.stringify(newTokens));
        axios.defaults.headers.common['Authorization'] = `Bearer ${newTokens.access}`;
        await fetchMe(newTokens.access);
    }, [fetchMe]);


    const logout = useCallback(() => {
        setTokens(null);
        setUser(null);
        localStorage.removeItem(AUTH_KEY);
        delete axios.defaults.headers.common['Authorization'];
    }, []);

    const refreshUser = useCallback(async () => {
        if (tokens?.access) {
            await fetchMe(tokens.access);
        }
    }, [tokens, fetchMe]);

    // Check permissions
    const canView = (moduleName) => {
        if (user?.user?.is_superuser) return true;
        const perm = user?.role_details?.module_permissions?.[moduleName];
        if (moduleName.endsWith('_approvals') && user?.role_details?.module_permissions?.system_approvals) {
            return true;
        }
        if (moduleName === 'risks' && typeof perm === 'string') {
            return perm === 'all' || perm === 'all_view' || perm === 'department' || perm === 'department_view';
        }
        if (typeof perm === 'object' && perm !== null) {
            return perm.view === true || perm.edit === true || perm.project === true || perm.system === true;
        }
        return perm === 'view' || perm === 'edit';
    };

    const canEdit = (moduleName) => {
        if (user?.user?.is_superuser) return true;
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

    const canViewApprovals = () => canSystemApprove() || canProjectApprove();
    const canEditApprovals = () => canSystemApprove() || canProjectApprove();

    const canEditColumn = (columnName) => {
        if (user?.user?.is_superuser) return true;
        return user?.role_details?.column_permissions?.[columnName] === 'edit';
    };

    const getRiskAccess = () => {
        if (user?.user?.is_superuser) return 'all';
        return user?.risk_access || 'all';
    };

    const getUserDepartmentId = () => {
        return user?.department || null;
    };

    const value = useMemo(() => ({
        user,
        loading,
        isAuthenticated: !!tokens?.access,
        login,
        setInitialPassword,
        loginWithTokens,
        logout,

        refreshUser,
        canView,
        canEdit,
        canSystemApprove,
        canProjectApprove,
        canViewApprovals,
        canEditApprovals,
        canEditColumn,
        getRiskAccess,
        getUserDepartmentId
    }), [user, loading, tokens, logout, refreshUser]);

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
