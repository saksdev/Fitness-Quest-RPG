import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { FaEye, FaEyeSlash, FaLock, FaUserCog, FaShoePrints, FaCamera, FaSyncAlt, FaHeartbeat, FaExclamationTriangle } from 'react-icons/fa';
import '../Css/Dashboard/Setting.css';
import { LoadingState, ErrorState } from './StateFeedback';

import {
  getProfile,
  updateSettings,
  changePassword,
  uploadProfilePicture,
  getFitbitStatus,
  disconnectFitbit,
  listIntegrations,
  getIntegrationConnectUrl,
  triggerIntegrationSync,
  disconnectIntegration,
} from '../../api';

function Setting({ onUserUpdated }) {
  const [formData, setFormData] = useState({
    name: '',
    twitterUrl: '',
    bio: '',
    dailyGoalMinutes: 30,
  });
  const [profilePicture, setProfilePicture] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fitbitConnected, setFitbitConnected] = useState(false);
  const [integrationsData, setIntegrationsData] = useState(null);
  const [syncingProvider, setSyncingProvider] = useState(null);
  const [disconnectingProvider, setDisconnectingProvider] = useState(null);
  const [isFetching, setIsFetching] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showCropModal, setShowCropModal] = useState(false);

  // Change Password state
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwErrors, setPwErrors] = useState({});
  const [showPw, setShowPw] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledIntegrationCallbackRef = useRef(false);
  const fileInputRef = useRef(null);
  const imageRef = useRef(null);
  const cropperRef = useRef(null);
  const objectUrlRef = useRef(null);

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokeObjectUrl();
    };
  }, []);

  const fetchUserData = useCallback(async () => {
    try {
      setIsFetching(true);
      setFetchError(null);
      const [profileRes, fitbitRes, intRes] = await Promise.all([
        getProfile(),
        Promise.resolve(getFitbitStatus()).catch(() => ({ data: { isConnected: false } })),
        Promise.resolve(listIntegrations()).catch(() => ({ data: null })),
      ]);
      const { name, twitterUrl, bio, profilePicture: pic, dailyGoalMinutes } = profileRes.data;
      setFormData({
        name: name || '',
        twitterUrl: twitterUrl || '',
        bio: bio || '',
        dailyGoalMinutes: dailyGoalMinutes || 30,
      });
      revokeObjectUrl();
      setPreviewUrl(pic || '');
      setFitbitConnected(Boolean(fitbitRes.data?.isConnected));
      setIntegrationsData(intRes?.data || null);
    } catch (error) {
      console.error('Error fetching user data:', error);
      setFetchError('Failed to load settings. Please try again.');
    } finally {
      setIsFetching(false);
    }
  }, []);

  const refreshIntegrationsOnly = useCallback(async () => {
    const [fitbitRes, intRes] = await Promise.all([
      Promise.resolve(getFitbitStatus()).catch(() => ({ data: { isConnected: false } })),
      Promise.resolve(listIntegrations()).catch(() => ({ data: null })),
    ]);
    setFitbitConnected(Boolean(fitbitRes?.data?.isConnected));
    setIntegrationsData(intRes?.data || null);
  }, []);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  useEffect(() => {
    const provider = searchParams.get('integration');
    const status = searchParams.get('status');
    if (!provider || !status || handledIntegrationCallbackRef.current) return;

    handledIntegrationCallbackRef.current = true;
    const errMsg = searchParams.get('error');
    const migrated = searchParams.get('migrated');

    if (status === 'success') {
      toast.success(
        migrated === 'fitbit'
          ? 'Google Health connected and legacy Fitbit link migrated!'
          : 'Google Health connected successfully!'
      );
      refreshIntegrationsOnly();
    } else if (status === 'failed') {
      toast.error(errMsg || 'Failed to connect health provider.');
    }

    const next = new URLSearchParams(searchParams);
    next.delete('integration');
    next.delete('status');
    next.delete('migrated');
    next.delete('error');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, refreshIntegrationsOnly]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'name' && value.length > 30) return;
    if (name === 'bio' && value.length > 160) return;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleProfilePictureChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image size should be less than 5MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        setProfilePicture(ev.target.result);
        setShowCropModal(true);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = () => {
    if (cropperRef.current) {
      const croppedCanvas = cropperRef.current.getCroppedCanvas({
        width: 418,
        height: 418,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
      });
      croppedCanvas.toBlob(
        (blob) => {
          if (!blob) return;
          revokeObjectUrl();
          const nextObjectUrl = URL.createObjectURL(blob);
          objectUrlRef.current = nextObjectUrl;
          setPreviewUrl(nextObjectUrl);
          setProfilePicture(blob);
          setShowCropModal(false);
        },
        'image/jpeg',
        0.92
      );
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const goal = Number(formData.dailyGoalMinutes);
    if (!Number.isFinite(goal) || goal < 5 || goal > 600) {
      toast.error('Daily goal must be between 5 and 600 minutes');
      return;
    }

    setIsLoading(true);
    try {
      await updateSettings({
        ...formData,
        dailyGoalMinutes: goal,
      });

      if (profilePicture && profilePicture instanceof Blob) {
        const imageFormData = new FormData();
        imageFormData.append('profilePicture', profilePicture, 'avatar.jpg');
        await uploadProfilePicture(imageFormData);
        revokeObjectUrl();
      }

      if (onUserUpdated) await onUserUpdated();
      toast.success('Settings updated successfully');
      navigate('/dashboard/hero');
    } catch (error) {
      if (error.response?.status === 401) {
        toast.error('Session expired. Please log in again.');
        navigate('/login');
        return;
      }
      toast.error(error.response?.data?.message || 'Failed to update settings');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePwChange = (e) => {
    const { name, value } = e.target;
    setPwForm((prev) => ({ ...prev, [name]: value }));
    if (pwErrors[name]) {
      setPwErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const validatePasswordForm = () => {
    const errs = {};
    if (!pwForm.currentPassword) {
      errs.currentPassword = 'Current password is required.';
    }
    if (!pwForm.newPassword || pwForm.newPassword.length < 8) {
      errs.newPassword = 'New password must be at least 8 characters.';
    } else if (pwForm.newPassword.length > 128) {
      errs.newPassword = 'New password must be at most 128 characters.';
    } else if (pwForm.currentPassword && pwForm.newPassword === pwForm.currentPassword) {
      errs.newPassword = 'New password must be different from current password.';
    }
    if (!pwForm.confirmPassword) {
      errs.confirmPassword = 'Please confirm your new password.';
    } else if (pwForm.newPassword !== pwForm.confirmPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }
    setPwErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!validatePasswordForm() || isChangingPassword) return;

    setIsChangingPassword(true);
    try {
      const res = await changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
        confirmPassword: pwForm.confirmPassword,
      });
      toast.success(res.data?.message || 'Password updated successfully');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwErrors({});
    } catch (error) {
      if (error.response?.status === 401) {
        toast.error('Session expired. Please log in again.');
        navigate('/login');
        return;
      }
      toast.error(error.response?.data?.message || 'Failed to update password');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleFitbitDisconnect = async () => {
    try {
      await disconnectFitbit();
      setFitbitConnected(false);
      toast.success('Legacy Fitbit disconnected');
      await refreshIntegrationsOnly();
    } catch {
      toast.error('Failed to disconnect legacy Fitbit');
    }
  };

  const handleSyncProvider = async (provider) => {
    setSyncingProvider(provider);
    try {
      const res = await triggerIntegrationSync(provider);
      toast.success(`Sync completed (${res.data?.recordsFetched ?? 0} data points fetched).`);
      await refreshIntegrationsOnly();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Synchronization failed.');
      await refreshIntegrationsOnly();
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleDisconnectProvider = async (provider) => {
    setDisconnectingProvider(provider);
    try {
      await disconnectIntegration(provider);
      toast.success('Health provider disconnected.');
      await refreshIntegrationsOnly();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to disconnect provider.');
    } finally {
      setDisconnectingProvider(null);
    }
  };

  useEffect(() => {
    if (showCropModal && imageRef.current) {
      cropperRef.current = new Cropper(imageRef.current, {
        aspectRatio: 1,
        viewMode: 1,
        minCropBoxWidth: 160,
        minCropBoxHeight: 160,
        background: false,
        responsive: true,
        restore: false,
      });
    }
    return () => {
      if (cropperRef.current) {
        cropperRef.current.destroy();
      }
    };
  }, [showCropModal]);

  if (isFetching) return <div className="rpg-page"><LoadingState message="Loading settings..." /></div>;
  if (fetchError) return <div className="rpg-page"><ErrorState message={fetchError} onRetry={fetchUserData} /></div>;

  return (
    <div className="rpg-page">
      <div className="rpg-page-header">
        <div>
          <h1 className="rpg-page-title">Settings</h1>
          <p className="rpg-page-subtitle">Customize your hero profile, daily fitness goal, password, and connected devices.</p>
        </div>
      </div>

      <div className="setting">
        {/* Hero Profile & Goals */}
        <form onSubmit={handleSubmit} className="rpg-card rpg-form">
          <div className="rpg-card-header" style={{ marginBottom: 0 }}>
            <h2 className="rpg-card-title">
              <FaUserCog style={{ color: 'var(--rpg-primary-light)' }} /> Hero Profile &amp; Daily Goal
            </h2>
          </div>

          <div className="setting-avatar-row">
            <div className="setting-avatar-identity">
              <div className="profile-picture">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Profile Preview"
                    onClick={() => fileInputRef.current.click()}
                    style={{ cursor: 'pointer' }}
                  />
                ) : (
                  <div
                    className="drop-zone"
                    onClick={() => fileInputRef.current.click()}
                  >
                    <span className="drop-zone__prompt">Click to upload avatar</span>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleProfilePictureChange}
                  accept="image/*"
                  hidden
                />
              </div>
              <div>
                <h3 style={{ fontSize: '1rem', marginBottom: '0.2rem' }}>Hero Avatar</h3>
                <p style={{ fontSize: '0.84rem', marginBottom: '0.6rem' }}>PNG, JPG or WebP up to 5MB.</p>
                <button
                  type="button"
                  className="rpg-btn rpg-btn-secondary rpg-btn-sm"
                  onClick={() => fileInputRef.current.click()}
                >
                  <FaCamera /> Change Photo
                </button>
              </div>
            </div>
          </div>

          <div className="rpg-form-row">
            <div className="rpg-field">
              <label htmlFor="name">Hero Name</label>
              <input
                type="text"
                id="name"
                name="name"
                className="rpg-input"
                value={formData.name}
                onChange={handleChange}
                required
                maxLength={30}
              />
              <span className="rpg-field-hint">{formData.name.length}/30</span>
            </div>

            <div className="rpg-field">
              <label htmlFor="dailyGoalMinutes">Daily Activity Goal (minutes)</label>
              <input
                type="number"
                id="dailyGoalMinutes"
                name="dailyGoalMinutes"
                className="rpg-input"
                min={5}
                max={600}
                value={formData.dailyGoalMinutes}
                onChange={handleChange}
                required
              />
              <span className="rpg-field-hint">Used for your Daily Goal progress and Daily Goal Crusher quest.</span>
            </div>
          </div>

          <div className="rpg-field">
            <label htmlFor="twitterUrl">X / Twitter Profile URL</label>
            <input
              type="url"
              id="twitterUrl"
              name="twitterUrl"
              className="rpg-input"
              placeholder="https://x.com/yourhandle"
              value={formData.twitterUrl}
              onChange={handleChange}
            />
          </div>

          <div className="rpg-field">
            <label htmlFor="bio">Bio</label>
            <textarea
              id="bio"
              name="bio"
              className="rpg-textarea"
              placeholder="Tell fellow adventurers about your fitness quest..."
              value={formData.bio}
              onChange={handleChange}
              maxLength={160}
            />
            <span className="rpg-field-hint">{formData.bio.length}/160</span>
          </div>

          <div className="setting-actions-footer">
            <button type="submit" disabled={isLoading} className="rpg-btn rpg-btn-primary">
              {isLoading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        {/* Change Password Card */}
        <form onSubmit={handlePasswordSubmit} className="rpg-card rpg-form" aria-label="Change Password">
          <div className="rpg-card-header" style={{ marginBottom: 0 }}>
            <h2 className="rpg-card-title">
              <FaLock style={{ color: 'var(--rpg-primary-light)' }} /> Change Password
            </h2>
          </div>

          <div className="rpg-form-row">
            <div className="rpg-field">
              <label htmlFor="currentPassword">Current Password</label>
              <div className="setting-pw-wrap">
                <input
                  id="currentPassword"
                  name="currentPassword"
                  type={showPw.current ? 'text' : 'password'}
                  className="rpg-input"
                  value={pwForm.currentPassword}
                  onChange={handlePwChange}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="setting-pw-toggle"
                  aria-label={showPw.current ? 'Hide current password' : 'Show current password'}
                  onClick={() => setShowPw((p) => ({ ...p, current: !p.current }))}
                >
                  {showPw.current ? <FaEye /> : <FaEyeSlash />}
                </button>
              </div>
              {pwErrors.currentPassword && (
                <span className="rpg-field-error">{pwErrors.currentPassword}</span>
              )}
            </div>

            <div className="rpg-field">
              <label htmlFor="newPassword">New Password</label>
              <div className="setting-pw-wrap">
                <input
                  id="newPassword"
                  name="newPassword"
                  type={showPw.next ? 'text' : 'password'}
                  className="rpg-input"
                  value={pwForm.newPassword}
                  onChange={handlePwChange}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="setting-pw-toggle"
                  aria-label={showPw.next ? 'Hide new password' : 'Show new password'}
                  onClick={() => setShowPw((p) => ({ ...p, next: !p.next }))}
                >
                  {showPw.next ? <FaEye /> : <FaEyeSlash />}
                </button>
              </div>
              {pwErrors.newPassword && (
                <span className="rpg-field-error">{pwErrors.newPassword}</span>
              )}
            </div>

            <div className="rpg-field">
              <label htmlFor="confirmPassword">Confirm New Password</label>
              <div className="setting-pw-wrap">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showPw.confirm ? 'text' : 'password'}
                  className="rpg-input"
                  value={pwForm.confirmPassword}
                  onChange={handlePwChange}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="setting-pw-toggle"
                  aria-label={showPw.confirm ? 'Hide confirm password' : 'Show confirm password'}
                  onClick={() => setShowPw((p) => ({ ...p, confirm: !p.confirm }))}
                >
                  {showPw.confirm ? <FaEye /> : <FaEyeSlash />}
                </button>
              </div>
              {pwErrors.confirmPassword && (
                <span className="rpg-field-error">{pwErrors.confirmPassword}</span>
              )}
            </div>
          </div>

          <div className="setting-actions-footer">
            <button
              type="submit"
              className="rpg-btn rpg-btn-secondary"
              disabled={isChangingPassword}
            >
              {isChangingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </div>
        </form>

        {/* Connected Health Platforms (Google Health + Future Providers) */}
        <section className="rpg-card" aria-label="Connected Health Platforms">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaHeartbeat style={{ color: 'var(--rpg-primary-light)' }} /> Connected Health Platforms
            </h2>
            <span className="rpg-badge purple">Provider Sync</span>
          </div>
          <p className="rpg-page-subtitle" style={{ marginBottom: '1rem', marginTop: 0 }}>
            Connect Google Health to synchronize steps, exercise sessions, distance, and active minutes automatically.
          </p>

          {(() => {
            const providers = integrationsData?.providers || [];
            const googleHealth = providers.find((p) => p.provider === 'google_health');
            const upcomingProviders = providers.filter((p) => p.provider !== 'google_health');
            const conn = googleHealth?.connection;
            const isConnected = conn?.status === 'connected';
            const needsReconnect = conn?.status === 'expired' || conn?.status === 'revoked';

            return (
              <div className="rpg-list">
                <div className={`rpg-list-item ${isConnected ? 'completed' : ''}`}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                      <strong className="rpg-item-title">Google Health</strong>
                      <span
                        className={`rpg-badge ${
                          isConnected
                            ? 'green'
                            : needsReconnect
                              ? 'danger'
                              : googleHealth?.configured === false
                                ? 'muted'
                                : 'gold'
                        }`}
                      >
                        {isConnected
                          ? 'Connected'
                          : needsReconnect
                            ? conn.status
                            : googleHealth?.configured === false
                              ? 'Setup Required'
                              : 'Not Connected'}
                      </span>
                    </div>
                    <div className="rpg-item-meta">
                      {googleHealth?.configured === false
                        ? 'Google Health API OAuth credentials and TOKEN_ENCRYPTION_KEY must be configured on the backend.'
                        : isConnected
                          ? `Reconciled stream · Scopes: ${(conn.grantedScopes || []).length} · Last sync: ${
                              conn.lastSyncedAt
                                ? `${new Date(conn.lastSyncedAt).toLocaleString()} (${conn.lastSyncStatus})`
                                : 'Never synced'
                            }`
                          : 'Authorizes read-only access to activity, fitness, and profile identity via Google OAuth 2.0.'}
                    </div>
                    {conn?.missingScopes?.length > 0 && (
                      <div className="rpg-field-hint" style={{ color: '#fcd34d', marginTop: '0.3rem' }}>
                        Missing optional permissions: {conn.missingScopes.join(', ')}
                      </div>
                    )}
                    {conn?.lastError?.message && (
                      <div className="rpg-field-error" style={{ marginTop: '0.3rem' }}>
                        {conn.lastError.message}
                      </div>
                    )}
                    {googleHealth?.recentSyncs?.length > 0 && (
                      <div className="rpg-field-hint" style={{ marginTop: '0.35rem' }}>
                        Latest sync: {googleHealth.recentSyncs[0].syncType} ({googleHealth.recentSyncs[0].status}) &middot;{' '}
                        {googleHealth.recentSyncs[0].recordsFetched} records fetched
                      </div>
                    )}
                  </div>

                  <div className="rpg-item-actions">
                    {isConnected ? (
                      <>
                        <button
                          type="button"
                          className="rpg-btn rpg-btn-secondary rpg-btn-sm"
                          disabled={syncingProvider === 'google_health'}
                          onClick={() => handleSyncProvider('google_health')}
                        >
                          <FaSyncAlt className={syncingProvider === 'google_health' ? 'rpg-spin' : ''} />
                          {syncingProvider === 'google_health' ? 'Syncing...' : 'Sync Now'}
                        </button>
                        <button
                          type="button"
                          className="rpg-btn rpg-btn-ghost rpg-btn-sm"
                          disabled={disconnectingProvider === 'google_health'}
                          onClick={() => handleDisconnectProvider('google_health')}
                        >
                          {disconnectingProvider === 'google_health' ? 'Disconnecting...' : 'Disconnect'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="rpg-btn rpg-btn-primary rpg-btn-sm"
                        disabled={googleHealth?.configured === false}
                        onClick={() => {
                          window.location.href = getIntegrationConnectUrl('google_health');
                        }}
                      >
                        {needsReconnect ? 'Reconnect Google Health' : 'Connect Google Health'}
                      </button>
                    )}
                  </div>
                </div>

                {upcomingProviders.map((prov) => (
                  <div key={prov.provider} className="rpg-list-item" style={{ opacity: 0.72 }}>
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <div className="rpg-item-title">{prov.name}</div>
                      <div className="rpg-item-meta">{prov.description}</div>
                    </div>
                    <span className="rpg-badge muted">
                      {prov.requiresNativeBridge ? 'Native Bridge Required' : 'Coming Soon'}
                    </span>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>

        {/* Legacy Fitbit Migration Card */}
        <section className="rpg-card">
          <div className="rpg-card-header" style={{ marginBottom: '0.5rem' }}>
            <h2 className="rpg-card-title">
              <FaShoePrints style={{ color: fitbitConnected ? 'var(--rpg-gold)' : 'var(--rpg-text-muted)' }} /> Legacy Fitbit Integration (Retired)
            </h2>
            <span className={`rpg-badge ${fitbitConnected ? 'gold' : 'muted'}`}>
              {fitbitConnected ? 'Migration Recommended' : 'Retired'}
            </span>
          </div>
          <p className="rpg-page-subtitle" style={{ marginBottom: fitbitConnected ? '1rem' : 0, marginTop: 0 }}>
            {fitbitConnected
              ? 'Your account still has a legacy Fitbit Web API token. Connecting Google Health automatically replaces it without deleting your workout history.'
              : 'Fitbit and Pixel devices now synchronize through the Google Health API above. Historical records remain preserved.'}
          </p>
          {fitbitConnected && (
            <div className="rpg-item-actions">
              <button
                type="button"
                className="rpg-btn rpg-btn-ghost rpg-btn-sm"
                onClick={handleFitbitDisconnect}
              >
                <FaExclamationTriangle /> Disconnect Legacy Fitbit
              </button>
            </div>
          )}
        </section>

        {showCropModal && (
          <div className="crop-modal">
            <div className="crop-container">
              <img ref={imageRef} src={profilePicture} alt="Upload" />
              <div className="crop-buttons">
                <button
                  type="button"
                  className="rpg-btn rpg-btn-ghost"
                  onClick={() => setShowCropModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rpg-btn rpg-btn-primary"
                  onClick={handleCropComplete}
                >
                  Crop &amp; Apply
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Setting;
