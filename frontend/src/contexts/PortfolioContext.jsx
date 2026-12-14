import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import axios from 'axios';
import { useAuth } from './AuthContext';

const PortfolioContext = createContext(null);

const STORAGE_KEY = 'portfolio-selection';
const ALL = ['utility', 'psp'];

const readStored = () => {
    try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return Array.isArray(parsed) ? parsed : null;
    } catch {
        return null;
    }
};

// Systemwide Utility / PSP selection. The server clamps it to what the user may
// access; the X-Portfolio header is set during render (not in an effect) so child
// pages' first fetches already carry it.
const PortfolioProvider = ({ children }) => {
    const { user } = useAuth();
    const [stored, setStored] = useState(readStored);

    const access = useMemo(() => ALL.filter(p => (user?.portfolio_access || ['utility']).includes(p)), [user]);
    const selected = useMemo(() => {
        const valid = (stored || []).filter(p => access.includes(p));
        return valid.length ? valid : access;
    }, [stored, access]);

    axios.defaults.headers.common['X-Portfolio'] = selected.join(',');

    const toggle = useCallback((portfolio) => {
        setStored(() => {
            const next = selected.includes(portfolio)
                ? selected.filter(p => p !== portfolio)
                : [...selected, portfolio];
            if (next.length === 0) return selected; // at least one must stay on
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
            return next;
        });
    }, [selected]);

    const value = useMemo(() => ({
        access,
        selected,
        hasBoth: access.length > 1,
        hasPsp: access.includes('psp'),
        // True when only PSP is in view (or is all the user has).
        pspOnly: selected.length === 1 && selected[0] === 'psp',
        // Changes whenever the selection does; used to remount pages so they refetch.
        key: selected.join(','),
        toggle,
    }), [access, selected, toggle]);

    return <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>;
};

const usePortfolio = () => {
    const ctx = useContext(PortfolioContext);
    if (!ctx) throw new Error('usePortfolio must be used within PortfolioProvider');
    return ctx;
};

export { PortfolioProvider, usePortfolio };
