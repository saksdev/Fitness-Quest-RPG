const crypto = require('crypto');
const { Integration } = require('../models/Integration');
const ActivitySync = require('../models/ActivitySync');
const User = require('../models/User');
const {
  encryptToken,
  decryptToken,
  isTokenEncryptionConfigured,
} = require('../utils/tokenEncryption');
const {
  PROVIDERS_META,
  getProviderMeta,
  getActiveAdapter,
} = require('./providers/providerRegistry');
const { processSyncedProviderPayload } = require('./activitySyncService');
const { leanIfSupported } = require('../utils/leanHelper');
const { ErrorHandler } = require('../utils/errorhandler');

const STATE_TTL_MS = 15 * 60 * 1000;
const INITIAL_LOOKBACK_DAYS = 14;
const inFlightRefreshes = new Map();

function getStateSigningSecret() {
  if (!process.env.JWT_SECRET) {
    throw new ErrorHandler('JWT_SECRET is required to sign OAuth state', 500);
  }
  return process.env.JWT_SECRET;
}

function signOAuthState(userId, provider) {
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${userId}.${provider}.${Date.now()}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', getStateSigningSecret())
    .update(payload)
    .digest('hex');
  return Buffer.from(`${payload}.${sig}`).toString('base64url');
}

function verifyOAuthState(stateToken, expectedProvider) {
  try {
    const decoded = Buffer.from(String(stateToken || ''), 'base64url').toString('utf8');
    const parts = decoded.split('.');
    if (parts.length !== 5) return null;

    const [userId, provider, ts, nonce, sig] = parts;
    if (!userId || provider !== expectedProvider) return null;

    const payload = `${userId}.${provider}.${ts}.${nonce}`;
    const expectedSig = crypto
      .createHmac('sha256', getStateSigningSecret())
      .update(payload)
      .digest('hex');

    if (sig.length !== expectedSig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return null;
    }

    const age = Date.now() - Number(ts);
    if (!Number.isFinite(age) || age < 0 || age > STATE_TTL_MS) {
      return null;
    }
    return userId;
  } catch {
    return null;
  }
}

function sanitizeIntegration(doc) {
  if (!doc) return null;
  return {
    id: doc._id,
    provider: doc.provider,
    providerAccountId: doc.providerAccountId || null,
    status: doc.status,
    grantedScopes: doc.grantedScopes || [],
    missingScopes: doc.missingScopes || [],
    preferredStream: doc.preferredStream || 'reconciled',
    syncCursor: doc.syncCursor || null,
    lastSyncedAt: doc.lastSyncedAt || null,
    lastSyncStatus: doc.lastSyncStatus || 'never',
    lastError: doc.lastError?.message ? doc.lastError : null,
    connectedAt: doc.connectedAt || null,
    disconnectedAt: doc.disconnectedAt || null,
  };
}

function initiateOAuthConnect(userId, providerId) {
  const meta = getProviderMeta(providerId);
  const adapter = getActiveAdapter(providerId);

  if (!adapter.isConfigured()) {
    throw new ErrorHandler(
      `${meta.name} is not configured on this server. Configure OAuth client credentials and TOKEN_ENCRYPTION_KEY.`,
      503
    );
  }

  const state = signOAuthState(userId, providerId);
  const authUrl = adapter.buildAuthUrl({ state });
  return { authUrl, state };
}

async function performTokenRefresh(integration, adapter) {
  if (!integration.encryptedRefreshToken) {
    throw new ErrorHandler('Missing refresh token for integration', 401);
  }

  const currentRefreshToken = decryptToken(integration.encryptedRefreshToken);
  const refreshed = await adapter.refreshAccessToken(currentRefreshToken);

  if (!refreshed?.accessToken) {
    throw new ErrorHandler('Provider did not return an access token', 502);
  }

  const nextEncryptedAccess = encryptToken(refreshed.accessToken);
  const nextEncryptedRefresh = encryptToken(refreshed.refreshToken || currentRefreshToken);
  const expiresAt = new Date(Date.now() + (Number(refreshed.expiresIn) || 3600) * 1000);

  const updateFields = {
    encryptedAccessToken: nextEncryptedAccess,
    encryptedRefreshToken: nextEncryptedRefresh,
    tokenExpiresAt: expiresAt,
    status: 'connected',
    lastError: { code: null, message: null, at: null },
  };
  if (Array.isArray(refreshed.grantedScopes) && refreshed.grantedScopes.length > 0) {
    updateFields.grantedScopes = refreshed.grantedScopes;
  }

  await Integration.findByIdAndUpdate(integration._id, updateFields);
  integration.encryptedAccessToken = nextEncryptedAccess;
  integration.encryptedRefreshToken = nextEncryptedRefresh;
  integration.tokenExpiresAt = expiresAt;
  integration.status = 'connected';

  return refreshed.accessToken;
}

async function refreshIntegrationTokens(integration, adapter) {
  const key = `${integration.user}:${integration.provider}`;
  if (inFlightRefreshes.has(key)) {
    return inFlightRefreshes.get(key);
  }

  const promise = performTokenRefresh(integration, adapter).finally(() => {
    inFlightRefreshes.delete(key);
  });
  inFlightRefreshes.set(key, promise);
  return promise;
}

async function executeWithRefresh(integration, adapter, operation) {
  if (!integration.encryptedAccessToken) {
    throw new ErrorHandler('Provider access token is missing. Please reconnect.', 401);
  }

  let accessToken = decryptToken(integration.encryptedAccessToken);
  const isExpired =
    integration.tokenExpiresAt &&
    new Date(integration.tokenExpiresAt).getTime() <= Date.now() + 30 * 1000;

  if (isExpired && integration.encryptedRefreshToken) {
    accessToken = await refreshIntegrationTokens(integration, adapter);
  }

  try {
    return await operation(accessToken);
  } catch (err) {
    if (err?.response?.status !== 401 || !integration.encryptedRefreshToken) {
      throw err;
    }

    const failedEncryptedRefresh = integration.encryptedRefreshToken;
    let freshAccessToken;
    try {
      freshAccessToken = await refreshIntegrationTokens(integration, adapter);
    } catch (refreshErr) {
      const status = refreshErr?.response?.status;
      if (status === 400 || status === 401) {
        const latest = await Integration.findById(integration._id).select(
          '+encryptedRefreshToken'
        );
        if (latest && latest.encryptedRefreshToken === failedEncryptedRefresh) {
          await Integration.findByIdAndUpdate(integration._id, {
            status: 'revoked',
            encryptedAccessToken: null,
            encryptedRefreshToken: null,
            tokenExpiresAt: null,
            lastError: {
              code: 'token_revoked',
              message: 'Authorization expired or revoked by provider. Please reconnect.',
              at: new Date(),
            },
          });
        }
        throw new ErrorHandler(
          'Health provider authorization expired or revoked. Please reconnect.',
          401
        );
      }
      throw refreshErr;
    }

    return operation(freshAccessToken);
  }
}

async function syncIntegration(userId, providerId, { syncType = 'manual', dataTypes } = {}) {
  const meta = getProviderMeta(providerId);
  const adapter = getActiveAdapter(providerId);

  if (!adapter.isConfigured()) {
    throw new ErrorHandler(`${meta.name} integration is not configured on this server.`, 503);
  }

  const integration = await Integration.findOne({ user: userId, provider: providerId }).select(
    '+encryptedAccessToken +encryptedRefreshToken'
  );

  if (!integration || integration.status !== 'connected' || !integration.encryptedAccessToken) {
    throw new ErrorHandler(`${meta.name} is not connected.`, 400);
  }

  const now = new Date();
  const cursorBefore = integration.syncCursor || null;
  let windowStart;
  if (cursorBefore && !Number.isNaN(new Date(cursorBefore).getTime())) {
    windowStart = new Date(cursorBefore);
  } else {
    windowStart = new Date(now.getTime() - INITIAL_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  }

  const syncRecord = new ActivitySync({
    user: userId,
    integration: integration._id,
    provider: providerId,
    syncType: !cursorBefore && syncType === 'manual' ? 'initial' : syncType,
    status: 'running',
    dataStream: integration.preferredStream || 'reconciled',
    dataTypesRequested: dataTypes || adapter.DEFAULT_SYNC_DATA_TYPES,
    cursorBefore,
    windowStart,
    windowEnd: now,
    startedAt: now,
  });
  await syncRecord.save();

  try {
    const result = await executeWithRefresh(integration, adapter, (token) =>
      adapter.fetchSyncData(token, {
        windowStart,
        windowEnd: now,
        dataTypes: dataTypes || adapter.DEFAULT_SYNC_DATA_TYPES,
      })
    );

    const hasDenied = (result.dataTypesDenied || []).length > 0;
    const allDenied =
      hasDenied && (result.dataTypesSucceeded || []).length === 0;
    const syncStatus = allDenied ? 'failed' : hasDenied ? 'partial' : 'completed';

    const processed = allDenied
      ? {
          recordsNormalized: 0,
          recordsInserted: 0,
          recordsUpdated: 0,
          recordsSkipped: 0,
          dailyMetricsCount: 0,
          rewardsAwarded: 0,
        }
      : await processSyncedProviderPayload({
          userId,
          integrationId: integration._id,
          provider: providerId,
          recordsByType: result.recordsByType || {},
          dataStream: result.dataStream || 'reconciled',
        });

    syncRecord.status = syncStatus;
    syncRecord.dataTypesSucceeded = result.dataTypesSucceeded || [];
    syncRecord.dataTypesDenied = result.dataTypesDenied || [];
    syncRecord.recordsFetched = result.recordsFetched || 0;
    syncRecord.recordsNormalized = processed.recordsNormalized || 0;
    syncRecord.recordsInserted = processed.recordsInserted || 0;
    syncRecord.recordsUpdated = processed.recordsUpdated || 0;
    syncRecord.recordsSkipped = processed.recordsSkipped || 0;
    syncRecord.cursorAfter = result.nextCursor || now.toISOString();
    syncRecord.completedAt = new Date();
    syncRecord.errorSummary = hasDenied
      ? `Partial scopes: denied ${result.dataTypesDenied.join(', ')}`
      : null;
    await syncRecord.save();

    await Integration.findByIdAndUpdate(integration._id, {
      lastSyncedAt: syncRecord.completedAt,
      lastSyncStatus: syncStatus,
      syncCursor: syncRecord.cursorAfter,
      lastError: hasDenied
        ? {
            code: 'partial_scope',
            message: `Missing permission for: ${result.dataTypesDenied.join(', ')}`,
            at: syncRecord.completedAt,
          }
        : { code: null, message: null, at: null },
    });

    return {
      sync: syncRecord,
      recordsFetched: syncRecord.recordsFetched,
      recordsNormalized: syncRecord.recordsNormalized,
      recordsInserted: syncRecord.recordsInserted,
      recordsUpdated: syncRecord.recordsUpdated,
      recordsSkipped: syncRecord.recordsSkipped,
      dailyMetricsCount: processed.dailyMetricsCount || 0,
      rewardsAwarded: processed.rewardsAwarded || 0,
      dataTypesSucceeded: syncRecord.dataTypesSucceeded,
      dataTypesDenied: syncRecord.dataTypesDenied,
      dataStream: syncRecord.dataStream,
    };
  } catch (err) {
    const code = err?.response?.status ? `HTTP_${err.response.status}` : 'SYNC_ERROR';
    const message = err?.message || 'Synchronization failed';

    syncRecord.status = 'failed';
    syncRecord.errorCode = String(code);
    syncRecord.errorMessage = String(message).slice(0, 500);
    syncRecord.errorSummary = syncRecord.errorMessage;
    syncRecord.completedAt = new Date();
    await syncRecord.save();

    await Integration.findByIdAndUpdate(integration._id, {
      lastSyncStatus: 'failed',
      lastError: {
        code: syncRecord.errorCode,
        message: syncRecord.errorMessage,
        at: syncRecord.completedAt,
      },
    });

    throw err;
  }
}

async function handleOAuthCallback(providerId, query = {}) {
  const meta = getProviderMeta(providerId);
  const adapter = getActiveAdapter(providerId);

  if (query.error) {
    throw new ErrorHandler(
      query.error_description || `${meta.name} authorization was cancelled (${query.error})`,
      400
    );
  }
  if (!query.code) {
    throw new ErrorHandler(`No authorization code received from ${meta.name}`, 400);
  }
  if (!adapter.isConfigured()) {
    throw new ErrorHandler(`${meta.name} integration is not configured`, 503);
  }

  const userId = verifyOAuthState(query.state, providerId);
  if (!userId) {
    throw new ErrorHandler('Invalid or expired OAuth state parameter', 400);
  }

  const tokens = await adapter.exchangeCodeForTokens(query.code);
  if (!tokens?.accessToken) {
    throw new ErrorHandler(`Failed to obtain access token from ${meta.name}`, 502);
  }

  let identity = { providerAccountId: null, legacyProviderUserId: null };
  try {
    identity = await adapter.getIdentity(tokens.accessToken);
  } catch {
    // Graceful degradation if profile.readonly scope was withheld by user
  }

  const encryptedAccessToken = encryptToken(tokens.accessToken);
  const existing = await Integration.findOne({ user: userId, provider: providerId }).select(
    '+encryptedRefreshToken'
  );
  const encryptedRefreshToken = tokens.refreshToken
    ? encryptToken(tokens.refreshToken)
    : existing?.encryptedRefreshToken || null;

  const expiresAt = new Date(Date.now() + (tokens.expiresIn || 3600) * 1000);
  const now = new Date();

  const integration = await Integration.findOneAndUpdate(
    { user: userId, provider: providerId },
    {
      $set: {
        user: userId,
        provider: providerId,
        providerAccountId: identity.providerAccountId,
        legacyProviderUserId: identity.legacyProviderUserId,
        status: 'connected',
        encryptedAccessToken,
        encryptedRefreshToken,
        tokenExpiresAt: expiresAt,
        grantedScopes: tokens.grantedScopes || [],
        missingScopes: tokens.missingScopes || [],
        preferredStream: 'reconciled',
        connectedAt: now,
        disconnectedAt: null,
        lastError: { code: null, message: null, at: null },
      },
    },
    { upsert: true, new: true }
  );

  // Google Health migration rule: prevent concurrent active legacy Fitbit link
  let migratedFromFitbit = false;
  if (providerId === 'google_health') {
    const user = await User.findById(userId);
    if (user && (user.fitbitAccessToken || user.fitbitRefreshToken || user.fitbitUserId)) {
      migratedFromFitbit = true;
      await User.findByIdAndUpdate(userId, {
        fitbitAccessToken: null,
        fitbitRefreshToken: null,
        fitbitUserId: null,
      });
    }
  }

  // Trigger initial sync non-fatally so OAuth link succeeds even if initial read returns partial/transient error
  let initialSync = null;
  try {
    initialSync = await syncIntegration(userId, providerId, { syncType: 'initial' });
  } catch (syncErr) {
    initialSync = { error: syncErr.message };
  }

  return {
    integration: sanitizeIntegration(integration),
    migratedFromFitbit,
    initialSync,
  };
}

async function disconnectIntegration(userId, providerId) {
  const meta = getProviderMeta(providerId);
  const adapter = getActiveAdapter(providerId);

  const integration = await Integration.findOne({ user: userId, provider: providerId }).select(
    '+encryptedAccessToken +encryptedRefreshToken'
  );

  if (!integration) {
    return { provider: providerId, status: 'disconnected' };
  }

  try {
    const tokenToRevoke = integration.encryptedRefreshToken
      ? decryptToken(integration.encryptedRefreshToken)
      : integration.encryptedAccessToken
        ? decryptToken(integration.encryptedAccessToken)
        : null;
    if (tokenToRevoke) {
      await adapter.revokeToken(tokenToRevoke);
    }
  } catch {
    // Upstream revocation failure must not trap the user in a connected state locally
  }

  const updated = await Integration.findOneAndUpdate(
    { _id: integration._id },
    {
      $set: {
        status: 'disconnected',
        encryptedAccessToken: null,
        encryptedRefreshToken: null,
        tokenExpiresAt: null,
        syncCursor: null,
        disconnectedAt: new Date(),
        lastError: { code: null, message: null, at: null },
      },
    },
    { new: true }
  );

  return {
    provider: providerId,
    name: meta.name,
    integration: sanitizeIntegration(updated),
  };
}

async function listIntegrationsForUser(userId) {
  const [user, integrations, recentSyncs] = await Promise.all([
    leanIfSupported(User.findById(userId)),
    leanIfSupported(Integration.find({ user: userId })),
    leanIfSupported(ActivitySync.find({ user: userId }).sort({ startedAt: -1 }).limit(15)),
  ]);

  if (!user) throw new ErrorHandler('User not found', 404);

  const byProvider = new Map(integrations.map((doc) => [doc.provider, doc]));

  const providers = PROVIDERS_META.map((meta) => {
    const doc = byProvider.get(meta.provider);
    const providerSyncs = recentSyncs
      .filter((s) => s.provider === meta.provider)
      .slice(0, 5)
      .map((s) => ({
        id: s._id,
        syncType: s.syncType,
        status: s.status,
        dataStream: s.dataStream,
        recordsFetched: s.recordsFetched,
        dataTypesSucceeded: s.dataTypesSucceeded,
        dataTypesDenied: s.dataTypesDenied,
        startedAt: s.startedAt,
        completedAt: s.completedAt,
        errorMessage: s.errorMessage || null,
      }));

    return {
      provider: meta.provider,
      name: meta.name,
      description: meta.description,
      available: meta.available,
      phase: meta.phase,
      configured: meta.adapter ? meta.adapter.isConfigured() : false,
      supportsOAuth: meta.supportsOAuth,
      supportsWebhooks: meta.supportsWebhooks,
      supportsReconciledStream: meta.supportsReconciledStream,
      requiresNativeBridge: Boolean(meta.requiresNativeBridge),
      connection: sanitizeIntegration(doc) || {
        provider: meta.provider,
        status: 'disconnected',
        grantedScopes: [],
        missingScopes: [],
        lastSyncedAt: null,
        lastSyncStatus: 'never',
        lastError: null,
      },
      recentSyncs: providerSyncs,
    };
  });

  return {
    encryptionConfigured: isTokenEncryptionConfigured(),
    providers,
    legacyFitbit: {
      isConnected: Boolean(user.fitbitAccessToken),
      deprecated: true,
      migrationRecommended: true,
    },
  };
}

async function getIntegrationStatus(userId, providerId) {
  const meta = getProviderMeta(providerId);
  const [doc, recentSyncs] = await Promise.all([
    leanIfSupported(Integration.findOne({ user: userId, provider: providerId })),
    leanIfSupported(ActivitySync.find({ user: userId, provider: providerId }).sort({ startedAt: -1 }).limit(5)),
  ]);

  return {
    provider: meta.provider,
    name: meta.name,
    available: meta.available,
    configured: meta.adapter ? meta.adapter.isConfigured() : false,
    connection: sanitizeIntegration(doc) || {
      provider: meta.provider,
      status: 'disconnected',
      grantedScopes: [],
      missingScopes: [],
      lastSyncedAt: null,
      lastSyncStatus: 'never',
      lastError: null,
    },
    recentSyncs,
  };
}

async function getSyncHistory(userId, providerId, limit = 10) {
  getProviderMeta(providerId);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const syncs = await leanIfSupported(
    ActivitySync.find({ user: userId, provider: providerId })
      .sort({ startedAt: -1 })
      .limit(safeLimit)
  );
  return syncs;
}

async function handleWebhook(providerId, req) {
  const adapter = getActiveAdapter(providerId);
  const verification = adapter.verifyWebhookRequest(req);
  if (!verification.verified) {
    throw new ErrorHandler(verification.reason || 'Unauthorized webhook', 401);
  }

  const event = adapter.parseWebhookNotification(req.body);
  if (!event.providerAccountId) {
    return { processed: false, reason: 'Missing providerAccountId in webhook payload' };
  }

  const integration = await Integration.findOne({
    provider: providerId,
    providerAccountId: event.providerAccountId,
    status: 'connected',
  });

  if (!integration) {
    return { processed: false, reason: 'No active integration matches providerAccountId' };
  }

  const syncResult = await syncIntegration(integration.user, providerId, {
    syncType: 'webhook',
    dataTypes: event.dataTypes,
  });

  return {
    processed: true,
    userId: integration.user,
    syncId: syncResult.sync._id,
    recordsFetched: syncResult.recordsFetched,
  };
}

module.exports = {
  signOAuthState,
  verifyOAuthState,
  initiateOAuthConnect,
  handleOAuthCallback,
  syncIntegration,
  disconnectIntegration,
  listIntegrationsForUser,
  getIntegrationStatus,
  getSyncHistory,
  handleWebhook,
};
