import clsx from 'clsx';

const PageTitleBar = ({ title, subtitle, rightNode, sticky = false, forceRow = false }) => (
  <div className={clsx(
    "mb-2 pt-4",
    // position:sticky here conflicts with the fixed mobile bottom nav on some
    // mobile browsers (compositing bug, causes the nav to vanish mid-scroll) —
    // scope stickiness to desktop, where there's no fixed nav to fight with.
    // z-40: must clear DataTable's sticky th (z-10, or z-30 for frozen columns) so
    // dropdowns opened from the title bar (e.g. a multiselect filter) don't get
    // painted under the table header below -- both are position:sticky, so a tie
    // would otherwise go to whichever is later in the DOM (the table).
    sticky && "lg:sticky lg:top-0 z-40 bg-slate-50 dark:bg-slate-950 py-3 -mx-8 px-8 border-b border-slate-200/60 dark:border-slate-800/80"
  )}>
    <div className={clsx("flex justify-between gap-4", forceRow ? "flex-row items-center" : "flex-col sm:flex-row sm:items-center")}>
      <div>
        <h1 className="text-lg font-black text-slate-900 tracking-tight leading-none !mb-0">{title}</h1>
        {subtitle && <p className="text-[11px] font-medium text-slate-500 !mt-0 !mb-0 leading-none mt-1">{subtitle}</p>}
      </div>
      {rightNode && <div className={clsx("flex flex-wrap items-center gap-2", forceRow ? "shrink-0 justify-end" : "w-full sm:w-auto justify-start sm:justify-end")}>{rightNode}</div>}
    </div>
  </div>
);

export default PageTitleBar;
