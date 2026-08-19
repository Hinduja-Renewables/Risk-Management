import { ChevronLeft, ChevronRight } from 'lucide-react';

const Pagination = ({ page, totalPages, onPageChange, total, pageSize = 25 }) => {
  if (totalPages <= 1) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex items-center justify-between px-4 py-2 border-t border-enterprise-line bg-slate-50 dark:bg-slate-800/30 text-[11px] text-enterprise-muted shrink-0 rounded-b-xl">
      <span>Showing {start}-{end} of {total}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="btn-secondary !h-7 !px-2 disabled:opacity-40"
        >
          <ChevronLeft size={13} />
        </button>
        <span className="px-2 font-medium text-enterprise-text">Page {page} of {totalPages}</span>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="btn-secondary !h-7 !px-2 disabled:opacity-40"
        >
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
};

export default Pagination;
