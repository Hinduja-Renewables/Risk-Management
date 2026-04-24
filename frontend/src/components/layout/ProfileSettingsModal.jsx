import { LogOut, UserRound } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const ProfileSettingsModal = ({ isOpen, onClose }) => {
  const { user, logout } = useAuth();
  const panelRef = useRef(null);

  const handleLogout = () => {
    logout();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="absolute right-0 top-[calc(100%+0.85rem)] z-40 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
      <div className="p-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-[16px] font-bold text-blue-900 dark:bg-blue-900/30 dark:text-blue-400">
            {initialsFromName(user?.name || user?.username)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold text-slate-900 dark:text-white">{user?.name || user?.username}</p>
            <p className="truncate text-[11px] text-slate-500">{user?.email || ''}</p>
            <p className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              {user?.isCEO ? 'Admin' : 'HOD/SPOC'}
            </p>
          </div>
        </div>
      </div>

      <div className="p-2">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-rose-50 dark:hover:bg-rose-950/30"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/40">
            <LogOut size={16} />
          </span>
          <span className="flex-1 text-[12px] font-bold text-rose-700">Sign out</span>
        </button>
      </div>
    </div>
  );
};

export default ProfileSettingsModal;
