import clsx from 'clsx';

const PageTitleBar = ({ title, subtitle, rightNode, sticky = false }) => (
  <div className={clsx(
    "mb-2",
    sticky && "sticky top-0 z-10 bg-slate-50/80 backdrop-blur-md py-1"
  )}>
    <div className="flex items-center justify-between gap-4">
      <div>
        <h1 className="text-lg font-black text-slate-900 tracking-tight leading-none mb-0">{title}</h1>
        {subtitle && <p className="text-[10px] font-medium text-slate-500 mt-1.5 leading-none uppercase tracking-wider">{subtitle}</p>}
      </div>
      {rightNode && <div className="flex items-center gap-2">{rightNode}</div>}
    </div>
  </div>
);

export default PageTitleBar;
