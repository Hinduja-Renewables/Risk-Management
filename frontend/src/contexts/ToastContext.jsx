import { CheckCircle2, Info, TriangleAlert, X, XCircle } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);

const ICONS = {
  success: CheckCircle2,
  info: Info,
  warning: TriangleAlert,
  error: XCircle,
};

const STYLES = {
  success: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  info: 'border-blue-300 bg-blue-50 text-blue-900',
  warning: 'border-amber-300 bg-amber-50 text-amber-900',
  error: 'border-rose-300 bg-rose-50 text-rose-900',
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  // Two steps: flag the toast as leaving so it can play its exit animation,
  // then drop it once the animation has run.
  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 260);
  }, []);

  const pushToast = useCallback(
    ({ type = 'info', title, message, duration = 3200 }) => {
      const id = typeof crypto.randomUUID === 'function' 
        ? crypto.randomUUID() 
        : Math.random().toString(36).substring(2, 11);
      setToasts((prev) => [...prev, { id, type, title, message }]);

      window.setTimeout(() => {
        dismissToast(id);
      }, duration);
    },
    [dismissToast],
  );

  const value = useMemo(() => ({ pushToast, dismissToast }), [pushToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-3 top-3 z-[10000] space-y-2">
        {toasts.map((toast) => {
          const Icon = ICONS[toast.type] || Info;

          return (
            <div
              key={toast.id}
              onClick={() => dismissToast(toast.id)}
              className={`pointer-events-auto min-w-72 max-w-sm rounded-md border px-3 py-2 shadow-panel cursor-pointer transition-all hover:opacity-90 ${
                toast.leaving ? 'animate-toast-out' : 'animate-toast-in'
              } ${STYLES[toast.type] || STYLES.info}`}
              role="status"
            >
              <div className="flex items-start gap-2">
                <Icon size={15} className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold">{toast.title || 'Alert'}</p>
                  {toast.message ? <p className="text-[12px]">{toast.message}</p> : null}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissToast(toast.id);
                  }}
                  className="rounded p-0.5 hover:bg-black/5 shrink-0"
                  aria-label="Dismiss alert"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error('useToast must be used within ToastProvider');
  }

  return context;
};
