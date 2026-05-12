import { useState } from 'react';
import Modal from './Modal';

const AdminPasswordModal = ({ isOpen, onClose, onConfirm, title = 'Verify Identity', message = 'Enter admin password to proceed with this sensitive action.' }) => {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) {
      setError('Password is required');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await onConfirm(password);
      setPassword('');
      onClose();
    } catch (err) {
      setError(err.message || 'Invalid password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} widthClass="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-[12px] text-enterprise-muted">{message}</p>
        
        {error && (
          <div className="rounded-md bg-rose-50 p-2 text-[12px] font-medium text-rose-700 dark:bg-rose-950/30 dark:text-rose-400">
            {error}
          </div>
        )}

        <div>
          <label className="field-label" htmlFor="admin-password">Password</label>
          <input
            id="admin-password"
            type="password"
            className="field-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            autoFocus
          />
        </div>

        <div className="flex justify-end gap-2">
          <button 
            type="button" 
            className="btn-secondary" 
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button 
            type="submit" 
            className="btn-danger"
            disabled={loading || !password}
          >
            {loading ? 'Verifying...' : 'Confirm'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default AdminPasswordModal;
