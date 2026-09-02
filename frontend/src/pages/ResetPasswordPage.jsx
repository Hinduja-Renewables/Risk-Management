import { KeyRound, ArrowLeft, CheckCircle } from 'lucide-react';
import { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { resetPassword, validateResetToken } from '../services/authService';

const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const uid = searchParams.get('uid');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tokenValid, setTokenValid] = useState(token && uid ? null : false);

  useEffect(() => {
    if (!token || !uid) return;
    validateResetToken(uid, token).then(setTokenValid);
  }, [token, uid]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!token || !uid) {
      setError('Invalid reset link. No token or user ID found.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const complexityRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;
    if (!complexityRegex.test(password)) {
      setError('Password must contain uppercase, lowercase, digit, and special character.');
      return;
    }

    setLoading(true);
    try {
      await resetPassword(uid, token, password);
      setSuccess(true);
      setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      setError(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  if (tokenValid === false) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-enterprise-line bg-white p-8 shadow-panel text-center">
          <p className="text-red-600 font-medium">
            {!token || !uid ? 'Invalid reset link.' : 'This password reset link has expired or has already been used.'}
          </p>
          <Link to="/forgot-password" className="mt-4 inline-block text-brand-600 text-base hover:underline">
            Request a new reset link
          </Link>
        </div>
      </div>
    );
  }

  if (tokenValid === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100">
        <p className="text-enterprise-muted">Checking your reset link...</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-enterprise-line bg-white p-8 shadow-panel">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-100">
            <KeyRound size={24} className="text-brand-600" />
          </div>
          <h1 className="text-xl font-bold text-enterprise-text">Reset Password</h1>
          <p className="mt-1 text-base text-enterprise-muted">Enter your new password below.</p>
        </div>

        {success ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100">
              <CheckCircle size={24} className="text-emerald-600" />
            </div>
            <p className="text-base text-emerald-700 font-medium">Password reset successfully! Redirecting to login...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-base text-red-700">
                {error}
              </div>
            )}
            <div>
              <label className="field-label mb-1 block">New Password</label>
              <input
                type="password"
                className="field-input w-full text-slate-800 dark:text-slate-800"
                placeholder="Min 8 chars, mixed case + special"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div>
              <label className="field-label mb-1 block">Confirm Password</label>
              <input
                type="password"
                className="field-input w-full text-slate-800 dark:text-slate-800"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <div className="rounded-md bg-slate-50 border border-enterprise-line px-3 py-2 text-[12px] text-enterprise-muted">
              Password must be 8+ characters with uppercase, lowercase, digit, and special character.
            </div>
            <button
              type="submit"
              className="btn-primary w-full justify-center py-2.5"
              disabled={loading}
            >
              {loading ? 'Resetting...' : 'Reset Password'}
            </button>
            <div className="text-center">
              <Link to="/login" className="inline-flex items-center gap-1 text-base text-enterprise-muted hover:text-brand-600">
                <ArrowLeft size={14} />
                Back to Login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPasswordPage;
