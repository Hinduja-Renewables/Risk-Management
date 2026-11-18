import { useState } from 'react';
import Modal from './Modal';

// Shared bulk-edit dialog. Only fields the user fills in are applied, so every
// field starts as "no change". fields: [{ key, label, type: 'select'|'text'|'date', options: [{value,label}] }]
const BulkEditModal = ({ isOpen, onClose, count, fields, onApply, applying = false }) => {
  const [values, setValues] = useState({});
  const changes = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== '' && v != null));
  const hasChanges = Object.keys(changes).length > 0;

  const close = () => { setValues({}); onClose(); };
  const submit = async () => { if (await onApply(changes) !== false) close(); };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={`Bulk edit ${count} ${count === 1 ? 'risk' : 'risks'}`}
      widthClass="max-w-xl"
      footer={
        <>
          <button type="button" onClick={close} className="btn-secondary">Cancel</button>
          <button type="button" onClick={submit} disabled={!hasChanges || applying} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
            {applying ? 'Applying...' : `Apply to ${count}`}
          </button>
        </>
      }
    >
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Only the fields you fill in are changed on every selected risk; blank fields are left as they are.</p>
      <div className="space-y-4">
        {fields.map((f) => (
          <div key={f.key}>
            <label className="field-label">{f.label}</label>
            {f.type === 'select' ? (
              <select className="field-input" value={values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                <option value="">— No change —</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input
                type={f.type === 'date' ? 'date' : 'text'}
                className="field-input"
                placeholder="— No change —"
                value={values[f.key] ?? ''}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              />
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
};

export default BulkEditModal;
