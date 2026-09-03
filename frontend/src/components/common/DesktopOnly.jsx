import { Monitor } from 'lucide-react';
import useIsDesktop from '../../hooks/useIsDesktop';

const DesktopOnly = ({ children }) => {
    const isDesktop = useIsDesktop();

    if (isDesktop) return children;

    return (
        <div className="flex flex-col items-center justify-center text-center px-6 py-24 gap-4">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 flex items-center justify-center">
                <Monitor size={28} className="text-indigo-500" strokeWidth={1.75} />
            </div>
            <div>
                <p className="text-base font-bold text-slate-700 dark:text-slate-200">Only Accessible on Computer</p>
                <p className="text-sm text-slate-400 mt-1">Open this page on a desktop or laptop to continue.</p>
            </div>
        </div>
    );
};

export default DesktopOnly;
