const axios = require('axios');
const { isTokenEncryptionConfigured } = require('../../utils/tokenEncryption');

const PROVIDER_ID = 'google_health';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_HEALTH_BASE = 'https://health.googleapis.com/v4';

const REQUIRED_SCOPES = [
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
];

const RECOMMENDED_SCOPES = [
  ...REQUIRED_SCOPES,
  'https://www.googleapis.com/auth/googlehealth.profile.readonly',
];

const DEFAULT_SYNC_DATA_TYPES = [
  'steps',
  'exercise',
  'active-minutes',
  'active-energy-burned',
  'distance',
];

const MAX_PAGES_PER_DATA_TYPE = 5;
const MAX_RETRY_ATTEMPTS = 2;

function isTransientHttpError(err) {
  const status = err?.response?.status;
  return status === 429 || status === 502 || status === 503 || status === 504 || !status;
}

async function withRetryBackoff(fn, { maxRetries = MAX_RETRY_ATTEMPTS } = {}) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403 || !isTransientHttpError(err) || attempt >= maxRetries) {
        throw err;
      }
      const retryAfterSec = Number(err?.response?.headers?.['retry-after']);
      const baseDelayMs = process.env.NODE_ENV === 'test' ? 1 : 250 * Math.pow(2, attempt);
      const delayMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0 && process.env.NODE_ENV !== 'test'
        ? Math.min(5000, retryAfterSec * 1000)
        : baseDelayMs;
      attempt += 1;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

function getConfig() {
  return {
    clientId: process.env.GOOGLE_HEALTH_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_HEALTH_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_HEALTH_REDIRECT_URI || '',
    webhookToken: process.env.GOOGLE_HEALTH_WEBHOOK_TOKEN || '',
  };
}

function isConfigured() {
  const cfg = getConfig();
  return Boolean(
    cfg.clientId &&
      cfg.clientSecret &&
      cfg.redirectUri &&
      isTokenEncryptionConfigured()
  );
}

function buildAuthUrl({ state, scopes = RECOMMENDED_SCOPES }) {
  const cfg = getConfig();
  if (!cfg.clientId || !cfg.redirectUri) {
    throw new Error('Google Health OAuth client is not configured');
  }
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    scope: scopes.join(' '),
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

async function exchangeCodeForTokens(code) {
  const cfg = getConfig();
  if (!cfg.clientId || !cfg.clientSecret || !cfg.redirectUri) {
    throw new Error('Google Health OAuth client credentials are not configured');
  }

  const params = new URLSearchParams({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: cfg.redirectUri,
    grant_type: 'authorization_code',
  });

  const response = await axios.post(GOOGLE_TOKEN_URL, params, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 10000,
  });

  const data = response.data || {};
  const grantedScopes = typeof data.scope === 'string'
    ? data.scope.split(/\s+/).filter(Boolean)
    : [];

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || null,
    expiresIn: Number(data.expires_in) || 3600,
    grantedScopes,
    missingScopes: RECOMMENDED_SCOPES.filter((s) => !grantedScopes.includes(s)),
  };
}

async function refreshAccessToken(refreshToken) {
  const cfg = getConfig();
  if (!refreshToken) {
    throw new Error('Missing Google Health refresh token');
  }
  if (!cfg.clientId || !cfg.clientSecret) {
    throw new Error('Google Health OAuth client credentials are not configured');
  }

  const params = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    grant_type: 'refresh_token',
  });

  const response = await axios.post(GOOGLE_TOKEN_URL, params, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 10000,
  });

  const data = response.data || {};
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresIn: Number(data.expires_in) || 3600,
    grantedScopes: typeof data.scope === 'string'
      ? data.scope.split(/\s+/).filter(Boolean)
      : null,
  };
}

async function revokeToken(token) {
  if (!token) return;
  const params = new URLSearchParams({ token });
  await axios.post(GOOGLE_REVOKE_URL, params, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 8000,
  });
}

async function getIdentity(accessToken) {
  const response = await axios.get(`${GOOGLE_HEALTH_BASE}/users/me/getIdentity`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 8000,
  });
  const data = response.data || {};
  return {
    providerAccountId: data.healthUserId || data.googleUserId || data.userId || null,
    legacyProviderUserId: data.legacyUserId || data.fitbitUserId || null,
  };
}

async function fetchDataPointsForType(accessToken, dataType, { windowStart, windowEnd }) {
  const filterParts = [];
  if (windowStart && windowEnd) {
    filterParts.push(
      `interval.startTime >= "${windowStart.toISOString()}" AND interval.endTime <= "${windowEnd.toISOString()}"`
    );
  }

  const points = [];
  let pageToken = null;
  let pages = 0;

  do {
    const params = {
      page_size: 100,
    };
    if (filterParts.length > 0) {
      params.filter = filterParts.join(' AND ');
    }
    if (pageToken) {
      params.page_token = pageToken;
    }

    const response = await withRetryBackoff(() =>
      axios.get(
        `${GOOGLE_HEALTH_BASE}/users/me/dataTypes/${encodeURIComponent(dataType)}/dataPoints`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          params,
          timeout: 10000,
        }
      )
    );

    const payload = response.data || {};
    const batch = Array.isArray(payload.dataPoints) ? payload.dataPoints : [];
    points.push(...batch);
    pageToken = payload.nextPageToken || null;
    pages += 1;
  } while (pageToken && pages < MAX_PAGES_PER_DATA_TYPE);

  return points;
}

async function fetchSyncData(accessToken, { windowStart, windowEnd, dataTypes = DEFAULT_SYNC_DATA_TYPES } = {}) {
  const dataTypesSucceeded = [];
  const dataTypesDenied = [];
  const recordsByType = {};
  let recordsFetched = 0;

  for (const dataType of dataTypes) {
    try {
      const points = await fetchDataPointsForType(accessToken, dataType, {
        windowStart,
        windowEnd,
      });
      recordsByType[dataType] = points;
      recordsFetched += points.length;
      dataTypesSucceeded.push(dataType);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401) {
        throw err;
      }
      if (status === 403) {
        dataTypesDenied.push(dataType);
        continue;
      }
      throw err;
    }
  }

  return {
    dataStream: 'reconciled',
    dataTypesRequested: dataTypes,
    dataTypesSucceeded,
    dataTypesDenied,
    recordsFetched,
    recordsByType,
    nextCursor: windowEnd ? windowEnd.toISOString() : new Date().toISOString(),
  };
}

function verifyWebhookRequest(req) {
  const cfg = getConfig();
  if (!cfg.webhookToken) {
    return { verified: false, reason: 'GOOGLE_HEALTH_WEBHOOK_TOKEN is not configured' };
  }

  const headerToken =
    req.headers['x-webhook-token'] ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '');

  if (!headerToken || headerToken !== cfg.webhookToken) {
    return { verified: false, reason: 'Invalid webhook verification token' };
  }

  return { verified: true };
}

function parseWebhookNotification(body = {}) {
  let payload = body;
  if (body?.message?.data && typeof body.message.data === 'string') {
    const decoded = Buffer.from(body.message.data, 'base64').toString('utf8');
    payload = JSON.parse(decoded);
  }

  return {
    providerAccountId:
      payload.healthUserId ||
      payload.userId ||
      payload.googleUserId ||
      null,
    dataTypes: Array.isArray(payload.dataTypes) ? payload.dataTypes : DEFAULT_SYNC_DATA_TYPES,
    eventTime: payload.eventTime || payload.publishTime || new Date().toISOString(),
  };
}

module.exports = {
  PROVIDER_ID,
  REQUIRED_SCOPES,
  RECOMMENDED_SCOPES,
  DEFAULT_SYNC_DATA_TYPES,
  isConfigured,
  buildAuthUrl,
  exchangeCodeForTokens,
  refreshAccessToken,
  revokeToken,
  getIdentity,
  fetchSyncData,
  verifyWebhookRequest,
  parseWebhookNotification,
};
