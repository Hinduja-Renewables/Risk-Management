import { LogOut, Key, Camera, Moon, SunMedium } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../contexts/AuthContext';
import axios from 'axios';

const initialsFromName = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const ProfileSettingsModal = ({ isOpen, onClose, darkMode = false, toggleDarkMode = () => { } }) => {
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
        old_password: passwords.old,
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

  // Extract department names from departments_details or department_details
  const deptList = (user?.departments_details && user.departments_details.length > 0)
    ? user.departments_details.map(d => typeof d === 'object' ? d.name : d).filter(Boolean)
    : (user?.department_details?.name
        ? [user.department_details.name]
        : (Array.isArray(user?.departments) && user.departments.length > 0
            ? user.departments.map(d => typeof d === 'object' ? d.name : d).filter(Boolean)
            : []));

  const firstDept = deptList[0] || (user?.user?.is_superuser ? 'All Departments' : 'N/A');
  const extraCount = deptList.length > 1 ? deptList.length - 1 : 0;

  // Portalled to body like the notification panel: inside the header (z-20) the
  // sticky PageTitleBar (z-40) paints over this popup and clips its top.
  return createPortal(
    <div data-profile-panel className="fixed right-5 top-16 z-50 w-80 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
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
            <p className="truncate text-[12px] text-slate-500 mb-1.5">{user?.user?.email || 'No email provided'}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex rounded-full bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/50 px-2 py-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                {user?.role_details?.name || (user?.user?.is_superuser ? 'Super Admin' : 'Staff')}
              </span>

              {/* Department Badge with Multi-Department Hover Tooltip */}
              <div className="relative group/dept inline-flex">
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/60 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-default hover:bg-slate-200/80 dark:hover:bg-slate-700/80 transition-colors">
                  <span className="truncate max-w-[125px]" title={deptList.length === 1 ? firstDept : undefined}>{firstDept}</span>
                  {extraCount > 0 && (
                    <span className="inline-flex items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/60 px-1 py-0.2 text-[9px] font-black text-blue-700 dark:text-blue-300">
                      +{extraCount}
                    </span>
                  )}
                </span>

                {/* Styled Tooltip for Multiple Departments */}
                {deptList.length > 1 && (
                  <div className="absolute left-0 top-full mt-1.5 z-50 hidden group-hover/dept:block rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-2xl dark:border-slate-700 dark:bg-slate-800 min-w-[190px] max-w-[260px] pointer-events-none animate-fade-in">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-700/60">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Assigned Departments
                      </span>
                      <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded-full border border-blue-100 dark:border-blue-800/40">
                        {deptList.length}
                      </span>
                    </div>
                    <ul className="space-y-1.5 pt-2">
                      {deptList.map((dept, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-500 dark:bg-blue-400 shrink-0 mt-1" />
                          <span className="leading-tight">{dept}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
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
              {darkMode ? 'Light Mode' : 'Dark Mode'}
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
                placeholder="Current Password"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                value={passwords.old}
                onChange={(e) => setPasswords({ ...passwords, old: e.target.value })}
                autoComplete="current-password"
                required
              />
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
    </div>,
    document.body
  );
};

export default ProfileSettingsModal;
