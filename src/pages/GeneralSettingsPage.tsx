
import React, { useEffect, useState } from 'react';
import { Camera, UserRound, Save, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/layout/Navbar';

const GeneralSettingsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();

  const [form, setForm] = useState({
    name: '',
    bio: '',
    phone: '',
    location: '',
    website: '',
    linkedin_url: '',
    github_url: '',
    profile_visibility: 'PUBLIC' as 'PUBLIC' | 'PRIVATE',
    show_email: true,
    show_student_id: true,
  });

  const [avatar, setAvatar] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [cover, setCover] = useState<File | null>(null);
const [coverPreview, setCoverPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;

    setForm({
      name: user.name || '',
      bio: user.bio || '',
      phone: user.phone || '',
      location: user.location || '',
      website: user.website || '',
      linkedin_url: user.linkedin_url || '',
      github_url: user.github_url || '',
      profile_visibility: user.profile_visibility || 'PUBLIC',
      show_email: Boolean(user.show_email),
      show_student_id: Boolean(user.show_student_id),
    });
  }, [user]);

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

  useEffect(() => {
    if (!avatar) {
      setAvatarPreview('');
      return;
    }

    const preview = URL.createObjectURL(avatar);
    setAvatarPreview(preview);

    return () => URL.revokeObjectURL(preview);
  }, [avatar]);


  useEffect(() => {
  if (!cover) {
    setCoverPreview('');
    return;
  }

  const preview = URL.createObjectURL(cover);
  setCoverPreview(preview);

  return () => URL.revokeObjectURL(preview);
}, [cover]);

  const updateField = (field: string, value: string | boolean) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.');
      return;
    }

    setError('');
    setAvatar(file);
  };

  const handleCoverChange = (event: React.ChangeEvent<HTMLInputElement>) => {
  const file = event.target.files?.[0];

  if (!file) return;

  if (!file.type.startsWith('image/')) {
    setError('Please select a valid cover image.');
    return;
  }

  setError('');
  setCover(file);
};

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setError('');

    try {
      await api.updateProfile(form);

      if (avatar || cover) {
  await api.uploadProfileImages({ avatar: avatar || undefined, cover: cover || undefined });
}

      await refreshUser();

      setAvatar(null);
      setCover(null);
      setMessage('Your general settings have been updated successfully.');
    } catch (err: any) {
      setError(err.message || 'Failed to update your settings.');
    } finally {
      setLoading(false);
    }
  };

  const textField = (
    label: string,
    field: keyof typeof form,
    placeholder: string,
    type = 'text',
  ) => (
    <div className="col-md-6 mb-3">
      <label className="form-label fw-semibold">{label}</label>
      <input
        type={type}
        className="form-control"
        value={String(form[field])}
        onChange={(event) => updateField(field, event.target.value)}
        placeholder={placeholder}
      />
      </div>
  );

  const avatarUrl =
    avatarPreview ||
    user?.avatar_url ||
    '';

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <div className="container-fluid py-4">
      <div className="mb-4">
        <h2 className="fw-bold mb-1">General Settings</h2>
        <p className="text-muted mb-0">
          Manage your personal information, profile photo and privacy.
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="row g-4">
          <div className="col-12 col-xl-8">

            {/* Profile information */}
            <div className="card border-0 shadow-sm mb-4">
              <div className="card-body p-4">
                <div className="d-flex align-items-center gap-3 mb-4">
                  <div className="rounded-3 bg-primary bg-opacity-10 p-3 text-primary">
                    <UserRound size={24} />
                  </div>
                  <div>
                    <h5 className="fw-bold mb-1">Personal Information</h5>
                    <p className="text-muted small mb-0">
                      Update the information displayed on your profile.
                    </p>
                  </div>
                </div>

                <div className="row">
                  {textField('Full Name', 'name', 'Your full name')}

                  {textField('Phone Number', 'phone', 'Your phone number', 'tel')}

                  {textField('Location', 'location', 'Your location')}

                  {textField('Website', 'website', 'https://example.com', 'url')}

                  {textField('LinkedIn URL', 'linkedin_url', 'Your LinkedIn profile URL', 'url')}

                  {textField('GitHub URL', 'github_url', 'Your GitHub profile URL', 'url')}

                  <div className="col-12 mb-3">
                    <label className="form-label fw-semibold">Bio</label>
                    <textarea
                      className="form-control"
                      rows={4}
                      value={form.bio}
                      onChange={(event) => updateField('bio', event.target.value)}
                      placeholder="Tell others a little about yourself..."
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Privacy settings */}
            <div className="card border-0 shadow-sm mb-4">
              <div className="card-body p-4">
                <h5 className="fw-bold mb-1">Privacy Settings</h5>
                <p className="text-muted small mb-4">
                  Control what other members can see on your profile.
                </p>

                <div className="mb-4">
                  <label className="form-label fw-semibold">Profile Visibility</label>
                  <select
                    className="form-select"
                    value={form.profile_visibility}
                    onChange={(event) =>
                      updateField(
                        'profile_visibility',
                        event.target.value as 'PUBLIC' | 'PRIVATE',
                      )
                    }
                  >
                    <option value="PUBLIC">Public — visible to other members</option>
<option value="PRIVATE">Private — only you and administrators</option>
                  </select>
                </div>

                <div className="form-check form-switch mb-3">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="showEmail"
                    checked={form.show_email}
                    onChange={(event) => updateField('show_email', event.target.checked)}
                  />
                  <label className="form-check-label" htmlFor="showEmail">
                    Show my email address
                  </label>
                </div>

                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="showStudentId"
                    checked={form.show_student_id}
                    onChange={(event) => updateField('show_student_id', event.target.checked)}
                  />
                  <label className="form-check-label" htmlFor="showStudentId">
                    Show my student ID
                  </label>
                </div>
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

            <button
              type="submit"
              className="btn btn-primary px-4"
              disabled={loading}
            >
              <Save size={17} className="me-2" />
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>

          {/* Profile photo */}
          <div className="col-12 col-xl-4">
            <div className="card border-0 shadow-sm">
              <div className="card-body p-4 text-center">
                <h5 className="fw-bold mb-3">Profile Photo</h5>

                <div className="mb-3">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Profile"
                      className="rounded-circle object-fit-cover border"
                      style={{ width: 130, height: 130 }}
                    />
                  ) : (
                    <div
                      className="rounded-circle bg-light border d-flex align-items-center justify-content-center mx-auto"
                      style={{ width: 130, height: 130 }}
                    >
                      <UserRound size={48} className="text-secondary" />
                    </div>
                  )}
                </div>

                <p className="text-muted small mb-3">
                  Upload a new photo for your account.
                </p>

                <label className="btn btn-outline-primary">
                  <Camera size={17} className="me-2" />
                  Choose Photo
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleAvatarChange}
                  />
                </label>

                {avatar && (
                  <p className="small text-success mt-3 mb-0">
                    Selected: {avatar.name}
                  </p>
                )}
              </div>
            </div>
          </div>
          {/* Cover photo */}
          <div className="col-12 col-xl-4">
            <div className="card border-0 shadow-sm">
              <div className="card-body p-4">
                <h5 className="fw-bold mb-3">Cover Photo</h5>

                <div
                  className="rounded overflow-hidden border bg-light mb-3"
                  style={{ width: '100%', height: 150 }}
                >
                  {(coverPreview || user?.cover_url) ? (
                    <img
                      src={coverPreview || user?.cover_url}
                      alt="Cover"
                      className="w-100 h-100 object-fit-cover"
                    />
                  ) : (
                    <div className="w-100 h-100 d-flex align-items-center justify-content-center text-muted">
                      <Camera size={32} />
                    </div>
                  )}
                </div>

                <p className="text-muted small mb-3">
                  Upload a wide cover image for your profile.
                </p>

                <label className="btn btn-outline-primary">
                  <Camera size={17} className="me-2" />
                  Choose Cover Photo
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleCoverChange}
                  />
                </label>

                {cover && (
                  <p className="small text-success mt-3 mb-0">
                    Selected: {cover.name}
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>

        
      {/* Security Settings Link */}
      <div className="card border-0 shadow-sm mt-4">
        <div className="card-body p-4 d-flex align-items-center justify-content-between flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="rounded-3 bg-primary bg-opacity-10 p-3 text-primary">
              <ShieldCheck size={24} />
            </div>

            <div>
              <h5 className="fw-bold mb-1">Security Settings</h5>
              <p className="text-muted small mb-0">
                Manage your account password and security.
              </p>
            </div>
          </div>

          <a
            href="/settings/security"
            className="btn btn-outline-primary px-4"
          >
            Manage Security
          </a>
        </div>
      </div>
            </form>

      </div>
    </div>
  );
};

export default GeneralSettingsPage;

