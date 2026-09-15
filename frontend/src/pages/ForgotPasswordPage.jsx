import { Mail, ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../services/authService';

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email) return;

    setLoading(true);
    try {
      await forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err.message || 'Failed to send reset link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-enterprise-line bg-white p-8 shadow-panel">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-100">
            <Mail size={24} className="text-brand-600" />
          </div>
          <h1 className="text-xl font-bold text-enterprise-text">Forgot Password</h1>
          <p className="mt-1 text-base text-enterprise-muted">
            Enter your email and we'll send you a reset link.
          </p>
        </div>

        {sent ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-base text-emerald-800">
              <strong>Check your email.</strong> If an account exists with that address, a password reset link has been sent. The link expires in 30 minutes.
            </div>
            <div className="text-center">
              <Link to="/login" className="inline-flex items-center gap-1 text-base font-medium text-brand-600 hover:text-brand-700">
                <ArrowLeft size={14} />
                Back to Login
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-base text-red-700">
                {error}
              </div>
            )}
            <div>
              <label className="field-label mb-1 block">Email Address</label>
              <input
                type="email"
                className="field-input w-full text-slate-800 dark:text-slate-800"
                placeholder="name@hindujarenewables.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="btn-primary w-full justify-center py-2.5"
              disabled={loading || !email}
            >
              {loading ? 'Sending...' : 'Send Reset Link'}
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

export default ForgotPasswordPage;
