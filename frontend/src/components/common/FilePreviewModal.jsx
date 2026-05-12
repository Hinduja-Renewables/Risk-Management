import { Download, Eye, X } from 'lucide-react';
import Modal from './Modal';

const FilePreviewModal = ({ isOpen, onClose, file }) => {
  if (!file) return null;

  const ext = (file.type || file.name?.split('.').pop() || '').toUpperCase();
  const isPDF = ext === 'PDF';
  const isImage = ['JPG', 'JPEG', 'PNG', 'GIF', 'BMP', 'WEBP', 'SVG'].includes(ext);
  const isMockUrl = !file.fileUrl || file.fileUrl.includes('mock');

  const renderPreview = () => {
    if (isMockUrl) {
      return (
        <div className="flex flex-col items-center gap-3 py-8">
          <Eye size={32} className="text-enterprise-muted" />
          <p className="text-base text-enterprise-muted">Preview not available in development mode.</p>
          <div className="rounded-md border border-enterprise-line bg-slate-50 p-4 text-[12px] w-full">
            <p><strong>Name:</strong> {file.name || 'Unnamed'}</p>
            <p><strong>Size:</strong> {file.size || 'Unknown'}</p>
            <p><strong>Type:</strong> {ext || 'Unknown'}</p>
            <p><strong>Uploaded By:</strong> {file.uploadedBy || 'N/A'}</p>
          </div>
        </div>
      );
    }

    if (isPDF) {
      return (
        <iframe
          src={file.fileUrl}
          className="h-[60vh] w-full rounded-md border border-enterprise-line"
          title={file.name || 'PDF Preview'}
        />
      );
    }

    if (isImage) {
      return (
        <div className="flex justify-center rounded-md border border-enterprise-line bg-slate-50 p-2">
          <img
            src={file.fileUrl}
            alt={file.name || 'Image Preview'}
            className="max-h-[60vh] max-w-full rounded object-contain"
          />
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center gap-3 py-8">
        <Eye size={32} className="text-enterprise-muted" />
        <p className="text-base text-enterprise-muted">Inline preview not supported for {ext} files.</p>
        <div className="rounded-md border border-enterprise-line bg-slate-50 p-4 text-[12px] w-full">
          <p><strong>Name:</strong> {file.name || 'Unnamed'}</p>
          <p><strong>Size:</strong> {file.size || 'Unknown'}</p>
          <p><strong>Type:</strong> {ext || 'Unknown'}</p>
        </div>
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={file.name ? `Preview — ${file.name}` : 'File Preview'}
    >
      <div className="space-y-3">
        {renderPreview()}

        <div className="flex items-center justify-between border-t border-enterprise-line pt-3">
          <span className="text-[12px] text-enterprise-muted">
            {file.size ? `${file.size}` : ''} {ext ? `• ${ext}` : ''}
          </span>
          <div className="flex gap-2">
            {file.fileUrl && !isMockUrl && (
              <a
                href={file.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={file.name}
                className="btn-primary text-[12px]"
              >
                <Download size={14} />
                Download
              </a>
            )}
            <button type="button" className="btn-secondary text-[12px]" onClick={onClose}>
              <X size={14} />
              Close
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default FilePreviewModal;
