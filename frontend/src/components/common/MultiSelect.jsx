import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import clsx from 'clsx';

// Checkbox list behind a select-styled trigger, so a multi-pick field costs the
// same vertical space as a plain <select> instead of an always-open box.
const MultiSelect = ({
  options,
  selected,
  onChange,
  placeholder = '-- Choose --',
  emptyLabel = 'No options available',
  headerNode,
  openUp = false,
  columns = 1,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutside);
    return () => document.removeEventListener('mousedown', closeOnOutside);
  }, [open]);

  // Names read better than a count, but a selection can include options the
  // caller has filtered out of `options`, so fall back once they don't resolve.
  const named = selected.map((id) => options.find((option) => option.id === id)).filter(Boolean);
  const label = selected.length === 0
    ? placeholder
    : selected.length <= 2 && named.length === selected.length
      ? named.map((option) => option.label).join(', ')
      : `${selected.length} selected`;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="field-input flex items-center justify-between gap-2 text-left"
      >
        <span className={clsx('truncate', selected.length === 0 && 'text-slate-400')}>{label}</span>
        <ChevronDown
          size={16}
          className={clsx('shrink-0 text-slate-400 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div
          className={clsx(
            // w-max so a multi-column list can spill past the trigger rather
            // than squeezing its labels; min-w-full keeps it field-width.
            'absolute left-0 z-50 min-w-full w-max max-w-[28rem] max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-800 dark:bg-slate-900',
            openUp ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
        >
          {headerNode && (
            <div className="sticky -top-3 z-10 -mx-3 -mt-3 mb-2 border-b border-slate-100 bg-white px-3 pb-2 pt-3 dark:border-slate-800 dark:bg-slate-900">
              {headerNode}
            </div>
          )}
          <div className={clsx('grid gap-x-5 gap-y-2', columns === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
            {options.map((option) => (
              <label key={option.id} className="group flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 bg-white text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
                  checked={selected.includes(option.id)}
                  onChange={(event) => onChange(
                    event.target.checked
                      ? [...selected, option.id]
                      : selected.filter((id) => id !== option.id),
                  )}
                />
                <span className="text-sm font-medium tracking-tight text-slate-600 transition-colors group-hover:text-blue-600 dark:text-slate-400 dark:group-hover:text-blue-400">
                  {option.label}
                </span>
              </label>
            ))}
            {options.length === 0 && <p className="text-[11px] italic text-slate-400">{emptyLabel}</p>}
          </div>
        </div>
      )}
    </div>
  );
};

export default MultiSelect;
