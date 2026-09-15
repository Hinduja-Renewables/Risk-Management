import { X } from 'lucide-react';
import { createPortal } from 'react-dom';

// Widest popup width in the app -- every Modal renders at this width so
// popups read as one consistent size app-wide (narrower ones used to look
// like a different component).
const WIDEST_MODAL_WIDTH = 'max-w-6xl';

const Modal = ({ isOpen, onClose, title, children, footer, widthClass = WIDEST_MODAL_WIDTH, hideCloseButton = false, noPadding = false }) => {
  if (!isOpen) {
    return null;
  }

  const content = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`w-full ${widthClass} rounded-lg border border-enterprise-line dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden flex flex-col max-h-[85vh]`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-enterprise-line dark:border-slate-800 px-6 py-4 bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
          <h2 className="text-base font-normal text-enterprise-text dark:text-white">{title}</h2>
          {!hideCloseButton && (
            <button
              type="button"
              className="rounded-md p-1 text-enterprise-muted dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <div className={`overflow-auto text-slate-700 dark:text-slate-300 flex-1 ${noPadding ? '' : 'px-6 py-5'}`}>{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-enterprise-line dark:border-slate-800 px-6 py-4 bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return content;
  }

  return createPortal(content, document.body);
};

export default Modal;
