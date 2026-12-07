import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FaKey,
  FaHeartbeat,
  FaRobot,
  FaCloudUploadAlt,
  FaEnvelope,
  FaLock,
  FaEye,
  FaEyeSlash,
  FaCheckCircle,
  FaSave,
  FaTrash,
  FaShieldAlt,
} from 'react-icons/fa';
import {
  getAdminConfig,
  updateAdminConfigSection,
  clearAdminConfigSection,
} from '../../api';
import { LoadingState, ErrorState } from './StateFeedback';

const SECTION_DEFINITIONS = [
  {
    key: 'googleHealth',
    title: 'Google Health API',
    subtitle: 'OAuth credentials for automatic real-world workout and activity sync.',
    icon: <FaHeartbeat />,
    accent: '#10b981',
    fields: [
      { key: 'clientId', label: 'Client ID', placeholder: 'xxxxx.apps.googleusercontent.com', secret: false },
      { key: 'clientSecret', label: 'Client Secret', placeholder: 'GOCSPX-...', secret: true },
      {
        key: 'redirectUri',
        label: 'Redirect URI',
        placeholder: 'http://localhost:5000/api/integrations/google_health/callback',
        secret: false,
      },
      { key: 'webhookToken', label: 'Webhook Token (Optional)', placeholder: 'Pub/Sub verification token', secret: true },
    ],
  },
  {
    key: 'gemini',
    title: 'Gemini AI Companion',
    subtitle: 'Optional LLM key for personalized AI coaching (falls back locally if unset).',
    icon: <FaRobot />,
    accent: '#a855f7',
    fields: [
      { key: 'apiKey', label: 'Gemini API Key', placeholder: 'AIza...', secret: true },
      { key: 'model', label: 'Model', placeholder: 'gemini-2.0-flash', secret: false },
    ],
  },
  {
    key: 'cloudinary',
    title: 'Cloudinary Media Upload',
    subtitle: 'Cloud storage credentials for user profile avatar uploads.',
    icon: <FaCloudUploadAlt />,
    accent: '#38bdf8',
    fields: [
      { key: 'cloudName', label: 'Cloud Name', placeholder: 'your-cloud-name', secret: false },
      { key: 'apiKey', label: 'API Key', placeholder: '123456789012345', secret: false },
      { key: 'apiSecret', label: 'API Secret', placeholder: 'Cloudinary API secret', secret: true },
    ],
  },
  {
    key: 'gmail',
    title: 'Gmail OAuth2 (Reset Emails)',
    subtitle: 'Optional SMTP OAuth2 credentials used by Forgot Password emails.',
    icon: <FaEnvelope />,
    accent: '#f59e0b',
    fields: [
      { key: 'user', label: 'Sender Gmail Address', placeholder: 'noreply@yourdomain.com', secret: false },
      { key: 'clientId', label: 'OAuth Client ID', placeholder: 'xxxxx.apps.googleusercontent.com', secret: false },
      { key: 'clientSecret', label: 'OAuth Client Secret', placeholder: 'GOCSPX-...', secret: true },
      { key: 'refreshToken', label: 'OAuth Refresh Token', placeholder: '1//04...', secret: true },
    ],
  },
];

function buildInitialDrafts(configData) {
  const drafts = {};
  for (const def of SECTION_DEFINITIONS) {
    const serverFields = configData?.sections?.[def.key]?.fields || {};
    drafts[def.key] = {};
    for (const field of def.fields) {
      drafts[def.key][field.key] = field.secret ? '' : serverFields[field.key]?.value || '';
    }
  }
  return drafts;
}

export default function AdminIntegrations({ userData }) {
  const isAdminUser = userData?.role === 'admin';
  const [configData, setConfigData] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [visibleSecrets, setVisibleSecrets] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingSection, setSavingSection] = useState(null);
  const [clearingSection, setClearingSection] = useState(null);

  const loadConfig = useCallback(async () => {
    if (!isAdminUser) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      setError(null);
      const res = await getAdminConfig();
      const cfg = res.data?.config;
      setConfigData(cfg);
      setDrafts(buildInitialDrafts(cfg));
    } catch (err) {
      console.error('Failed to load admin config:', err);
      setError(err.response?.data?.message || 'Unable to load admin configuration.');
    } finally {
      setIsLoading(false);
    }
  }, [isAdminUser]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleFieldChange = (sectionKey, fieldKey, value) => {
    setDrafts((prev) => ({
      ...prev,
      [sectionKey]: {
        ...(prev[sectionKey] || {}),
        [fieldKey]: value,
      },
    }));
  };

  const toggleSecretVisibility = (compoundKey) => {
    setVisibleSecrets((prev) => ({ ...prev, [compoundKey]: !prev[compoundKey] }));
  };

  const handleSaveSection = async (e, sectionDef) => {
    e.preventDefault();
    try {
      setSavingSection(sectionDef.key);
      const res = await updateAdminConfigSection(sectionDef.key, drafts[sectionDef.key] || {});
      const updated = res.data?.config;
      setConfigData(updated);
      setDrafts(buildInitialDrafts(updated));
      toast.success(`${sectionDef.title} configuration saved!`);
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to save ${sectionDef.title}.`);
    } finally {
      setSavingSection(null);
    }
  };

  const handleClearSection = async (sectionDef) => {
    try {
      setClearingSection(sectionDef.key);
      const res = await clearAdminConfigSection(sectionDef.key);
      const updated = res.data?.config;
      setConfigData(updated);
      setDrafts(buildInitialDrafts(updated));
      toast.success(`Cleared saved ${sectionDef.title} keys.`);
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to clear ${sectionDef.title}.`);
    } finally {
      setClearingSection(null);
    }
  };

  if (!isAdminUser) {
    return (
      <div className="rpg-page">
        <div className="rpg-card" style={{ maxWidth: 520, margin: '2rem auto', textAlign: 'center', gap: '0.85rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <FaShieldAlt style={{ fontSize: '2rem', color: '#f87171' }} />
          <h2>Admin Access Required</h2>
          <p className="rpg-kpi-meta">
            Only administrator accounts can manage server-side API credentials and integration keys.
          </p>
          <Link to="/dashboard" className="rpg-btn rpg-btn-primary rpg-btn-sm">
            Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rpg-page">
        <LoadingState message="Loading Admin Integration Keys..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rpg-page">
        <ErrorState message={error} onRetry={loadConfig} />
      </div>
    );
  }

  return (
    <div className="rpg-page">
      <div className="rpg-page-header">
        <div>
          <h1 className="rpg-page-title">
            <FaKey style={{ marginRight: '0.5rem', color: 'var(--rpg-gold)' }} />
            Admin Integration Keys
          </h1>
          <p className="rpg-page-subtitle">
            Manage server-side OAuth and API secrets securely. Stored secrets are AES-256-GCM encrypted in MongoDB and applied immediately without restarting the server.
          </p>
        </div>
        <div className="rpg-item-actions">
          <span className={`rpg-badge ${configData?.encryptionConfigured ? 'green' : 'red'}`}>
            <FaLock /> {configData?.encryptionConfigured ? 'AES-256-GCM Encryption Ready' : 'Missing TOKEN_ENCRYPTION_KEY'}
          </span>
        </div>
      </div>

      <div className="rpg-grid-2">
        {SECTION_DEFINITIONS.map((def) => {
          const sectionState = configData?.sections?.[def.key];
          const isConfigured = Boolean(sectionState?.configured);
          const source = sectionState?.source || 'unset';
          const isSaving = savingSection === def.key;
          const isClearing = clearingSection === def.key;

          return (
            <section key={def.key} className="rpg-card">
              <div className="rpg-card-header" style={{ marginBottom: '0.85rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <span style={{ color: def.accent, fontSize: '1.15rem', display: 'inline-flex' }}>
                    {def.icon}
                  </span>
                  <div>
                    <h2 className="rpg-card-title">{def.title}</h2>
                    <p className="rpg-kpi-meta">{def.subtitle}</p>
                  </div>
                </div>
                <span className={`rpg-badge ${isConfigured ? 'green' : 'muted'}`}>
                  {isConfigured ? (
                    <>
                      <FaCheckCircle /> {source === 'dashboard' ? 'Configured (Admin)' : 'Configured (.env)'}
                    </>
                  ) : (
                    'Not Configured'
                  )}
                </span>
              </div>

              <form className="rpg-form" onSubmit={(e) => handleSaveSection(e, def)}>
                {def.fields.map((field) => {
                  const serverField = sectionState?.fields?.[field.key] || {};
                  const compoundKey = `${def.key}.${field.key}`;
                  const isShown = Boolean(visibleSecrets[compoundKey]);
                  const value = drafts?.[def.key]?.[field.key] ?? '';
                  const placeholder = field.secret && serverField.isSet
                    ? `Saved (${serverField.masked}) — leave blank to keep`
                    : field.placeholder;

                  return (
                    <div key={field.key} className="rpg-field">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label htmlFor={compoundKey}>{field.label}</label>
                        {field.secret && serverField.isSet && (
                          <span style={{ fontSize: '0.72rem', color: '#6ee7b7' }}>
                            Saved ({serverField.masked})
                          </span>
                        )}
                      </div>
                      <div style={{ position: 'relative' }}>
                        <input
                          id={compoundKey}
                          type={field.secret && !isShown ? 'password' : 'text'}
                          className="rpg-input"
                          value={value}
                          placeholder={placeholder}
                          autoComplete="off"
                          style={field.secret ? { paddingRight: '2.5rem' } : undefined}
                          onChange={(e) => handleFieldChange(def.key, field.key, e.target.value)}
                        />
                        {field.secret && (
                          <button
                            type="button"
                            onClick={() => toggleSecretVisibility(compoundKey)}
                            aria-label={isShown ? `Hide ${field.label}` : `Show ${field.label}`}
                            style={{
                              position: 'absolute',
                              right: '0.65rem',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--rpg-text-muted)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                            }}
                          >
                            {isShown ? <FaEyeSlash /> : <FaEye />}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="rpg-item-actions" style={{ justifyContent: 'flex-end', marginTop: '0.25rem' }}>
                  {source === 'dashboard' && (
                    <button
                      type="button"
                      className="rpg-btn rpg-btn-ghost rpg-btn-sm"
                      disabled={isSaving || isClearing}
                      onClick={() => handleClearSection(def)}
                    >
                      <FaTrash /> {isClearing ? 'Clearing...' : 'Clear Saved'}
                    </button>
                  )}
                  <button
                    type="submit"
                    className="rpg-btn rpg-btn-primary rpg-btn-sm"
                    disabled={isSaving || isClearing}
                  >
                    <FaSave /> {isSaving ? 'Saving...' : `Save ${def.title.split(' ')[0]}`}
                  </button>
                </div>
              </form>
            </section>
          );
        })}
      </div>
    </div>
  );
}
