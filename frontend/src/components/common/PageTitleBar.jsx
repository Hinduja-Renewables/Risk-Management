const PageTitleBar = ({ title, rightNode, sticky = false }) => (
  <div className={sticky ? 'sticky top-0 z-10 mb-3 bg-white dark:bg-slate-900 pb-2 pt-1' : 'mb-3'}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight text-enterprise-text">{title}</h1>
      </div>
      {rightNode ? <div className="flex max-w-full flex-wrap items-center justify-end gap-2">{rightNode}</div> : null}
    </div>
  </div>
);

export default PageTitleBar;
