process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-fitness-quest';
process.env.TOKEN_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');

const app = require('../app');
const User = require('../models/User');
const { AppConfig } = require('../models/AppConfig');
const googleHealthAdapter = require('../services/providers/googleHealthAdapter');

function matchesQuery(doc, query = {}) {
  for (const [key, val] of Object.entries(query)) {
    if (key === '$or') {
      if (!val.some((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    if (String(doc[key]) !== String(val)) return false;
  }
  return true;
}

function makeChain(valFn) {
  const chain = {
    select() {
      return chain;
    },
    then(resolve, reject) {
      try {
        resolve(valFn());
      } catch (err) {
        reject(err);
      }
    },
  };
  return chain;
}

describe('Admin Integration Keys API (Only Admin + Encrypted Storage)', () => {
  let store;
  const savedEnvSnapshot = {
    GOOGLE_HEALTH_CLIENT_ID: process.env.GOOGLE_HEALTH_CLIENT_ID,
    GOOGLE_HEALTH_CLIENT_SECRET: process.env.GOOGLE_HEALTH_CLIENT_SECRET,
    GOOGLE_HEALTH_REDIRECT_URI: process.env.GOOGLE_HEALTH_REDIRECT_URI,
    GOOGLE_HEALTH_WEBHOOK_TOKEN: process.env.GOOGLE_HEALTH_WEBHOOK_TOKEN,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
  };

  beforeEach(() => {
    delete process.env.GOOGLE_HEALTH_CLIENT_ID;
    delete process.env.GOOGLE_HEALTH_CLIENT_SECRET;
    delete process.env.GOOGLE_HEALTH_REDIRECT_URI;
    delete process.env.GOOGLE_HEALTH_WEBHOOK_TOKEN;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;

    store = { users: [], configs: [] };

    User.findOne = (q) => makeChain(() => store.users.find((u) => matchesQuery(u, q)) || null);
    User.findById = (id) =>
      makeChain(() => store.users.find((u) => String(u._id) === String(id)) || null);
    User.prototype.save = async function () {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      const idx = store.users.findIndex((u) => String(u._id) === String(this._id));
      if (idx === -1) store.users.push(this);
      else store.users[idx] = this;
      return this;
    };

    AppConfig.findOne = (q) =>
      makeChain(() => store.configs.find((c) => matchesQuery(c, q)) || null);
    AppConfig.prototype.save = async function () {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      const idx = store.configs.findIndex((c) => String(c._id) === String(this._id));
      if (idx === -1) store.configs.push(this);
      else store.configs[idx] = this;
      return this;
    };
  });

  afterEach(() => {
    for (const [key, val] of Object.entries(savedEnvSnapshot)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  });

  async function registerAndLogin({ username, email, role = 'user' }) {
    const agent = request.agent(app);
    await agent.post('/signup').send({
      username,
      name: username.toUpperCase(),
      email,
      password: 'Password123',
      confirmPassword: 'Password123',
    });

    if (role === 'admin') {
      const user = store.users.find((u) => u.email === email);
      user.role = 'admin';
    }

    await agent.post('/login').send({ email, password: 'Password123' });
    return agent;
  }

  it('blocks non-admin users with 403 and allows admins to save encrypted secrets live', async () => {
    const normalAgent = await registerAndLogin({
      username: 'normal_user',
      email: 'normal@example.com',
      role: 'user',
    });
    const adminAgent = await registerAndLogin({
      username: 'site_admin',
      email: 'admin@example.com',
      role: 'admin',
    });

    // Non-admin is blocked on GET, PUT, and DELETE
    const deniedGet = await normalAgent.get('/api/admin/config');
    assert.equal(deniedGet.status, 403);

    const deniedPut = await normalAgent
      .put('/api/admin/config/googleHealth')
      .send({ clientId: 'fake-id', clientSecret: 'fake-secret' });
    assert.equal(deniedPut.status, 403);

    const deniedDelete = await normalAgent.delete('/api/admin/config/googleHealth');
    assert.equal(deniedDelete.status, 403);

    // Google Health is initially unconfigured
    assert.equal(googleHealthAdapter.isConfigured(), false);

    // Admin saves Google Health keys
    const saveRes = await adminAgent.put('/api/admin/config/googleHealth').send({
      clientId: '12345.apps.googleusercontent.com',
      clientSecret: 'GOCSPX-super-secret-value-9999',
      redirectUri: 'http://localhost:5000/api/integrations/google_health/callback',
      webhookToken: 'webhook-token-1234',
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.body.config.sections.googleHealth.configured, true);
    assert.equal(saveRes.body.config.sections.googleHealth.source, 'dashboard');

    // Secret is masked in API response (never plaintext)
    const serialized = JSON.stringify(saveRes.body);
    assert.equal(serialized.includes('GOCSPX-super-secret-value-9999'), false);
    assert.equal(serialized.includes('webhook-token-1234'), false);
    assert.equal(
      saveRes.body.config.sections.googleHealth.fields.clientSecret.masked,
      '••••9999'
    );

    // Stored encrypted in MongoDB AppConfig document
    assert.equal(store.configs.length, 1);
    assert.match(store.configs[0].googleHealth.encryptedClientSecret, /^v1:/);
    assert.match(store.configs[0].googleHealth.encryptedWebhookToken, /^v1:/);

    // Applied immediately to runtime without server restart
    assert.equal(googleHealthAdapter.isConfigured(), true);
    assert.equal(process.env.GOOGLE_HEALTH_CLIENT_SECRET, 'GOCSPX-super-secret-value-9999');

    // Editing redirectUri with blank secret preserves existing encrypted secret
    const partialUpdate = await adminAgent.put('/api/admin/config/googleHealth').send({
      clientId: '12345.apps.googleusercontent.com',
      clientSecret: '',
      redirectUri: 'https://fitnessquest.example.com/api/integrations/google_health/callback',
    });
    assert.equal(partialUpdate.status, 200);
    assert.equal(process.env.GOOGLE_HEALTH_CLIENT_SECRET, 'GOCSPX-super-secret-value-9999');

    // Admin clears saved section
    const clearRes = await adminAgent.delete('/api/admin/config/googleHealth');
    assert.equal(clearRes.status, 200);
    assert.equal(clearRes.body.config.sections.googleHealth.configured, false);
    assert.equal(googleHealthAdapter.isConfigured(), false);
  });
});
