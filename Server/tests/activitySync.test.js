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
const { ActivityLog } = require('../models/ActivityLog');
const { Integration } = require('../models/Integration');
const ActivitySync = require('../models/ActivitySync');
const ImportedActivity = require('../models/ImportedActivity');
const DailyHealthMetric = require('../models/DailyHealthMetric');
const { RewardTransaction } = require('../models/RewardTransaction');
const QuestProgress = require('../models/QuestProgress');
const BossProgress = require('../models/BossProgress');
const { encryptToken } = require('../utils/tokenEncryption');
const {
  normalizeGoogleHealthData,
  toDateKeyWithOffset,
  parseOffsetMinutes,
} = require('../services/activityNormalizer');
const { MAX_DAILY_AUTO_XP } = require('../services/rewardTransactionService');
const { markLegacyActivities } = require('../migrations/markLegacyActivities');

const TEST_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function matches(doc, query = {}) {
  for (const [k, v] of Object.entries(query)) {
    if (k === '$or') {
      if (!v.some((sub) => matches(doc, sub))) return false;
      continue;
    }
    const docVal = doc[k];
    if (v && typeof v === 'object' && !(v instanceof Date) && !(v instanceof mongoose.Types.ObjectId)) {
      if (v.$gte !== undefined && !(new Date(docVal) >= new Date(v.$gte))) return false;
      if (v.$lte !== undefined && !(new Date(docVal) <= new Date(v.$lte))) return false;
      if (v.$in !== undefined && !v.$in.includes(docVal)) return false;
      if (v.$ne !== undefined && docVal === v.$ne) return false;
      continue;
    }
    if (String(docVal) !== String(v)) return false;
  }
  return true;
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
        if (sortObj?.startedAt) out.sort((a, b) => sortObj.startedAt * (new Date(a.startedAt) - new Date(b.startedAt)));
        if (sortObj?.date) out.sort((a, b) => sortObj.date * (new Date(a.date) - new Date(b.date)));
        if (sortObj?.startTime) out.sort((a, b) => sortObj.startTime * (new Date(a.startTime) - new Date(b.startTime)));
        if (sortObj?.dateKey) out.sort((a, b) => sortObj.dateKey * String(a.dateKey).localeCompare(String(b.dateKey)));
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

function createStore() {
  return {
    users: [],
    activities: [],
    integrations: [],
    syncs: [],
    imported: [],
    dailyMetrics: [],
    rewards: [],
    quests: [],
    bosses: [],
  };
}

function installMocks(store) {
  User.findOne = (q) => makeSingleChain(() => store.users.find((u) => matches(u, q)) || null);
  User.findById = (id) => makeSingleChain(() => store.users.find((u) => String(u._id) === String(id)) || null);
  User.findByIdAndUpdate = async (id, upd) => {
    const u = store.users.find((x) => String(x._id) === String(id));
    if (u) Object.assign(u, upd.$set || upd);
    return u;
  };
  User.prototype.save = async function save() {
    if (!this._id) this._id = new mongoose.Types.ObjectId();
    const idx = store.users.findIndex((u) => String(u._id) === String(this._id));
    if (idx === -1) store.users.push(this);
    else store.users[idx] = this;
    return this;
  };

  ActivityLog.find = (q) => makeChain(() => store.activities.filter((a) => matches(a, q)));
  ActivityLog.countDocuments = (q) => makeSingleChain(() => store.activities.filter((a) => matches(a, q)).length);
  ActivityLog.aggregate = (pipeline) => {
    const match = pipeline.find((p) => p.$match)?.$match || {};
    const rows = store.activities.filter((a) => matches(a, match));
    return makeSingleChain(() =>
      rows.length
        ? [{
            _id: null,
            totalActivities: rows.length,
            totalMinutes: rows.reduce((s, r) => s + (r.duration || 0), 0),
            totalDistance: rows.reduce((s, r) => s + (r.distance || 0), 0),
          }]
        : []
    );
  };
  ActivityLog.updateMany = async (filter, upd) => {
    let matchedCount = 0;
    let modifiedCount = 0;
    for (const a of store.activities) {
      const missingSource = a.source === undefined || a.source === null;
      if (filter.$or && missingSource) {
        matchedCount += 1;
        Object.assign(a, upd.$set || upd);
        modifiedCount += 1;
      }
    }
    return { matchedCount, modifiedCount };
  };

  Integration.find = (q) => makeChain(() => store.integrations.filter((i) => matches(i, q)));
  Integration.findOne = (q) => makeSingleChain(() => store.integrations.find((i) => matches(i, q)) || null);
  Integration.findById = (id) => makeSingleChain(() => store.integrations.find((i) => String(i._id) === String(id)) || null);
  Integration.findByIdAndUpdate = async (id, upd) => {
    const i = store.integrations.find((x) => String(x._id) === String(id));
    if (i) Object.assign(i, upd.$set || upd);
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

  ImportedActivity.find = (q) => makeChain(() => store.imported.filter((x) => matches(x, q)));
  ImportedActivity.findOne = (q) => makeSingleChain(() => store.imported.find((x) => matches(x, q)) || null);
  ImportedActivity.prototype.save = async function save() {
    const dup = store.imported.find(
      (x) =>
        String(x._id) !== String(this._id) &&
        String(x.user) === String(this.user) &&
        x.provider === this.provider &&
        x.providerRecordId === this.providerRecordId
    );
    if (dup) {
      const err = new Error('Duplicate key');
      err.code = 11000;
      throw err;
    }
    if (!this._id) this._id = new mongoose.Types.ObjectId();
    const idx = store.imported.findIndex((x) => String(x._id) === String(this._id));
    if (idx === -1) store.imported.push(this);
    else store.imported[idx] = this;
    return this;
  };

  DailyHealthMetric.find = (q) => makeChain(() => store.dailyMetrics.filter((x) => matches(x, q)));
  DailyHealthMetric.findOneAndUpdate = async (q, upd) => {
    let doc = store.dailyMetrics.find((x) => matches(x, q));
    if (!doc) {
      doc = { _id: new mongoose.Types.ObjectId(), ...q };
      store.dailyMetrics.push(doc);
    }
    Object.assign(doc, upd.$set || upd);
    return doc;
  };

  RewardTransaction.find = (q) => makeChain(() => store.rewards.filter((x) => matches(x, q)));
  RewardTransaction.findOne = (q) => makeSingleChain(() => store.rewards.find((x) => matches(x, q)) || null);
  RewardTransaction.prototype.save = async function save() {
    const dup = store.rewards.find(
      (x) => String(x.user) === String(this.user) && x.idempotencyKey === this.idempotencyKey
    );
    if (dup) {
      const err = new Error('Duplicate reward key');
      err.code = 11000;
      throw err;
    }
    if (!this._id) this._id = new mongoose.Types.ObjectId();
    store.rewards.push(this);
    return this;
  };

  QuestProgress.findOne = (q) => makeSingleChain(() => store.quests.find((x) => matches(x, q)) || null);
  QuestProgress.prototype.save = async function save() {
    if (!this._id) this._id = new mongoose.Types.ObjectId();
    const idx = store.quests.findIndex((q) => String(q._id) === String(this._id));
    if (idx === -1) store.quests.push(this);
    else store.quests[idx] = this;
    return this;
  };

  BossProgress.findOne = (q) => makeSingleChain(() => store.bosses.find((x) => matches(x, q)) || null);
  BossProgress.countDocuments = (q) => makeSingleChain(() => store.bosses.filter((x) => matches(x, q)).length);
  BossProgress.prototype.save = async function save() {
    if (!this._id) this._id = new mongoose.Types.ObjectId();
    const idx = store.bosses.findIndex((b) => String(b._id) === String(this._id));
    if (idx === -1) store.bosses.push(this);
    else store.bosses[idx] = this;
    return this;
  };
}

async function seedUserWithGoogleHealth(store) {
  const password = await bcrypt.hash('Password123', 10);
  const user = new User({
    _id: new mongoose.Types.ObjectId(),
    username: `sync_${crypto.randomBytes(3).toString('hex')}`,
    name: 'Sync Hero',
    email: 'sync@example.com',
    password,
    XP: 100,
    Points: 40,
    level: 2,
    attributes: { strength: 10, agility: 10, endurance: 10, vitality: 10 },
    achievements: [],
  });
  store.users.push(user);

  const integration = {
    _id: new mongoose.Types.ObjectId(),
    user: user._id,
    provider: 'google_health',
    providerAccountId: 'gh-sync-1',
    status: 'connected',
    encryptedAccessToken: encryptToken('gh-token-ok'),
    encryptedRefreshToken: encryptToken('gh-refresh-ok'),
    tokenExpiresAt: new Date(Date.now() + 3600 * 1000),
    grantedScopes: ['https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly'],
    preferredStream: 'reconciled',
  };
  store.integrations.push(integration);

  const agent = request.agent(app);
  const loginRes = await agent.post('/login').send({ email: 'sync@example.com', password: 'Password123' });
  assert.equal(loginRes.status, 200);
  return { agent, user, integration };
}

describe('Phase 2 — Automatic Activity Normalization, Deduplication & Reward Idempotency', () => {
  let store;
  const origGet = axios.get;

  beforeEach(() => {
    store = createStore();
    installMocks(store);
    process.env.TOKEN_ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;
    process.env.GOOGLE_HEALTH_CLIENT_ID = 'gcid';
    process.env.GOOGLE_HEALTH_CLIENT_SECRET = 'gcsec';
    process.env.GOOGLE_HEALTH_REDIRECT_URI = 'http://localhost:5000/api/integrations/google_health/callback';
  });

  afterEach(() => {
    axios.get = origGet;
    delete process.env.TOKEN_ENCRYPTION_KEY;
    delete process.env.GOOGLE_HEALTH_CLIENT_ID;
    delete process.env.GOOGLE_HEALTH_CLIENT_SECRET;
    delete process.env.GOOGLE_HEALTH_REDIRECT_URI;
  });

  it('normalizes workouts and daily metrics accurately while keeping missing metrics null and preserving timezone dateKeys', () => {
    assert.equal(parseOffsetMinutes('+05:30'), 330);
    // 2026-12-06T20:00:00Z in UTC+05:30 is Dec 7 morning!
    assert.equal(toDateKeyWithOffset('2026-12-06T20:00:00.000Z', 330), '2026-12-07');

    const normalized = normalizeGoogleHealthData({
      exercise: [
        {
          id: 'ex-100',
          interval: {
            startTime: '2026-12-06T07:00:00.000Z',
            endTime: '2026-12-06T07:35:00.000Z',
            startTimeOffset: '+05:30',
          },
          exercise: {
            exerciseType: 'RUNNING',
            displayName: 'Morning 5K Run',
            metrics: { distanceMeters: 5000 }, // calories, heart rate, steps absent!
          },
        },
      ],
      steps: [
        {
          interval: {
            startTime: '2026-12-06T00:00:00.000Z',
            endTime: '2026-12-06T23:59:59.000Z',
            startTimeOffset: '+05:30',
          },
          steps: { count: 8200 },
        },
      ],
    });

    assert.equal(normalized.workouts.length, 1);
    const w = normalized.workouts[0];
    assert.equal(w.activityType, 'running');
    assert.equal(w.durationSeconds, 2100);
    assert.equal(w.distanceMeters, 5000);
    assert.equal(w.calories, null); // Missing stays null, never fabricated as 0
    assert.equal(w.averageHeartRate, null);
    assert.equal(w.steps, null);
    assert.equal(w.dateKey, '2026-12-06');

    assert.equal(normalized.dailyMetrics.length, 1);
    assert.equal(normalized.dailyMetrics[0].steps, 8200);
    assert.equal(normalized.dailyMetrics[0].sleepMinutes, null);
    assert.equal(normalized.dailyMetrics[0].weightKg, null);
  });

  it('syncs, retries transient 503, deduplicates on re-sync, updates modified records, and awards idempotent RPG progression', async () => {
    const { agent, user } = await seedUserWithGoogleHealth(store);

    // Seed 1 historical legacy activity to verify backward-compatibility & preservation
    store.activities.push({
      _id: new mongoose.Types.ObjectId(),
      user: user._id,
      type: 'walking',
      title: 'Legacy Walk',
      duration: 20,
      distance: 1.5,
      xpEarned: 28,
      coinsEarned: 10,
      date: new Date('2026-12-05T10:00:00.000Z'),
    });

    const migSummary = await markLegacyActivities();
    assert.equal(migSummary.modifiedCount, 1);
    assert.equal(store.activities[0].source, 'legacy_manual');
    assert.equal(await markLegacyActivities().then((r) => r.modifiedCount), 0); // Idempotent!

    let attemptCounter = 0;
    const todayIso = new Date().toISOString().slice(0, 10);
    let currentCalories = null;

    axios.get = async (url) => {
      if (url.includes('/dataTypes/exercise/dataPoints')) {
        attemptCounter += 1;
        if (attemptCounter === 1) {
          const err = new Error('Temporary 503');
          err.response = { status: 503 };
          throw err;
        }
        return {
          data: {
            dataPoints: [
              {
                id: 'gh-run-1',
                interval: {
                  startTime: `${todayIso}T06:00:00.000Z`,
                  endTime: `${todayIso}T06:30:00.000Z`,
                },
                exercise: {
                  exerciseType: 'RUNNING',
                  displayName: 'Synced Run',
                  metrics: {
                    distanceMeters: 4000,
                    ...(currentCalories !== null ? { calories: currentCalories } : {}),
                  },
                },
              },
            ],
          },
        };
      }
      if (url.includes('/dataTypes/steps/dataPoints')) {
        return {
          data: {
            dataPoints: [
              {
                interval: {
                  startTime: `${todayIso}T00:00:00.000Z`,
                  endTime: `${todayIso}T23:59:59.000Z`,
                },
                steps: { count: 6500 },
              },
            ],
          },
        };
      }
      return { data: { dataPoints: [] } };
    };

    // First sync: retries 503 once, inserts 1 workout + 1 daily metric, awards XP once + step milestone once
    const firstSync = await agent.post('/api/integrations/google_health/sync');
    assert.equal(firstSync.status, 200);
    assert.equal(firstSync.body.recordsInserted, 1);
    assert.equal(firstSync.body.recordsUpdated, 0);
    assert.equal(firstSync.body.recordsSkipped, 0);
    assert.equal(store.imported.length, 1);
    assert.equal(store.dailyMetrics.length, 1);
    assert.equal(store.rewards.length, 2); // 1 imported_activity + 1 daily_steps 5000 milestone

    const xpAfterFirstSync = user.XP;
    const coinsAfterFirstSync = user.Points;
    assert.ok(xpAfterFirstSync > 100);
    assert.ok(coinsAfterFirstSync > 40);

    // Second sync with identical payload: skipped, zero extra XP
    const secondSync = await agent.post('/api/integrations/google_health/sync');
    assert.equal(secondSync.status, 200);
    assert.equal(secondSync.body.recordsInserted, 0);
    assert.equal(secondSync.body.recordsSkipped, 1);
    assert.equal(user.XP, xpAfterFirstSync);
    assert.equal(user.Points, coinsAfterFirstSync);
    assert.equal(store.rewards.length, 2);

    // Third sync with updated calories on same workout: updates ImportedActivity without double-rewarding!
    currentCalories = 310;
    const thirdSync = await agent.post('/api/integrations/google_health/sync');
    assert.equal(thirdSync.status, 200);
    assert.equal(thirdSync.body.recordsUpdated, 1);
    assert.equal(store.imported[0].calories, 310);
    assert.equal(store.imported[0].syncStatus, 'updated');
    assert.equal(user.XP, xpAfterFirstSync);

    // Verify status & summary endpoints reflect real synced + legacy data cleanly
    const statusRes = await agent.get('/api/integrations/google_health/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.connection.status, 'connected');
    assert.equal(statusRes.body.recentSyncs[0].recordsUpdated, 1);

    const summaryRes = await agent.get('/api/activities/summary');
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.body.today.steps, 6500);
    assert.equal(summaryRes.body.today.metricsSource, 'google_health');
    assert.ok(summaryRes.body.recentActivities.some((a) => a.title === 'Synced Run' && a.isImported));
    assert.ok(summaryRes.body.recentActivities.some((a) => a.title === 'Legacy Walk' && !a.isImported));
  });

  it('enforces daily safe automatic XP ceiling across high-volume imported sessions', async () => {
    const { agent, user } = await seedUserWithGoogleHealth(store);
    const todayIso = new Date().toISOString().slice(0, 10);

    // Simulate 5 massive 300-minute runs in one day -> base XP would exceed MAX_DAILY_AUTO_XP (600)
    const heavyWorkouts = Array.from({ length: 5 }, (_, idx) => ({
      id: `heavy-${idx}`,
      interval: {
        startTime: `${todayIso}T0${idx}:00:00.000Z`,
        endTime: `${todayIso}T0${idx + 1}:00:00.000Z`,
      },
      exercise: {
        exerciseType: 'RUNNING',
        displayName: `Long Run ${idx}`,
        activeDurationSeconds: 18000,
        metrics: { distanceMeters: 20000 },
      },
    }));

    axios.get = async (url) => {
      if (url.includes('/dataTypes/exercise/dataPoints')) {
        return { data: { dataPoints: heavyWorkouts } };
      }
      return { data: { dataPoints: [] } };
    };

    const syncRes = await agent.post('/api/integrations/google_health/sync');
    assert.equal(syncRes.status, 200);
    const totalAutoXpAwarded = store.rewards.reduce((s, r) => s + r.xpAmount, 0);
    assert.ok(totalAutoXpAwarded <= MAX_DAILY_AUTO_XP);
    assert.equal(user.XP, 100 + totalAutoXpAwarded);
  });
});
