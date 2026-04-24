import { Moon, SunMedium } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Tooltip from '../common/Tooltip';
import { useAuth } from '../../contexts/AuthContext';
import { useUi } from '../../contexts/UiContext';
import CompanyLogoLight from '../../utils/images/companylogo.svg';
import CompanyLogoDark from '../../utils/images/company_logo_dark.png';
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
    <header className="sticky top-0 z-20 h-16 border-b border-enterprise-line bg-white/95 shadow-sm backdrop-blur-lg dark:bg-slate-900/95">
      <div className="mx-auto flex h-full w-full items-center justify-between gap-3 px-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-44 shrink-0 items-center rounded-lg bg-white px-3 shadow-sm dark:bg-slate-950">
              <img
                src={darkMode ? CompanyLogoDark : CompanyLogoLight}
                alt="Hinduja Renewables"
                className="h-7 w-full object-contain object-left"
              />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[18px] font-semibold tracking-[-0.01em] text-enterprise-text">Risk Register</h1>
              <p className="hidden text-[11px] text-enterprise-muted sm:block">Finance Department MVP</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2" ref={panelRef}>
          <Tooltip text={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
            <button
              type="button"
              className="rounded-md border border-enterprise-line bg-slate-50 p-1.5 text-enterprise-muted transition hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Enable light mode' : 'Enable dark mode'}
            >
              {darkMode ? <SunMedium size={14} /> : <Moon size={14} />}
            </button>
          </Tooltip>




          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-enterprise-line bg-slate-50 align-middle transition hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700"
                aria-label="Open profile settings"
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-900">
                    {initialsFromName(user.name)}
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
