import { UploadCloud } from 'lucide-react';
import { useRef } from 'react';

const FileUploadPlaceholder = ({ label = 'Upload File', onAdd }) => {
  const inputRef = useRef(null);

  const handleChange = (e) => {
    const file = e.target.files?.[0];
    if (file && onAdd) {
      onAdd(file, label);
      e.target.value = ''; // Reset so same file can be selected again
    }
  };

  return (
    <>
      <button
        type="button"
        className="flex w-full items-center justify-between rounded-md border border-dashed border-enterprise-line bg-slate-50 px-3 py-2 text-left text-[12px] text-enterprise-muted transition hover:border-brand-300 hover:bg-brand-50"
        onClick={() => inputRef.current?.click()}
      >
        <span>{label}</span>
        <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
          <UploadCloud size={14} />
          Select File
        </span>
      </button>
      <input 
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={handleChange}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
      />
    </>
  );
};

export default FileUploadPlaceholder;
