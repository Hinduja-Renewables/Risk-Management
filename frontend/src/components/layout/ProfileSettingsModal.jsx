import { LogOut, Key, Camera, Moon, SunMedium } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import axios from 'axios';

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const ProfileSettingsModal = ({ isOpen, onClose, darkMode = false, toggleDarkMode = () => {} }) => {
  const { user, logout, refreshUser } = useAuth();
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [passwords, setPasswords] = useState({ old: '', new: '', confirm: '' });
  const [passwordMessage, setPasswordMessage] = useState({ type: '', text: '' });

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          await axios.patch('/api/profiles/me/', {
            profile_picture: reader.result
          });
          await refreshUser();
        } catch (err) {
          console.error("Failed to update profile picture", err);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleLogout = () => {
    logout();
    onClose();
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (passwords.new !== passwords.confirm) {
      setPasswordMessage({ type: 'error', text: 'Passwords do not match' });
      return;
    }
    try {
      await axios.post('/api/profiles/change-password/', {
        new_password: passwords.new
      });
      setPasswordMessage({ type: 'success', text: 'Password updated successfully!' });
      setTimeout(() => {
        setShowPasswordForm(false);
        setPasswords({ old: '', new: '', confirm: '' });
        setPasswordMessage({ type: '', text: '' });
      }, 2000);
    } catch (err) {
      setPasswordMessage({ type: 'error', text: err.response?.data?.error || 'Failed to update password' });
    }
  };

  if (!isOpen) return null;

  const displayName = user?.user?.first_name 
    ? `${user.user.first_name} ${user.user.last_name}`
    : user?.user?.username || 'User';

  return (
    <div className="absolute right-0 top-[calc(100%+0.85rem)] z-40 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
      <div className="p-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="relative group cursor-pointer">
            {user?.profile_picture ? (
              <img 
                src={user.profile_picture} 
                alt="Profile" 
                className="h-12 w-12 rounded-full object-cover"
              />
            ) : (
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-[16px] font-bold text-blue-900 dark:bg-blue-900/30 dark:text-blue-400">
                {initialsFromName(displayName)}
              </span>
            )}
            {/* Option to edit profile picture */}
            <label className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white text-[9px] font-bold rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
              <Camera size={12} className="mb-0.5" />
              EDIT
              <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
            </label>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold text-slate-900 dark:text-white">{displayName}</p>
            <p className="truncate text-[12px] text-slate-500 mb-1">{user?.user?.email || 'No email provided'}</p>
            <div className="flex flex-wrap gap-1">
              <span className="inline-flex rounded-full bg-blue-50 dark:bg-blue-950/30 px-2 py-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                {user?.role_details?.name || 'Staff'}
              </span>
              <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                {user?.department_details?.name || 'N/A'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-2 space-y-1">
        {/* Option to edit password */}
        <div>
          <button
            type="button"
            onClick={toggleDarkMode}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              {darkMode ? <SunMedium size={16} /> : <Moon size={16} />}
            </span>
            <span className="flex-1 text-[12px] font-bold text-slate-700 dark:text-slate-300">
              {darkMode ? 'Light Mode' : 'Night Mode'}
            </span>
          </button>

          <div className="mx-3 my-1 h-px bg-slate-100 dark:bg-slate-800" />

          <button
            type="button"
            onClick={() => setShowPasswordForm(!showPasswordForm)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              <Key size={16} />
            </span>
            <span className="flex-1 text-[12px] font-bold text-slate-700 dark:text-slate-300">Change Password</span>
          </button>

          {showPasswordForm && (
            <form onSubmit={handlePasswordChange} className="mt-2 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl space-y-2 mx-1">
              <input
                type="password"
                placeholder="New Password"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                value={passwords.new}
                onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
                required
              />
              <input
                type="password"
                placeholder="Confirm Password"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                value={passwords.confirm}
                onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                required
              />
              {passwordMessage.text && (
                <p className={`text-[11px] font-semibold ${passwordMessage.type === 'error' ? 'text-rose-500' : 'text-emerald-500'}`}>
                  {passwordMessage.text}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-1.5 text-sm font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition"
              >
                Update Password
              </button>
            </form>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-rose-50 dark:hover:bg-rose-950/30"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/40">
            <LogOut size={16} />
          </span>
          <span className="flex-1 text-[12px] font-bold text-rose-700">Sign out</span>
        </button>
      </div>
    </div>
  );
};

export default ProfileSettingsModal;
