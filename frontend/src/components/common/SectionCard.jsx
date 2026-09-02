import { CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import clsx from 'clsx';

const SectionCard = ({
  title,
  rightNode,
  children,
  className = '',
  isCollapsible = false,
  isExpanded = true,
  onToggle,
  isCompleted = false,
  noPadding = false,
  centerTitle = false,
}) => (
  <section className={`panel flex flex-col ${className}`}>
    {(title || rightNode || isCollapsible) && (
      <div
        className={clsx(
          "panel-heading gap-2",
          centerTitle
            ? "grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center"
            : "flex flex-col sm:flex-row sm:items-center justify-between sm:gap-2",
          isCollapsible && "cursor-pointer select-none transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        )}
        onClick={isCollapsible ? onToggle : undefined}
      >
        {centerTitle && <div className="hidden sm:block" />}
        <div className={clsx("flex items-center gap-2", centerTitle && "justify-center")}>
          {isCollapsible && isCompleted && <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />}
          {title && (
            <div className="py-0.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h2>
            </div>
          )}
        </div>
        <div className={clsx("flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end", centerTitle && "sm:justify-self-end")}>
          {rightNode ? <div className="text-[11px] w-full sm:w-auto" onClick={(e) => isCollapsible && e.stopPropagation()}>{rightNode}</div> : null}
          {isCollapsible ? (
            <button type="button" className="text-slate-400 hover:text-slate-900 transition-transform">
              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          ) : null}
        </div>
      </div>
    )}
    {(!isCollapsible || isExpanded) && <div className={clsx("flex-1 flex flex-col min-h-0", !noPadding && "p-3")}>{children}</div>}
  </section>
);

export default SectionCard;
