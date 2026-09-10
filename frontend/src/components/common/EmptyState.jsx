const EmptyState = ({ title, description, action }) => (
  <div className="flex min-h-40 flex-col items-center justify-center rounded-md border border-dashed border-enterprise-line bg-slate-50 dark:bg-slate-800/30 p-6 text-center">
    <h3 className="text-base font-semibold text-enterprise-text">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-enterprise-muted">{description}</p>
    {action ? <div className="mt-3">{action}</div> : null}
  </div>
);

export default EmptyState;
