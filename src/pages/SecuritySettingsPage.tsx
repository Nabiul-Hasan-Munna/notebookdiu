
import React, { useEffect, useState } from 'react';
import { LockKeyhole, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../services/api';

const SecuritySettingsPage: React.FC = () => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const existing = document.getElementById('chathive-theme-css');

    if (!existing) {
      const link = document.createElement('link');
      link.id = 'chathive-theme-css';
      link.rel = 'stylesheet';
      link.href = '/chathive/assets/css/theme.min.css';
      document.head.appendChild(link);
    }

    return () => {
      document.getElementById('chathive-theme-css')?.remove();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (newPassword.length < 8) {
      setError('New password must contain at least 8 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    try {
      setLoading(true);

      const result = await api.changePassword({
        currentPassword,
        newPassword,
      });

      setMessage(result.message || 'Password updated successfully.');

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err.message || 'Unable to update password.');
    } finally {
      setLoading(false);
    }
  };

  const passwordField = (
    label: string,
    value: string,
    setter: (value: string) => void,
    visible: boolean,
    toggle: () => void,
    placeholder: string,
  ) => (
    <div className="mb-4">
      <label className="form-label fw-semibold">{label}</label>
      <div className="input-group">
        <input
          type={visible ? 'text' : 'password'}
          className="form-control"
          value={value}
          onChange={(e) => setter(e.target.value)}
          placeholder={placeholder}
          autoComplete="new-password"
          required
        />
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={toggle}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="container-fluid py-4">
      <div className="mb-4">
        <h2 className="fw-bold mb-1">Security Settings</h2>
        <p className="text-muted mb-0">
          Manage your account password and keep your account secure.
        </p>
      </div>

      <div className="row">
        <div className="col-12 col-xl-8">
          <div className="card border-0 shadow-sm">
            <div className="card-body p-4">
              <div className="d-flex align-items-center gap-3 mb-4">
                <div className="rounded-3 bg-primary bg-opacity-10 p-3 text-primary">
                  <LockKeyhole size={24} />
                </div>
                <div>
                  <h5 className="fw-bold mb-1">Change Password</h5>
                  <p className="text-muted small mb-0">
                    Choose a strong password that you don't use elsewhere.
                  </p>
                </div>
              </div>

              {message && (
                <div className="alert alert-success d-flex align-items-center gap-2">
                  <CheckCircle2 size={18} />
                  {message}
                </div>
              )}

              {error && (
                <div className="alert alert-danger d-flex align-items-center gap-2">
                  <AlertCircle size={18} />
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit}>
                {passwordField(
                  'Current Password',
                  currentPassword,
                  setCurrentPassword,
                  showCurrent,
                  () => setShowCurrent(!showCurrent),
                  'Enter your current password',
                )}

                {passwordField(
                  'New Password',
                  newPassword,
                  setNewPassword,
                  showNew,
                  () => setShowNew(!showNew),
                  'Enter your new password',
                )}

                {passwordField(
                  'Confirm New Password',
                  confirmPassword,
                  setConfirmPassword,
                  showConfirm,
                  () => setShowConfirm(!showConfirm),
                  'Re-enter your new password',
                )}

                <div className="small text-muted mb-4">
                  Your password must be between 8 and 128 characters.
                </div>

                <button
                  type="submit"
                  className="btn btn-primary px-4"
                  disabled={loading}
                >
                  {loading ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SecuritySettingsPage;
