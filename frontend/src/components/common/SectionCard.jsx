import { CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';

const SectionCard = ({
  title,
  rightNode,
  children,
  className = '',
  isCollapsible = false,
  isExpanded = true,
  onToggle,
  isCompleted = false,
}) => (
  <section className={`panel flex flex-col ${className}`}>
    <div
      className={`panel-heading flex items-center justify-between gap-2 ${
        isCollapsible ? 'cursor-pointer select-none transition-colors hover:bg-slate-100 dark:hover:bg-slate-800' : ''
      }`}
      onClick={isCollapsible ? onToggle : undefined}
    >
      <div className="flex items-center gap-2">
        {isCollapsible && isCompleted && <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />}
        <div>
          <h2 className="text-[13px] font-semibold text-enterprise-text">{title}</h2>
        </div>
      </div>
      <div className="flex items-center gap-3">
        {rightNode ? <div onClick={(e) => isCollapsible && e.stopPropagation()}>{rightNode}</div> : null}
        {isCollapsible ? (
          <button type="button" className="text-enterprise-muted hover:text-enterprise-text transition-transform">
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        ) : null}
      </div>
    </div>
    {(!isCollapsible || isExpanded) && <div className="p-3 pb-0 flex-1 flex flex-col">{children}</div>}
  </section>
);

export default SectionCard;
