import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import Modal from './Modal';

// ponytail: bump APP_VERSION + RELEASE_NOTE per release to show the popup once to each returning user.
export const APP_VERSION = '2026.09.02';
const RELEASE_NOTE = 'Good news — this app is now available as a mobile app too!';
const UPCOMING_FEATURES = [
  'SSO login',
  'Email me my summary from the last digest',
  'You can also use this web app on mobile phones',
];
const STORAGE_KEY = 'seenReleaseVersion';

const ReleaseAnnouncement = () => {
  const { isAuthenticated } = useAuth();
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);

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
    setStep(0);
    try {
      localStorage.setItem(STORAGE_KEY, APP_VERSION);
    } catch {
      // ignore storage failures (private browsing, etc.)
    }
  };

  return (
    <Modal isOpen={show} onClose={dismiss} title="What's new" widthClass="max-w-md">
      {step === 0 ? (
        <>
          <p className="text-sm">{RELEASE_NOTE}</p>
          <button type="button" onClick={() => setStep(1)} className="btn-primary mt-4 w-full">
            Next
          </button>
        </>
      ) : (
        <>
          <p className="text-sm">There are three more features coming your way:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {UPCOMING_FEATURES.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          <button type="button" onClick={dismiss} className="btn-primary mt-4 w-full">
            Got it
          </button>
        </>
      )}
    </Modal>
  );
};

export default ReleaseAnnouncement;
