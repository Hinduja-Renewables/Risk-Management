import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import SectionCard from './SectionCard';

// SectionCard variant for dashboard charts: adds a fullscreen button to the
// header that reopens the same title/rightNode/children in a large popup.
const GraphCard = ({ title, rightNode, children, className, ...rest }) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  return (
    <>
      <SectionCard
        title={title}
        className={className}
        rightNode={
          <div className="flex items-center gap-2">
            {rightNode}
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="View fullscreen"
              aria-label="View fullscreen"
            >
              <Maximize2 size={14} />
            </button>
          </div>
        }
        {...rest}
      >
        {children}
      </SectionCard>

      {isFullscreen && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setIsFullscreen(false)}
        >
          <div
            className="w-full h-full max-w-[1800px] max-h-[92vh] bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2">{title}</div>
              <div className="flex items-center gap-3">
                {rightNode}
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  aria-label="Exit fullscreen"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            {/* first child is the chart/table; stretch it so fullscreen actually fills */}
            <div className="flex-1 min-h-0 overflow-auto p-6 flex flex-col [&>*:first-child]:flex-1 [&>*:first-child]:min-h-0">
              {children}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default GraphCard;
