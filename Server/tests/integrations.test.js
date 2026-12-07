process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-fitness-quest';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const axios = require('axios');
const bcrypt = require('bcrypt');

const app = require('../app');
const User = require('../models/User');
const { Integration } = require('../models/Integration');
const ActivitySync = require('../models/ActivitySync');
const {
  encryptToken,
  decryptToken,
  isTokenEncryptionConfigured,
} = require('../utils/tokenEncryption');
const healthIntegrationService = require('../services/healthIntegrationService');

const TEST_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function createStore() {
  return {
    users: [],
    integrations: [],
    syncs: [],
  };
}

function makeChain(itemsFn) {
  let sortObj = null;
  let limitNum = null;
  const chain = {
    session() { return chain; },
    select() { return chain; },
    sort(obj) { sortObj = obj; return chain; },
    limit(n) { limitNum = n; return chain; },
    then(resolve, reject) {
      try {
        let out = [...itemsFn()];
        if (sortObj?.startedAt) {
          out.sort((a, b) => sortObj.startedAt * (new Date(a.startedAt) - new Date(b.startedAt)));
        }
        if (limitNum !== null) out = out.slice(0, limitNum);
        resolve(out);
      } catch (err) {
        reject(err);
      }
    },
  };
  return chain;
}

function makeSingleChain(itemFn) {
  const chain = {
    session() { return chain; },
    select() { return chain; },
    then(resolve, reject) {
      try {
        resolve(itemFn());
      } catch (err) {
        reject(err);
      }
    },
  };
  return chain;
}

function matches(doc, query = {}) {
  for (const [k, v] of Object.entries(query)) {
    if (k === '$or') {
      if (!v.some((sub) => matches(doc, sub))) return false;
      continue;
    }
    if (String(doc[k]) !== String(v)) return false;
  }
  return true;
}

function installMocks(store) {
  User.findOne = (q) => makeSingleChain(() => store.users.find((u) => matches(u, q)) || null);
  User.findById = (id) => makeSingleChain(() => store.users.find((u) => String(u._id) === String(id)) || null);
  User.findByIdAndUpdate = async (id, upd) => {
    const u = store.users.find((x) => String(x._id) === String(id));
    if (!u) return null;
    Object.assign(u, upd.$set || upd);
    return u;
  };
  User.prototype.save = async function save() {
    if (!this._id) this._id = new mongoose.Types.ObjectId();
    const idx = store.users.findIndex((u) => String(u._id) === String(this._id));
    if (idx === -1) store.users.push(this);
    else store.users[idx] = this;
    return this;
  };

  Integration.find = (q) => makeChain(() => store.integrations.filter((i) => matches(i, q)));
  Integration.findOne = (q) => makeSingleChain(() => store.integrations.find((i) => matches(i, q)) || null);
  Integration.findById = (id) => makeSingleChain(() => store.integrations.find((i) => String(i._id) === String(id)) || null);
  Integration.findByIdAndUpdate = async (id, upd) => {
    const i = store.integrations.find((x) => String(x._id) === String(id));
    if (!i) return null;
    Object.assign(i, upd.$set || upd);
    return i;
  };
  Integration.findOneAndUpdate = async (q, upd, opts = {}) => {
    let i = store.integrations.find((x) => matches(x, q));
    if (!i && opts.upsert) {
      i = { _id: new mongoose.Types.ObjectId(), ...q };
      store.integrations.push(i);
    }
    if (!i) return null;
    Object.assign(i, upd.$set || upd);
    return i;
  };

  ActivitySync.find = (q) => makeChain(() => store.syncs.filter((s) => matches(s, q)));
  ActivitySync.prototype.save = async function save() {
    if (!this._id) this._id = new mongoose.Types.ObjectId();
    const idx = store.syncs.findIndex((s) => String(s._id) === String(this._id));
    if (idx === -1) store.syncs.push(this);
    else store.syncs[idx] = this;
    return this;
  };
}

async function seedUserAndLogin(store, email = 'gh@example.com') {
  const password = await bcrypt.hash('Password123', 10);
  const user = new User({
    _id: new mongoose.Types.ObjectId(),
    username: `hero_${crypto.randomBytes(3).toString('hex')}`,
    name: 'Health Hero',
    email,
    password,
    XP: 420,
    Points: 145,
    level: 3,
    achievements: ['first_step'],
    fitbitAccessToken: 'legacy-fitbit-access',
    fitbitRefreshToken: 'legacy-fitbit-refresh',
    fitbitUserId: 'FITBIT-99',
  });
  store.users.push(user);

  const agent = request.agent(app);
  const loginRes = await agent.post('/login').send({ email, password: 'Password123' });
  assert.equal(loginRes.status, 200);
  return { agent, user };
}

describe('Phase 1 — Google Health Integration & Token Encryption', () => {
  let store;
  const origAxiosPost = axios.post;
  const origAxiosGet = axios.get;

  beforeEach(() => {
    store = createStore();
    installMocks(store);
    process.env.TOKEN_ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;
    process.env.GOOGLE_HEALTH_CLIENT_ID = 'google-client-id';
    process.env.GOOGLE_HEALTH_CLIENT_SECRET = 'google-client-secret';
    process.env.GOOGLE_HEALTH_REDIRECT_URI = 'http://localhost:5000/api/integrations/google_health/callback';
    process.env.GOOGLE_HEALTH_WEBHOOK_TOKEN = 'webhook-secret-123';
    process.env.FRONTEND_URL = 'http://localhost:5173';
  });

  afterEach(() => {
    axios.post = origAxiosPost;
    axios.get = origAxiosGet;
    delete process.env.TOKEN_ENCRYPTION_KEY;
    delete process.env.GOOGLE_HEALTH_CLIENT_ID;
    delete process.env.GOOGLE_HEALTH_CLIENT_SECRET;
    delete process.env.GOOGLE_HEALTH_REDIRECT_URI;
    delete process.env.GOOGLE_HEALTH_WEBHOOK_TOKEN;
  });

  it('encrypts and decrypts OAuth tokens using AES-256-GCM and rejects tampering', () => {
    assert.equal(isTokenEncryptionConfigured(), true);

    const encrypted = encryptToken('secret-access-token-123');
    assert.ok(encrypted.startsWith('v1:'));
    assert.equal(encrypted.includes('secret-access-token-123'), false);
    assert.equal(decryptToken(encrypted), 'secret-access-token-123');

    const parts = encrypted.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:AAAA${parts[3].slice(4)}`;
    assert.throws(() => decryptToken(tampered));

    delete process.env.TOKEN_ENCRYPTION_KEY;
    assert.equal(isTokenEncryptionConfigured(), false);
    assert.throws(() => encryptToken('abc'));
  });

  it('reports configured state honestly and rejects unimplemented future providers without fake connections', async () => {
    const { agent } = await seedUserAndLogin(store);

    const res = await agent.get('/api/integrations');
    assert.equal(res.status, 200);
    assert.equal(res.body.encryptionConfigured, true);
    assert.equal(res.body.legacyFitbit.isConnected, true);
    assert.equal(res.body.legacyFitbit.deprecated, true);

    const gh = res.body.providers.find((p) => p.provider === 'google_health');
    assert.equal(gh.available, true);
    assert.equal(gh.configured, true);

    const strava = res.body.providers.find((p) => p.provider === 'strava');
    assert.equal(strava.available, false);
    const stravaConnect = await agent.get('/api/integrations/strava/connect?mode=json');
    assert.equal(stravaConnect.status, 501);

    delete process.env.GOOGLE_HEALTH_CLIENT_ID;
    const unconfiguredConnect = await agent.get('/api/integrations/google_health/connect?mode=json');
    assert.equal(unconfiguredConnect.status, 503);
  });

  it('completes Google Health OAuth callback with encrypted tokens, clears legacy Fitbit link, preserves RPG stats, and blocks dual-linking', async () => {
    const { agent, user } = await seedUserAndLogin(store);

    const connectRes = await agent.get('/api/integrations/google_health/connect?mode=json');
    assert.equal(connectRes.status, 200);
    const parsedUrl = new URL(connectRes.body.authUrl);
    assert.equal(parsedUrl.origin, 'https://accounts.google.com');
    assert.equal(parsedUrl.searchParams.get('access_type'), 'offline');
    const state = parsedUrl.searchParams.get('state');
    assert.ok(state);

    // Tampered state must fail cleanly
    const badStateRes = await request(app).get(
      '/api/integrations/google_health/callback?code=auth-code&state=tampered-state'
    );
    assert.equal(badStateRes.status, 302);
    assert.match(badStateRes.headers.location, /status=failed/);

    // Mock Google token exchange, identity, and initial sync endpoints
    axios.post = async (url) => {
      assert.equal(url, 'https://oauth2.googleapis.com/token');
      return {
        data: {
          access_token: 'gh-access-1',
          refresh_token: 'gh-refresh-1',
          expires_in: 3600,
          // Simulate partial consent (activity granted, profile withheld)
          scope: 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
        },
      };
    };
    axios.get = async (url) => {
      if (url.endsWith('/getIdentity')) {
        return { data: { healthUserId: 'gh-user-42', legacyUserId: 'FITBIT-99' } };
      }
      if (url.includes('/dataTypes/steps/dataPoints')) {
        return { data: { dataPoints: [{ id: 'dp-1' }, { id: 'dp-2' }] } };
      }
      return { data: { dataPoints: [] } };
    };

    const cbRes = await request(app).get(
      `/api/integrations/google_health/callback?code=valid-code&state=${encodeURIComponent(state)}`
    );
    assert.equal(cbRes.status, 302);
    assert.match(cbRes.headers.location, /integration=google_health&status=success&migrated=fitbit/);

    // Encrypted tokens saved; plaintext NOT stored or exposed
    assert.equal(store.integrations.length, 1);
    const savedInt = store.integrations[0];
    assert.equal(savedInt.status, 'connected');
    assert.equal(savedInt.providerAccountId, 'gh-user-42');
    assert.equal(decryptToken(savedInt.encryptedAccessToken), 'gh-access-1');
    assert.equal(decryptToken(savedInt.encryptedRefreshToken), 'gh-refresh-1');
    assert.deepEqual(savedInt.missingScopes, [
      'https://www.googleapis.com/auth/googlehealth.profile.readonly',
    ]);

    // Legacy Fitbit tokens cleared (no concurrent dual-link), while XP/Coins/Level/Achievements preserved
    assert.equal(user.fitbitAccessToken, null);
    assert.equal(user.fitbitRefreshToken, null);
    assert.equal(user.XP, 420);
    assert.equal(user.Points, 145);
    assert.equal(user.level, 3);
    assert.deepEqual(user.achievements, ['first_step']);

    // Initial sync recorded
    assert.equal(store.syncs.length, 1);
    assert.equal(store.syncs[0].syncType, 'initial');
    assert.equal(store.syncs[0].status, 'completed');
    assert.equal(store.syncs[0].recordsFetched, 2);

    // Public list response must never expose encrypted or plaintext tokens
    const listRes = await agent.get('/api/integrations');
    assert.equal(listRes.status, 200);
    const serialized = JSON.stringify(listRes.body);
    assert.equal(serialized.includes('gh-access-1'), false);
    assert.equal(serialized.includes('gh-refresh-1'), false);
    assert.equal(serialized.includes('encryptedAccessToken'), false);
    assert.equal(listRes.body.legacyFitbit.isConnected, false);

    // Legacy /connect-fitbit blocks concurrent link
    const fitbitBlockRes = await agent.get('/api/dashboard/connect-fitbit');
    assert.equal(fitbitBlockRes.status, 409);
  });

  it('refreshes tokens single-flight on concurrent 401s, handles partial 403 scopes, and marks revoked on invalid_grant', async () => {
    const { agent, user } = await seedUserAndLogin(store);

    const integration = {
      _id: new mongoose.Types.ObjectId(),
      user: user._id,
      provider: 'google_health',
      providerAccountId: 'gh-user-42',
      status: 'connected',
      encryptedAccessToken: encryptToken('expired-gh-token'),
      encryptedRefreshToken: encryptToken('valid-gh-refresh'),
      tokenExpiresAt: new Date(Date.now() + 3600 * 1000),
      grantedScopes: ['https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly'],
      preferredStream: 'reconciled',
    };
    store.integrations.push(integration);

    let refreshCalls = 0;
    axios.post = async () => {
      refreshCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return {
        data: {
          access_token: 'rotated-gh-access',
          refresh_token: 'rotated-gh-refresh',
          expires_in: 3600,
        },
      };
    };

    axios.get = async (url, cfg) => {
      if (cfg.headers.Authorization === 'Bearer expired-gh-token') {
        const err = new Error('Unauthorized');
        err.response = { status: 401 };
        throw err;
      }
      assert.equal(cfg.headers.Authorization, 'Bearer rotated-gh-access');
      // Simulate partial consent (403 for distance)
      if (url.includes('/dataTypes/distance/dataPoints')) {
        const err = new Error('Forbidden');
        err.response = { status: 403 };
        throw err;
      }
      if (url.includes('/dataTypes/steps/dataPoints')) {
        return { data: { dataPoints: [{ id: 's-1' }] } };
      }
      return { data: { dataPoints: [] } };
    };

    // Concurrent sync requests trigger ONE refresh call and mark partial scope gracefully
    const [syncA, syncB] = await Promise.all([
      agent.post('/api/integrations/google_health/sync'),
      agent.post('/api/integrations/google_health/sync'),
    ]);
    assert.equal(syncA.status, 200);
    assert.equal(syncB.status, 200);
    assert.equal(refreshCalls, 1);
    assert.equal(syncA.body.sync.status, 'partial');
    assert.deepEqual(syncA.body.dataTypesDenied, ['distance']);
    assert.equal(decryptToken(integration.encryptedAccessToken), 'rotated-gh-access');
    assert.equal(decryptToken(integration.encryptedRefreshToken), 'rotated-gh-refresh');

    // Refresh failure with 400 invalid_grant revokes integration & clears tokens
    axios.get = async () => {
      const err = new Error('Unauthorized');
      err.response = { status: 401 };
      throw err;
    };
    axios.post = async () => {
      const err = new Error('invalid_grant');
      err.response = { status: 400 };
      throw err;
    };

    const revokedRes = await agent.post('/api/integrations/google_health/sync');
    assert.equal(revokedRes.status, 401);
    assert.equal(integration.status, 'revoked');
    assert.equal(integration.encryptedAccessToken, null);
    assert.equal(integration.encryptedRefreshToken, null);
  });

  it('verifies webhook tokens, processes Pub/Sub sync, and revokes on disconnect without losing sync history', async () => {
    const { agent, user } = await seedUserAndLogin(store);

    const integration = {
      _id: new mongoose.Types.ObjectId(),
      user: user._id,
      provider: 'google_health',
      providerAccountId: 'gh-user-99',
      status: 'connected',
      encryptedAccessToken: encryptToken('active-gh-token'),
      encryptedRefreshToken: encryptToken('active-gh-refresh'),
      tokenExpiresAt: new Date(Date.now() + 3600 * 1000),
      preferredStream: 'reconciled',
    };
    store.integrations.push(integration);

    // Invalid webhook token rejected
    const unauthHook = await request(app)
      .post('/api/integrations/google_health/webhook')
      .set('x-webhook-token', 'wrong-secret')
      .send({});
    assert.equal(unauthHook.status, 401);

    axios.get = async (url) => {
      if (url.includes('/dataTypes/steps/dataPoints')) {
        return { data: { dataPoints: [{ id: 'w-1' }] } };
      }
      return { data: { dataPoints: [] } };
    };

    const pubSubData = Buffer.from(
      JSON.stringify({ healthUserId: 'gh-user-99', dataTypes: ['steps'] }),
      'utf8'
    ).toString('base64');

    const okHook = await request(app)
      .post('/api/integrations/google_health/webhook')
      .set('x-webhook-token', 'webhook-secret-123')
      .send({ message: { data: pubSubData } });

    assert.equal(okHook.status, 200);
    assert.equal(okHook.body.processed, true);
    assert.equal(okHook.body.recordsFetched, 1);

    let revokedUpstream = false;
    axios.post = async (url) => {
      if (url === 'https://oauth2.googleapis.com/revoke') {
        revokedUpstream = true;
      }
      return { status: 200, data: {} };
    };

    const discRes = await agent.post('/api/integrations/google_health/disconnect');
    assert.equal(discRes.status, 200);
    assert.equal(revokedUpstream, true);
    assert.equal(integration.status, 'disconnected');
    assert.equal(integration.encryptedAccessToken, null);
    assert.equal(integration.encryptedRefreshToken, null);
    assert.equal(store.syncs.length, 1); // Sync history preserved

    // Confirm verifyOAuthState rejects cross-provider token reuse
    const state = healthIntegrationService.signOAuthState(String(user._id), 'google_health');
    assert.equal(healthIntegrationService.verifyOAuthState(state, 'strava'), null);
  });
});
