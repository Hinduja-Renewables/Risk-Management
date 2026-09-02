import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import Modal from './Modal';

// ponytail: bump APP_VERSION + RELEASE_NOTE per release to show the popup once to each returning user.
export const APP_VERSION = '2026.09.02';
const RELEASE_NOTE = 'The Risk Register UI has been enhanced with several new features and improvements.';
const STORAGE_KEY = 'seenReleaseVersion';

const ReleaseAnnouncement = () => {
  const { isAuthenticated } = useAuth();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    let seen = null;
    try {
      seen = localStorage.getItem(STORAGE_KEY);
    } catch {
      return;
    }
    if (seen !== APP_VERSION) setShow(true);
  }, [isAuthenticated]);

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(STORAGE_KEY, APP_VERSION);
    } catch {
      // ignore storage failures (private browsing, etc.)
    }
  };

  return (
    <Modal isOpen={show} onClose={dismiss} title="What's new" widthClass="max-w-md">
      <p className="text-sm">{RELEASE_NOTE}</p>
      <button type="button" onClick={dismiss} className="btn-primary mt-4 w-full">
        Got it
      </button>
    </Modal>
  );
};

export default ReleaseAnnouncement;
