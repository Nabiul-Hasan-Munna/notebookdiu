
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const result = await api.forgotPassword(email.trim());
      setSuccess(result.message);
      setStep(2);
    } catch (err: any) {
      setError(err.message || 'Unable to send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const result = await api.verifyResetCode(email.trim(), code.trim());
      setSuccess(result.message);
      setStep(3);
    } catch (err: any) {
      setError(err.message || 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const result = await api.resetPassword(
        email.trim(),
        code.trim(),
        password
      );

      setSuccess(result.message);

      setTimeout(() => {
        navigate('/login', { replace: true });
      }, 1800);
    } catch (err: any) {
      setError(err.message || 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition';

  const buttonClass =
    'w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold transition';

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600/20 text-blue-400 text-2xl font-bold mb-4">
            U
          </div>

          <h1 className="text-3xl font-bold text-white">
            UniverseDIU
          </h1>

          <p className="text-slate-400 mt-2">
            Reset your account password
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-7 shadow-xl">

          <div className="flex items-center justify-between mb-7">
            {[1, 2, 3].map((item) => (
              <div key={item} className="flex items-center flex-1">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center font-semibold ${
                  step >= item
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-500'
                }`}>
                  {item}
                </div>

                {item !== 3 && (
                  <div className={`h-1 flex-1 mx-2 rounded ${
                    step > item ? 'bg-blue-600' : 'bg-slate-800'
                  }`} />
                )}
              </div>
            ))}
          </div>

          {step === 1 && (
            <>
              <h2 className="text-xl font-bold text-white mb-2">
                Forgot Password?
              </h2>

              <p className="text-sm text-slate-400 mb-6">
                Enter your registered DIU email address. We'll send you a
                password reset code.
              </p>

              <form onSubmit={handleSendCode} className="space-y-4">
                <div>
                  <label className="block text-sm text-slate-300 mb-2">
                    DIU Email Address
                  </label>

                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="yourname@diu.edu.bd"
                    className={inputClass}
                  />
                </div>

                <button disabled={loading} className={buttonClass}>
                  {loading ? 'Sending...' : 'Send Reset Code'}
                </button>
              </form>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="text-xl font-bold text-white mb-2">
                Verify Your Email
              </h2>

              <p className="text-sm text-slate-400 mb-6">
                Enter the six-digit code sent to {email}.
              </p>

              <form onSubmit={handleVerifyCode} className="space-y-4">
                <div>
                  <label className="block text-sm text-slate-300 mb-2">
                    Verification Code
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    pattern="[0-9]{6}"
                    required
                    value={code}
                    onChange={(e) =>
                      setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="000000"
                    className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
                  />
                </div>

                <button disabled={loading} className={buttonClass}>
                  {loading ? 'Verifying...' : 'Verify Code'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setCode('');
                  setError('');
                  setSuccess('');
                }}
                className="w-full mt-4 text-sm text-blue-400 hover:text-blue-300"
              >
                Change Email Address
              </button>
            </>
          )}

          {step === 3 && (
            <>
              <h2 className="text-xl font-bold text-white mb-2">
                Create New Password
              </h2>

              <p className="text-sm text-slate-400 mb-6">
                Choose a strong password for your account.
              </p>

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-sm text-slate-300 mb-2">
                    New Password
                  </label>

                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-sm text-slate-300 mb-2">
                    Confirm New Password
                  </label>

                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className={inputClass}
                  />
                </div>

                <button disabled={loading} className={buttonClass}>
                  {loading ? 'Updating...' : 'Reset Password'}
                </button>
              </form>
            </>
          )}

          {error && (
            <div className="mt-5 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              {error}
            </div>
          )}

          {success && (
            <div className="mt-5 p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-sm">
              {success}
            </div>
          )}

          <div className="mt-7 pt-5 border-t border-slate-800 text-center">
            <Link
              to="/login"
              className="text-sm text-blue-400 hover:text-blue-300"
            >
              ← Back to Login
            </Link>
          </div>

        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          © DIUNOTEBOOK — University Knowledge Platform
        </p>

      </div>
    </div>
  );
};
