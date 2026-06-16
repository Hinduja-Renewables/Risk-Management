import clsx from 'clsx';

const PageTitleBar = ({ title, subtitle, rightNode, sticky = false }) => (
  <div className={clsx(
    "mb-2 pt-4",
    sticky && "sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 py-3 -mx-8 px-8 border-b border-slate-200/60 dark:border-slate-800/80"
  )}>
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 className="text-lg font-black text-slate-900 tracking-tight leading-none !mb-0">{title}</h1>
        {subtitle && <p className="text-[11px] font-medium text-slate-500 !mt-0 !mb-0 leading-none mt-1">{subtitle}</p>}
      </div>
      {rightNode && <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-start sm:justify-end">{rightNode}</div>}
    </div>
  </div>
);

export default PageTitleBar;
