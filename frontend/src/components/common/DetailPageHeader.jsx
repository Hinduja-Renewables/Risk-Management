import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// Shared back-button + title header for the list->subpage detail views
// (Enterprise Risks, Historical Repository, Risk Matrix).
const DetailPageHeader = ({ title, subtitle, backTo, rightNode }) => {
    const navigate = useNavigate();
    return (
        <div className="mb-2 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
                <button
                    type="button"
                    onClick={() => (backTo ? navigate(backTo) : navigate(-1))}
                    className="shrink-0 p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    aria-label="Back"
                >
                    <ArrowLeft size={16} strokeWidth={2.5} />
                </button>
                <div className="min-w-0">
                    <h1 className="text-lg font-black text-slate-900 dark:text-white tracking-tight leading-none !mb-0 truncate">{title}</h1>
                    {subtitle && <p className="text-[11px] font-medium text-slate-500 !mt-0 !mb-0 leading-none mt-1 truncate">{subtitle}</p>}
                </div>
            </div>
            {rightNode && <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-start sm:justify-end">{rightNode}</div>}
        </div>
    );
};

export default DetailPageHeader;
