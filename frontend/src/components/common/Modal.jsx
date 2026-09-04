import { X } from 'lucide-react';
import { createPortal } from 'react-dom';

const Modal = ({ isOpen, onClose, title, children, widthClass = 'max-w-2xl', hideCloseButton = false, noPadding = false }) => {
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
        className={`w-full ${widthClass} rounded-lg border border-enterprise-line dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-enterprise-line dark:border-slate-800 px-6 py-4 bg-slate-50/50 dark:bg-slate-800/50">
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
        <div className={`max-h-[85vh] overflow-auto text-slate-700 dark:text-slate-300 ${noPadding ? '' : 'px-6 py-5'}`}>{children}</div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return content;
  }

  return createPortal(content, document.body);
};

export default Modal;
