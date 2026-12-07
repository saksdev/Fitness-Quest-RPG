const { AppConfig } = require('../models/AppConfig');
const cloudinary = require('../config/cloudinaryConfig');
const {
  encryptToken,
  decryptToken,
  isTokenEncryptionConfigured,
} = require('../utils/tokenEncryption');
const { leanIfSupported } = require('../utils/leanHelper');
const { ErrorHandler } = require('../utils/errorhandler');

const CONFIG_KEY = 'system_integrations';

const SECTION_DEFS = {
  googleHealth: {
    label: 'Google Health API',
    fields: [
      { key: 'clientId', dbKey: 'clientId', envKey: 'GOOGLE_HEALTH_CLIENT_ID', secret: false, maxLen: 256 },
      { key: 'clientSecret', dbKey: 'encryptedClientSecret', envKey: 'GOOGLE_HEALTH_CLIENT_SECRET', secret: true, maxLen: 512 },
      { key: 'redirectUri', dbKey: 'redirectUri', envKey: 'GOOGLE_HEALTH_REDIRECT_URI', secret: false, maxLen: 512 },
      { key: 'webhookToken', dbKey: 'encryptedWebhookToken', envKey: 'GOOGLE_HEALTH_WEBHOOK_TOKEN', secret: true, maxLen: 512 },
    ],
  },
  gemini: {
    label: 'Gemini AI Companion',
    fields: [
      { key: 'apiKey', dbKey: 'encryptedApiKey', envKey: 'GEMINI_API_KEY', secret: true, maxLen: 512 },
      { key: 'model', dbKey: 'model', envKey: 'GEMINI_MODEL', secret: false, maxLen: 120 },
    ],
  },
  cloudinary: {
    label: 'Cloudinary Media Upload',
    fields: [
      { key: 'cloudName', dbKey: 'cloudName', envKey: 'CLOUDINARY_CLOUD_NAME', secret: false, maxLen: 120 },
      { key: 'apiKey', dbKey: 'apiKey', envKey: 'CLOUDINARY_API_KEY', secret: false, maxLen: 160 },
      { key: 'apiSecret', dbKey: 'encryptedApiSecret', envKey: 'CLOUDINARY_API_SECRET', secret: true, maxLen: 512 },
    ],
  },
  gmail: {
    label: 'Gmail OAuth2 (Password Reset Emails)',
    fields: [
      { key: 'user', dbKey: 'user', envKey: 'GMAIL_USER', secret: false, maxLen: 200 },
      { key: 'clientId', dbKey: 'clientId', envKey: 'GMAIL_CLIENT_ID', secret: false, maxLen: 256 },
      { key: 'clientSecret', dbKey: 'encryptedClientSecret', envKey: 'GMAIL_CLIENT_SECRET', secret: true, maxLen: 512 },
      { key: 'refreshToken', dbKey: 'encryptedRefreshToken', envKey: 'GMAIL_REFRESH_TOKEN', secret: true, maxLen: 1024 },
    ],
  },
};

const VALID_SECTIONS = Object.keys(SECTION_DEFS);

// Snapshot startup `.env` baseline once so clearing dashboard values restores env baseline cleanly.
const INITIAL_ENV = {};
for (const def of Object.values(SECTION_DEFS)) {
  for (const field of def.fields) {
    INITIAL_ENV[field.envKey] = process.env[field.envKey];
  }
}

function maskSecret(val) {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

function setEnvValue(envKey, value) {
  if (value !== undefined && value !== null && String(value).trim() !== '') {
    process.env[envKey] = String(value).trim();
  } else if (INITIAL_ENV[envKey] !== undefined && INITIAL_ENV[envKey] !== '') {
    process.env[envKey] = INITIAL_ENV[envKey];
  } else {
    delete process.env[envKey];
  }
}

function syncCloudinaryRuntime() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || undefined,
    api_key: process.env.CLOUDINARY_API_KEY || undefined,
    api_secret: process.env.CLOUDINARY_API_SECRET || undefined,
  });
}

function readSectionFieldPlaintext(sectionDoc, field) {
  if (!sectionDoc) return '';
  const raw = sectionDoc[field.dbKey];
  if (!raw) return '';
  if (!field.secret) return String(raw);
  try {
    return decryptToken(raw) || '';
  } catch {
    return '';
  }
}

function applyConfigDocToRuntime(doc) {
  if (!doc) return;
  for (const [sectionKey, def] of Object.entries(SECTION_DEFS)) {
    const sectionDoc = doc[sectionKey] || {};
    for (const field of def.fields) {
      const val = readSectionFieldPlaintext(sectionDoc, field);
      if (val) {
        process.env[field.envKey] = val;
      } else {
        setEnvValue(field.envKey, null);
      }
    }
  }
  syncCloudinaryRuntime();
}

async function loadAndApplyRuntimeConfig() {
  try {
    const doc = await leanIfSupported(AppConfig.findOne({ key: CONFIG_KEY }));
    if (doc) {
      applyConfigDocToRuntime(doc);
    }
    return doc;
  } catch (err) {
    console.warn('Skipping AppConfig runtime hydration:', err.message);
    return null;
  }
}

function buildSanitizedResponse(doc) {
  const sections = {};

  for (const [sectionKey, def] of Object.entries(SECTION_DEFS)) {
    const sectionDoc = doc?.[sectionKey] || {};
    const fields = {};
    let hasDashboardValues = false;
    let allNonEmpty = true;

    for (const field of def.fields) {
      const dbPlain = readSectionFieldPlaintext(sectionDoc, field);
      const envVal = process.env[field.envKey] || '';
      const activeVal = dbPlain || envVal;

      if (dbPlain) hasDashboardValues = true;
      if (!activeVal && field.key !== 'webhookToken' && field.key !== 'model') {
        allNonEmpty = false;
      }

      if (field.secret) {
        fields[field.key] = {
          isSet: Boolean(activeVal),
          masked: maskSecret(activeVal),
          source: dbPlain ? 'dashboard' : envVal ? 'env' : 'unset',
        };
      } else {
        fields[field.key] = {
          value: activeVal,
          source: dbPlain ? 'dashboard' : envVal ? 'env' : 'unset',
        };
      }
    }

    sections[sectionKey] = {
      label: def.label,
      configured: allNonEmpty,
      source: hasDashboardValues ? 'dashboard' : allNonEmpty ? 'env' : 'unset',
      fields,
    };
  }

  return {
    encryptionConfigured: isTokenEncryptionConfigured(),
    updatedAt: doc?.updatedAt || null,
    sections,
  };
}

async function getSanitizedConfig() {
  const doc = await leanIfSupported(AppConfig.findOne({ key: CONFIG_KEY }));
  return buildSanitizedResponse(doc);
}

function validateSectionName(sectionName) {
  if (!VALID_SECTIONS.includes(sectionName)) {
    throw new ErrorHandler(`Invalid config section: ${sectionName}`, 400);
  }
}

async function updateConfigSection(sectionName, payload = {}, adminUserId = null) {
  validateSectionName(sectionName);
  const def = SECTION_DEFS[sectionName];

  const hasNewSecret = def.fields.some(
    (f) => f.secret && typeof payload[f.key] === 'string' && payload[f.key].trim() !== ''
  );
  if (hasNewSecret && !isTokenEncryptionConfigured()) {
    throw new ErrorHandler(
      'TOKEN_ENCRYPTION_KEY must be configured on the server before storing API secrets.',
      503
    );
  }

  let doc = await AppConfig.findOne({ key: CONFIG_KEY });
  if (!doc) {
    doc = new AppConfig({ key: CONFIG_KEY });
  }
  if (!doc[sectionName]) {
    doc[sectionName] = {};
  }

  for (const field of def.fields) {
    if (!(field.key in payload)) continue;
    const rawVal = payload[field.key];
    if (rawVal === undefined || rawVal === null) continue;
    const trimmed = String(rawVal).trim();

    if (trimmed.length > field.maxLen) {
      throw new ErrorHandler(
        `${field.key} must be at most ${field.maxLen} characters`,
        400
      );
    }

    if (field.key === 'redirectUri' && trimmed && !/^https?:\/\/.+/i.test(trimmed)) {
      throw new ErrorHandler('redirectUri must be a valid http:// or https:// URL', 400);
    }

    if (field.secret) {
      // Blank input preserves any previously saved secret unless explicitly cleared via DELETE.
      if (trimmed !== '') {
        doc[sectionName][field.dbKey] = encryptToken(trimmed);
      }
    } else {
      doc[sectionName][field.dbKey] = trimmed;
    }
  }

  if (adminUserId) {
    doc.updatedBy = adminUserId;
  }

  await doc.save();
  applyConfigDocToRuntime(doc);
  return buildSanitizedResponse(doc);
}

async function clearConfigSection(sectionName, adminUserId = null) {
  validateSectionName(sectionName);
  const def = SECTION_DEFS[sectionName];

  let doc = await AppConfig.findOne({ key: CONFIG_KEY });
  if (!doc) {
    for (const field of def.fields) {
      setEnvValue(field.envKey, null);
    }
    if (sectionName === 'cloudinary') syncCloudinaryRuntime();
    return buildSanitizedResponse(null);
  }

  doc[sectionName] = {};
  for (const field of def.fields) {
    doc[sectionName][field.dbKey] = field.secret ? null : '';
    setEnvValue(field.envKey, null);
  }
  if (adminUserId) {
    doc.updatedBy = adminUserId;
  }

  await doc.save();
  applyConfigDocToRuntime(doc);
  return buildSanitizedResponse(doc);
}

module.exports = {
  CONFIG_KEY,
  SECTION_DEFS,
  VALID_SECTIONS,
  loadAndApplyRuntimeConfig,
  getSanitizedConfig,
  updateConfigSection,
  clearConfigSection,
  applyConfigDocToRuntime,
};
