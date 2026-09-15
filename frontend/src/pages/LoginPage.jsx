import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getAzureAuthUrl, loginWithAzure, forgotPassword } from '../services/authService';
import { User, ArrowRight, ArrowLeft, Sparkles, Eye, EyeOff, Mail } from 'lucide-react';

import CompanyLogoLight from '../utils/images/companylogo.svg';

const LoginPage = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState('email'); // 'email', 'password', 'needs-setup'
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const { login, loginWithTokens } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const access = params.get('access');
    const refresh = params.get('refresh');
    const code = params.get('code');
    const error = params.get('error');

    if (error) {
      pushToast({
        type: 'error',
        title: 'Authentication Failed',
        message: error
      });
      navigate('/login');
    } else if (access || refresh) {
      const handleTokenLogin = async () => {
        try {
          setLoading(true);
          await loginWithTokens();
          pushToast({ type: 'success', title: 'Welcome!', message: 'Logged in with Microsoft successfully.' });
          navigate('/');
        } catch (err) {
          pushToast({ 
            type: 'error', 
            title: 'Authentication Failed', 
            message: 'Microsoft login session has timed out or is invalid. Please try again.' 
          });
          navigate('/login');
        } finally {
          setLoading(false);
        }
      };
      handleTokenLogin();
    } else if (code) {
      const handleCodeLogin = async () => {
        try {
          setLoading(true);
          await loginWithAzure(code);
          await loginWithTokens();
          pushToast({ type: 'success', title: 'Welcome!', message: 'Logged in with Microsoft successfully.' });
          navigate('/');
        } catch (err) {
          pushToast({ 
            type: 'error', 
            title: 'Authentication Failed', 
            message: err.message || 'Microsoft login failed. Please try again.' 
          });
          navigate('/login');
        } finally {
          setLoading(false);
        }
      };
      handleCodeLogin();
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

  const handleNext = async (e) => {
    e.preventDefault();
    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) return;
    
    setLoading(true);
    try {
      const res = await axios.post('/api/auth/check-user/', { identifier: trimmedIdentifier });
      if (!res.data.exists) {
        setStep('email');
        setPassword('');
        pushToast({
          type: 'error',
          title: 'No User Found',
          message: 'No user exists with that username or email.'
        });
      } else if (res.data.has_password) {
        setStep('password');
      } else {
        setStep('needs-setup');
      }
    } catch (err) {
      console.error("Identity verification failed:", err.response?.data || err.message);
      pushToast({ 
        type: 'error', 
        title: 'Error', 
        message: 'Could not verify identity. Please try again.' 
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedIdentifier = identifier.trim();
    setLoading(true);
    try {
      if (step === 'password') {
        const result = await login(trimmedIdentifier, password);
        pushToast({ type: 'success', title: result?.is_first_login ? 'Welcome!' : 'Welcome back!', message: 'Login successful.' });
        navigate('/');
      }
    } catch (err) {
      const responseData = err.response?.data;
      const httpStatus = err.response?.status;

      // DRF can return errors under various keys; normalize to a plain string
      const rawMessage =
        responseData?.error ||
        responseData?.detail ||
        responseData?.non_field_errors ||
        (typeof responseData === 'string' ? responseData : null);
      const apiMessage = Array.isArray(rawMessage) ? rawMessage.join(' ') : String(rawMessage ?? '');

      console.error('[Login Error]', { status: httpStatus, data: responseData, apiMessage });
      
      if (apiMessage && (apiMessage.includes('Password is not set') || apiMessage.includes('not set for this account'))) {
        setPassword('');
        setStep('needs-setup');
      } else {
        pushToast({
          type: 'error',
          title: httpStatus === 404 ? 'No User Found' : 'Authentication Failed',
          message: apiMessage || (httpStatus === 401 ? 'Incorrect password.' : 'Invalid credentials.')
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendSetup = async () => {
    setResending(true);
    try {
      await forgotPassword(identifier.trim());
      pushToast({ type: 'success', title: 'Email Sent', message: 'Check your inbox for a link to set your password.' });
    } catch (err) {
      pushToast({ type: 'error', title: 'Error', message: 'Failed to send setup email. Please try again.' });
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen h-full w-full overflow-hidden bg-white font-sans transition-colors duration-500">
      {/* Left Branding Section */}
      <div className="hidden lg:flex lg:w-[55%] relative flex-col justify-between p-16 text-white overflow-hidden bg-[#003465]">
        {/* Abstract Background Effect */}
        <div className="absolute inset-0 z-0">
          <div className="absolute top-[-10%] right-[-10%] w-[60%] h-[60%] rounded-full bg-blue-500/10 blur-[120px]"></div>
          <div className="absolute bottom-[-10%] left-[-10%] w-[60%] h-[60%] rounded-full bg-teal-500/10 blur-[120px]"></div>
          {/* Subtle grid pattern */}
          <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '40px 40px' }}></div>
        </div>

        <div className="relative z-10 animate-fade-in">
          <img 
            src={CompanyLogoLight} 
            alt="Hinduja Renewables" 
            className="h-12 w-auto brightness-0 invert" 
          />
        </div>

        <div className="relative z-10 max-w-2xl animate-slide-in" style={{ animationDelay: '0.2s' }}>
          <h1 className="text-[72px] font-bold leading-[1.1] mb-8 tracking-tight font-outfit text-white">
            Seeing the <br />
            <span className="text-[#15bba1]">future</span> in <br />
            <span className="text-[#15bba1]">nature.</span>
          </h1>
          <p className="text-xl text-blue-100/70 leading-relaxed max-w-lg font-light">
            Portfolio Risk Register is a unified enterprise platform to record, assess, and tracks organizational risks.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-6 text-[12px] font-medium text-blue-200/50 animate-fade-in" style={{ animationDelay: '0.4s' }}>
          <span>A Hinduja Group company</span>
          <span className="w-1 h-1 rounded-full bg-blue-200/20"></span>
          <span>hindujarenewables.com</span>
        </div>
      </div>

      {/* Right Authentication Section */}
      <div className="w-full lg:w-[45%] flex flex-col justify-center items-center p-8 lg:p-20 relative bg-white">
        <div className="w-full max-w-[400px] animate-slide-in">
          <div className="mb-12">
            <h2 className="text-4xl font-bold text-slate-900 mb-3 font-outfit">Welcome back!</h2>
            <p className="text-slate-500 font-light">Sign in to your account</p>
          </div>

          {step !== 'email' && (
            <button
              onClick={() => {
                setStep('email');
                setPassword('');
              }}
              className="mb-8 flex items-center gap-2 text-[11px] font-bold text-slate-400 hover:text-[#15bba1] transition-colors"
            >
              <ArrowLeft size={14} /> Back
            </button>
          )}

          {step === 'needs-setup' ? (
            <div className="space-y-6 animate-fade-in">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center gap-4">
                <div className="h-10 w-10 rounded-xl bg-white shadow-sm flex items-center justify-center text-[#15bba1]">
                  <Mail size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-bold text-slate-400 mb-0.5">Account</p>
                  <p className="text-base font-semibold text-slate-700 truncate">{identifier}</p>
                </div>
              </div>
              <p className="text-slate-500 font-light text-sm">
                This account doesn't have a password yet. Check your email for the link to set one, or resend it below.
              </p>
              <button
                type="button"
                disabled={resending}
                onClick={handleResendSetup}
                className="w-full bg-[#f0fdfa] text-[#15bba1] hover:bg-[#ccfbf1] font-bold py-5 rounded-2xl transition-all duration-300 active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-3 group shadow-sm"
              >
                <span className="text-base">{resending ? 'Sending...' : 'Resend Setup Email'}</span>
                {!resending && <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />}
              </button>
            </div>
          ) : (
            <form onSubmit={step === 'email' ? handleNext : handleSubmit} className="space-y-8">
              <div className="space-y-6">
                {step === 'email' ? (
                  <div className="space-y-3 group">
                    <label className="block text-[11px] font-bold text-slate-400 ml-1">Email address</label>
                    <div className="relative">
                      <input
                        type="text"
                        className="w-full pl-5 pr-12 py-4 bg-slate-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-[#15bba1]/20 transition-all text-base font-medium placeholder:text-slate-400 text-slate-800"
                        placeholder="email@hindujarenewables.com"
                        value={identifier}
                        onChange={e => setIdentifier(e.target.value)}
                        required
                        autoFocus
                      />
                      <div className="absolute right-5 top-1/2 -translate-y-1/2 text-purple-400 opacity-60">
                        <Sparkles size={18} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center gap-4 animate-fade-in">
                      <div className="h-10 w-10 rounded-xl bg-white shadow-sm flex items-center justify-center text-[#15bba1]">
                        <User size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] font-bold text-slate-400 mb-0.5">Authenticating as</p>
                        <p className="text-base font-semibold text-slate-700 truncate">{identifier}</p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="block text-[11px] font-bold text-slate-400 ml-1">Password</label>
                      <div className="relative group">
                        <input
                          type={showPassword ? "text" : "password"}
                          className="w-full pl-5 pr-12 py-4 bg-slate-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-[#15bba1]/20 transition-all text-base font-medium text-slate-800"
                          placeholder="••••••••"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          required
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-[#15bba1] transition-colors"
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#f0fdfa] text-[#15bba1] hover:bg-[#ccfbf1] font-bold py-5 rounded-2xl transition-all duration-300 active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-3 group shadow-sm"
              >
                <span className="text-base">
                  {loading ? 'Processing...' : (step === 'email' ? 'Next' : 'Sign In')}
                </span>
                {!loading && <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />}
              </button>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer group">
                  <div className="relative flex items-center justify-center">
                    <input type="checkbox" className="peer appearance-none w-5 h-5 border-2 border-slate-100 rounded-md checked:bg-[#15bba1] checked:border-[#15bba1] transition-all" />
                    <svg className="absolute w-3 h-3 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <span className="text-base text-slate-500 font-medium">Keep me signed in</span>
                </label>
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  className="text-base font-semibold text-[#15bba1] hover:text-[#129984] transition-colors"
                >
                  Forgot password?
                </button>
              </div>
            </form>
          )}

          {step === 'email' && (
            <div className="mt-10 animate-fade-in" style={{ animationDelay: '0.2s' }}>
              <div className="relative mb-10">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-100"></div>
                </div>
                <div className="relative flex justify-center text-[11px] font-bold">
                  <span className="bg-white px-4 text-slate-300">or</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleMicrosoftLogin}
                className="w-full bg-white hover:bg-slate-50 text-slate-700 font-semibold py-4 rounded-2xl border border-slate-100 transition-all duration-300 active:scale-[0.98] flex items-center justify-center gap-4 shadow-sm"
              >
                <svg width="20" height="20" viewBox="0 0 21 21" xmlns="http://www.w3.org/2000/svg">
                  <path d="M0 0H10V10H0V0Z" fill="#f25022" />
                  <path d="M11 0H21V10H11V0Z" fill="#7fba00" />
                  <path d="M0 11H10V21H0V11Z" fill="#00a4ef" />
                  <path d="M11 11H21V21H11V11Z" fill="#ffb900" />
                </svg>
                Sign in with Microsoft
              </button>
            </div>
          )}
        </div>

        {/* Mobile Footer */}
        <div className="lg:hidden mt-20 text-[11px] font-bold text-slate-400 text-center">
          <p>© Hinduja Renewables</p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
