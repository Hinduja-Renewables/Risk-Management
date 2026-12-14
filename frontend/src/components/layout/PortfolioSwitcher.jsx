import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import clsx from 'clsx';
import { usePortfolio } from '../../contexts/PortfolioContext';

const OPTIONS = [
  { id: 'utility', label: 'Utility', hint: 'Solar, wind & hybrid' },
  { id: 'psp', label: 'PSP', hint: 'PSP projects only' },
];

// Only rendered for users who have access to both portfolios.
const PortfolioSwitcher = () => {
  const { hasBoth, selected, toggle } = usePortfolio();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (!hasBoth) return null;

  const label = selected.length === 2 ? 'Utility + PSP' : selected[0] === 'psp' ? 'PSP' : 'Utility';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-[12px] font-bold text-slate-700 shadow-sm transition hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {label}
        <ChevronDown size={14} className={clsx('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-md border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          {OPTIONS.map(opt => {
            const checked = selected.includes(opt.id);
            return (
              <label key={opt.id} className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  checked={checked}
                  // The last ticked box can't be cleared -- one portfolio is always in view.
                  disabled={checked && selected.length === 1}
                  onChange={() => toggle(opt.id)}
                />
                <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                  {opt.label}
                  <span className="block text-[11px] font-normal text-slate-400">{opt.hint}</span>
                </span>
                {checked && <Check size={14} className="ml-auto mt-0.5 text-blue-600" />}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PortfolioSwitcher;
