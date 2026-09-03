import { useEffect, useState } from 'react';

// Matches the codebase's existing Tailwind `lg` breakpoint (1024px) used by
// AppSidebar/MobileNav for CSS-only mobile/desktop switches. This is the one
// place a JS check is needed instead, so heavy admin pages don't mount/fetch
// on mobile at all.
const QUERY = '(min-width: 1024px)';

export default function useIsDesktop() {
    const [isDesktop, setIsDesktop] = useState(
        () => typeof window !== 'undefined' && window.matchMedia(QUERY).matches
    );

    useEffect(() => {
        const mql = window.matchMedia(QUERY);
        const onChange = (e) => setIsDesktop(e.matches);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, []);

    return isDesktop;
}
