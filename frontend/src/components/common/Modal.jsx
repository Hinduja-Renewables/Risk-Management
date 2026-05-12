import { X } from 'lucide-react';
import { createPortal } from 'react-dom';

const Modal = ({ isOpen, onClose, title, children, widthClass = 'max-w-2xl' }) => {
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
        className={`w-full ${widthClass} rounded-lg border border-enterprise-line bg-white shadow-xl`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-enterprise-line px-4 py-3">
          <h2 className="text-base font-semibold text-enterprise-text">{title}</h2>
          <button
            type="button"
            className="rounded-md p-1 text-enterprise-muted transition hover:bg-slate-100"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <div className="max-h-[72vh] overflow-auto px-4 py-3">{children}</div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return content;
  }

  return createPortal(content, document.body);
};

export default Modal;
