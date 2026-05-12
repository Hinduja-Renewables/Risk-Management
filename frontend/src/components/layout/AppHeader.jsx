import { Moon, SunMedium } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Tooltip from '../common/Tooltip';
import { useAuth } from '../../contexts/AuthContext';
import { useUi } from '../../contexts/UiContext';
import ProfileSettingsModal from './ProfileSettingsModal';

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const AppHeader = () => {
  const { user } = useAuth();
  const { darkMode, toggleDarkMode } = useUi();
  const [profileOpen, setProfileOpen] = useState(false);
  const panelRef = useRef(null);


  useEffect(() => {
    const onDocumentClick = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', onDocumentClick);
    return () => {
      document.removeEventListener('mousedown', onDocumentClick);
    };
  }, []);



  return (
    <header className="sticky top-0 z-20 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 shadow-sm backdrop-blur-lg dark:bg-slate-950/95">
      <div className="mx-auto flex h-full w-full items-center justify-between gap-4 px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">Risk Register</h1>
              <p className="hidden text-[11px] font-bold text-slate-400 sm:block uppercase tracking-widest -mt-0.5">Enterprise Risk Management</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2" ref={panelRef}>
          <Tooltip text={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
            <button
              type="button"
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 p-2 text-slate-500 transition hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700 shadow-sm"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Enable light mode' : 'Enable dark mode'}
            >
              {darkMode ? <SunMedium size={16} /> : <Moon size={16} />}
            </button>
          </Tooltip>




          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 align-middle transition hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700 overflow-hidden shadow-sm"
                aria-label="Open profile settings"
              >
                {user?.profile_picture ? (
                  <img 
                    src={user.profile_picture} 
                    alt="Profile" 
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-[11px] font-black text-white">
                    {initialsFromName(user?.user?.first_name ? `${user.user.first_name} ${user.user.last_name || ''}` : user?.user?.username || '')}
                  </span>
                )}
              </button>

              <ProfileSettingsModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
