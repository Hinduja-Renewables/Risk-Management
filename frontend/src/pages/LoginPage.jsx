import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useUi } from '../contexts/UiContext';
import { getAzureAuthUrl } from '../services/authService';
import { Shield, Lock, User, ArrowRight, Moon, SunMedium } from 'lucide-react';

import CompanyLogoLight from '../utils/images/companylogo.svg';
import CompanyLogoDark from '../utils/images/company_logo_dark.png';

const LoginPage = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, loginWithTokens } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const access = params.get('access');
    const refresh = params.get('refresh');

    if (access && refresh) {
      loginWithTokens({ access, refresh });
      navigate('/dashboard');
      pushToast({ type: 'success', title: 'Welcome!', message: 'Logged in with Microsoft successfully.' });
    }
  }, [location, navigate, pushToast, loginWithTokens]);


  const handleMicrosoftLogin = async () => {
    try {
      const authUrl = await getAzureAuthUrl();
      window.location.href = authUrl;
    } catch (err) {
      pushToast({ type: 'error', title: 'Login Error', message: 'Failed to initiate Microsoft login.' });
    }
  };


  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(username, password);
      pushToast({ type: 'success', title: 'Welcome back!', message: 'Login successful.' });
      navigate('/dashboard');
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Login Failed',
        message: err.response?.data?.detail || 'Invalid username or password.'
      });
    } finally {
      setLoading(false);
    }
  };

  const { darkMode, toggleDarkMode } = useUi();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 bg-[radial-gradient(circle_at_top_right,rgba(51,102,153,0.1),transparent)] transition-colors duration-300 relative">
      {/* Theme Toggle for Login Page */}
      <button
        onClick={toggleDarkMode}
        className="absolute top-6 right-6 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
      >
        {darkMode ? <SunMedium size={20} /> : <Moon size={20} />}
      </button>

      <div className="w-full max-w-md animate-slide-in">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden transition-all duration-300">
          <div className="pt-12 pb-4 text-center bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800">
            <div className="inline-flex h-14 w-auto items-center justify-center mb-6">
              <img src={darkMode ? CompanyLogoDark : CompanyLogoLight} alt="Logo" className="h-full w-auto object-contain" />
            </div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight uppercase">Risk Management</h1>
            <p className="text-slate-500 dark:text-slate-400 text-[10px] mt-2 font-bold uppercase tracking-[0.2em]">Enterprise Oversight Portal</p>
          </div>

          <form onSubmit={handleSubmit} className="p-8 space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 px-1">Identity</label>
                <div className="relative group">
                  <User size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                  <input
                    type="text"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 dark:focus:border-blue-400 transition-all text-sm font-medium dark:text-white"
                    placeholder="Username"
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 px-1">Security Key</label>
                <div className="relative group">
                  <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                  <input
                    type="password"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 dark:focus:border-blue-400 transition-all text-sm font-medium dark:text-white"
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white font-black py-4 rounded-xl transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2 group shadow-xl uppercase tracking-widest text-xs"
            >
              {loading ? 'Authenticating...' : (
                <>
                  Login
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800"></div>
              </div>
              <div className="relative flex justify-center text-[10px] font-black uppercase tracking-widest">
                <span className="bg-white dark:bg-slate-900 px-3 text-slate-400 dark:text-slate-500">Corporate Login</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleMicrosoftLogin}
              className="w-full bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-white font-bold py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 transition-all active:scale-[0.98] flex items-center justify-center gap-3 shadow-sm text-sm"
            >
              <svg width="18" height="18" viewBox="0 0 21 21" xmlns="http://www.w3.org/2000/svg">
                <path d="M0 0H10V10H0V0Z" fill="#f25022" />
                <path d="M11 0H21V10H11V0Z" fill="#7fba00" />
                <path d="M0 11H10V21H0V11Z" fill="#00a4ef" />
                <path d="M11 11H21V21H11V11Z" fill="#ffb900" />
              </svg>
              Sign in with Microsoft
            </button>
          </form>

          <div className="p-6 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 text-center space-y-1">
            <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-[0.2em]">All rights reserved © Hinduja Renewables</p>
            <p className="text-[8px] text-slate-300 dark:text-slate-600 font-black uppercase tracking-tighter">v1.0.0</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
