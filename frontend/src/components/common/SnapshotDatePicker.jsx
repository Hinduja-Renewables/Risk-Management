import { useEffect, useMemo, useState, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const pad2 = (n) => String(n).padStart(2, '0');
const toDateString = (year, monthIndex, day) => `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;

/**
 * A day-grid date picker that only allows selecting dates present in `availableDates`.
 * Used for snapshot browsing, where only dates with an actual RiskSnapshot are meaningful.
 *
 * The dropdown panel is rendered via a portal to document.body and positioned from the
 * trigger button's bounding rect, since this picker is also used inside modals whose
 * scrollable content wrapper would otherwise clip an absolutely-positioned panel.
 */
const SnapshotDatePicker = ({ value, onChange, availableDates = [], placeholder = 'Select date' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [panelPos, setPanelPos] = useState(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);

  const availableSet = useMemo(() => new Set(availableDates), [availableDates]);

  const initialFocusDate = useMemo(() => {
    if (value) return new Date(`${value}T00:00:00`);
    if (availableDates.length > 0) {
      const sorted = [...availableDates].sort();
      return new Date(`${sorted[sorted.length - 1]}T00:00:00`);
    }
    return new Date();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [browsedYear, setBrowsedYear] = useState(initialFocusDate.getFullYear());
  const [browsedMonth, setBrowsedMonth] = useState(initialFocusDate.getMonth());

  useEffect(() => {
    if (value) {
      const parsed = new Date(`${value}T00:00:00`);
      setBrowsedYear(parsed.getFullYear());
      setBrowsedMonth(parsed.getMonth());
    }
  }, [value]);

  useLayoutEffect(() => {
    if (!isOpen || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setPanelPos({ top: rect.bottom + 8, left: rect.left, width: rect.width });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event) => {
      const clickedButton = buttonRef.current && buttonRef.current.contains(event.target);
      const clickedPanel = panelRef.current && panelRef.current.contains(event.target);
      if (!clickedButton && !clickedPanel) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const goToPrevMonth = () => {
    if (browsedMonth === 0) {
      setBrowsedMonth(11);
      setBrowsedYear((y) => y - 1);
    } else {
      setBrowsedMonth((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (browsedMonth === 11) {
      setBrowsedMonth(0);
      setBrowsedYear((y) => y + 1);
    } else {
      setBrowsedMonth((m) => m + 1);
    }
  };

  const handleDayClick = (dateStr) => {
    if (!availableSet.has(dateStr)) return;
    onChange(dateStr);
    setIsOpen(false);
  };

  const getDisplayLabel = () => {
    if (!value) return placeholder;
    const parsed = new Date(`${value}T00:00:00`);
    return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const daysInMonth = new Date(browsedYear, browsedMonth + 1, 0).getDate();
  const firstWeekday = new Date(browsedYear, browsedMonth, 1).getDay();
  const leadingBlanks = Array.from({ length: firstWeekday });
  const dayCells = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="relative inline-block w-full">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all text-sm font-normal text-slate-700 dark:text-slate-200 min-w-[180px]"
      >
        <span className="flex items-center gap-2">
          <Calendar size={15} className="text-slate-400 dark:text-slate-500" />
          <span className="font-semibold">{getDisplayLabel()}</span>
        </span>
      </button>

      {isOpen && panelPos && createPortal(
        <div
          ref={panelRef}
          style={{ position: 'fixed', top: panelPos.top, left: panelPos.left }}
          className="z-[10000] w-72 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl animate-slide-in"
        >
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={goToPrevMonth}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
            >
              <ChevronLeft size={16} className="text-slate-600 dark:text-slate-400" />
            </button>
            <span className="text-sm font-black text-slate-800 dark:text-white">
              {MONTH_NAMES[browsedMonth]} {browsedYear}
            </span>
            <button
              type="button"
              onClick={goToNextMonth}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
            >
              <ChevronRight size={16} className="text-slate-600 dark:text-slate-400" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="text-center text-[10px] font-bold text-slate-400 py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {leadingBlanks.map((_, i) => (
              <div key={`blank-${i}`} />
            ))}
            {dayCells.map((day) => {
              const dateStr = toDateString(browsedYear, browsedMonth, day);
              const isAvailable = availableSet.has(dateStr);
              const isSelected = value === dateStr;
              return (
                <button
                  key={dateStr}
                  type="button"
                  disabled={!isAvailable}
                  onClick={() => handleDayClick(dateStr)}
                  className={`aspect-square rounded-lg text-[12px] font-bold transition-all duration-150 ${
                    isSelected
                      ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/10'
                      : isAvailable
                        ? 'text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 cursor-pointer'
                        : 'text-slate-300 dark:text-slate-700 opacity-40 cursor-not-allowed'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {availableDates.length === 0 && (
            <p className="mt-3 text-[11px] text-slate-400 text-center">No snapshot dates available.</p>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};

export default SnapshotDatePicker;
