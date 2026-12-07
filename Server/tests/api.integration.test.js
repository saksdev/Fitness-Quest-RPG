process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-fitness-quest';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const axios = require('axios');
const bcrypt = require('bcrypt');

const app = require('../app');
const User = require('../models/User');
const { ActivityLog } = require('../models/ActivityLog');
const QuestProgress = require('../models/QuestProgress');
const BossProgress = require('../models/BossProgress');

function createInMemoryStore() {
  return {
    users: [],
    activities: [],
    quests: [],
    bosses: [],
  };
}

function matchesQuery(doc, query = {}) {
  for (const [key, val] of Object.entries(query)) {
    if (key === '$or') {
      if (!val.some((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    const docVal = doc[key];
    if (val && typeof val === 'object' && !(val instanceof Date) && !(val instanceof mongoose.Types.ObjectId)) {
      if (val.$gte !== undefined && !(new Date(docVal) >= new Date(val.$gte))) return false;
      if (val.$lte !== undefined && !(new Date(docVal) <= new Date(val.$lte))) return false;
      if (val.$gt !== undefined && !(new Date(docVal) > new Date(val.$gt))) return false;
      if (val.$regex !== undefined) {
        const re = val.$regex instanceof RegExp ? val.$regex : new RegExp(val.$regex);
        if (!re.test(String(docVal || ''))) return false;
      }
      continue;
    }
    if (String(docVal) !== String(val)) return false;
  }
  return true;
}

function makeQueryChain(itemsFn) {
  let sortObj = null;
  let skipNum = 0;
  let limitNum = null;
  const chain = {
    session() { return chain; },
    select() { return chain; },
    sort(obj) { sortObj = obj; return chain; },
    skip(n) { skipNum = n; return chain; },
    limit(n) { limitNum = n; return chain; },
    then(resolve, reject) {
      try {
        let res = [...itemsFn()];
        if (sortObj && sortObj.date) {
          res.sort((a, b) => sortObj.date * (new Date(a.date) - new Date(b.date)));
        }
        if (skipNum) res = res.slice(skipNum);
        if (limitNum !== null) res = res.slice(0, limitNum);
        resolve(res);
      } catch (err) {
        reject(err);
      }
    },
  };
  return chain;
}

function makeSingleQueryChain(itemFn) {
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

function installModelMocks(store) {
  function attachUserSave(doc) {
    doc.save = async function () {
      const idx = store.users.findIndex((u) => String(u._id) === String(doc._id));
      if (idx === -1) store.users.push(doc);
      else store.users[idx] = doc;
      return doc;
    };
    return doc;
  }

  function attachActivitySave(doc) {
    doc.save = async function () {
      if (!doc._id) doc._id = new mongoose.Types.ObjectId();
      if (!doc.createdAt) doc.createdAt = new Date();
      doc.updatedAt = new Date();
      const idx = store.activities.findIndex((a) => String(a._id) === String(doc._id));
      if (idx === -1) store.activities.push(doc);
      else store.activities[idx] = doc;
      return doc;
    };
    return doc;
  }

  function attachQuestSave(doc) {
    doc.save = async function () {
      if (!doc._id) doc._id = new mongoose.Types.ObjectId();
      const idx = store.quests.findIndex((q) => String(q._id) === String(doc._id));
      if (idx === -1) store.quests.push(doc);
      else store.quests[idx] = doc;
      return doc;
    };
    return doc;
  }

  function attachBossSave(doc) {
    doc.save = async function () {
      if (!doc._id) doc._id = new mongoose.Types.ObjectId();
      const idx = store.bosses.findIndex((b) => String(b._id) === String(doc._id));
      if (idx === -1) store.bosses.push(doc);
      else store.bosses[idx] = doc;
      return doc;
    };
    return doc;
  }

  // User
  User.findOne = (q) => makeSingleQueryChain(() => store.users.find((u) => matchesQuery(u, q)) || null);
  User.findById = (id) => makeSingleQueryChain(() => store.users.find((u) => String(u._id) === String(id)) || null);
  User.prototype.save = async function () {
    if (!this._id) this._id = new mongoose.Types.ObjectId();
    const obj = attachUserSave(this);
    const idx = store.users.findIndex((u) => String(u._id) === String(obj._id));
    if (idx === -1) store.users.push(obj);
    else store.users[idx] = obj;
    return obj;
  };

  // ActivityLog
  ActivityLog.find = (q) => makeQueryChain(() => store.activities.filter((a) => matchesQuery(a, q)));
  ActivityLog.findOne = (q) => makeSingleQueryChain(() => store.activities.find((a) => matchesQuery(a, q)) || null);
  ActivityLog.countDocuments = (q) =>
    makeSingleQueryChain(() => store.activities.filter((a) => matchesQuery(a, q)).length);
  ActivityLog.findOneAndDelete = (q) =>
    makeSingleQueryChain(() => {
      const idx = store.activities.findIndex((a) => matchesQuery(a, q));
      if (idx === -1) return null;
      const [removed] = store.activities.splice(idx, 1);
      return removed;
    });
  ActivityLog.aggregate = (pipeline) => {
    const match = pipeline.find((p) => p.$match)?.$match || {};
    const rows = store.activities.filter((a) => matchesQuery(a, match));
    const result = rows.length
      ? [{
          _id: null,
          totalActivities: rows.length,
          totalMinutes: rows.reduce((s, r) => s + (r.duration || 0), 0),
          totalDistance: rows.reduce((s, r) => s + (r.distance || 0), 0),
        }]
      : [];
    return makeSingleQueryChain(() => result);
  };
  ActivityLog.prototype.save = async function () {
    return attachActivitySave(this).save();
  };

  // QuestProgress
  QuestProgress.findOne = (q) => makeSingleQueryChain(() => store.quests.find((x) => matchesQuery(x, q)) || null);
  QuestProgress.findOneAndUpdate = (q, update) =>
    makeSingleQueryChain(() => {
      const doc = store.quests.find((x) => matchesQuery(x, q));
      if (!doc) return null;
      if (update.$set) Object.assign(doc, update.$set);
      return doc;
    });
  QuestProgress.prototype.save = async function () {
    return attachQuestSave(this).save();
  };

  // BossProgress
  BossProgress.findOne = (q) => makeSingleQueryChain(() => store.bosses.find((x) => matchesQuery(x, q)) || null);
  BossProgress.countDocuments = (q) =>
    makeSingleQueryChain(() => store.bosses.filter((x) => matchesQuery(x, q)).length);
  BossProgress.findOneAndUpdate = (q, update) =>
    makeSingleQueryChain(() => {
      const doc = store.bosses.find((x) => matchesQuery(x, q));
      if (!doc) return null;
      if (update.$set) Object.assign(doc, update.$set);
      return doc;
    });
  BossProgress.prototype.save = async function () {
    return attachBossSave(this).save();
  };
}

describe('Backend API Integration (Mocked Persistence Layer)', () => {
  let store;

  beforeEach(() => {
    store = createInMemoryStore();
    installModelMocks(store);
  });

  async function registerAndLogin(username = 'hero1', email = 'hero1@example.com') {
    const agent = request.agent(app);
    const signupRes = await agent.post('/signup').send({
      username,
      name: 'Hero One',
      email,
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    assert.equal(signupRes.status, 201);

    const loginRes = await agent.post('/login').send({
      email,
      password: 'Password123',
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.headers['set-cookie']);
    return agent;
  }

  it('registers, logs in, checks auth, updates settings, and logs out cleanly', async () => {
    const unauth = await request(app).get('/auth');
    assert.equal(unauth.status, 401);

    const agent = await registerAndLogin();
    const authRes = await agent.get('/auth');
    assert.equal(authRes.status, 200);

    const settingsRes = await agent.put('/api/settings').send({
      name: 'Sir Hero',
      bio: 'Lifting daily',
      dailyGoalMinutes: 45,
    });
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.body.user.name, 'Sir Hero');
    assert.equal(settingsRes.body.user.dailyGoalMinutes, 45);

    const logoutRes = await agent.post('/logout');
    assert.equal(logoutRes.status, 200);

    const afterLogout = await agent.get('/auth');
    assert.equal(afterLogout.status, 401);
  });

  it('blocks arbitrary XP manipulation endpoints', async () => {
    const agent = await registerAndLogin();
    const xpRes = await agent.put('/api/profile/xp').send({ xp: 99999 });
    assert.equal(xpRes.status, 404);
  });

  it('creates activity, updates XP/quests/boss, claims quest once, edits, and rolls back on delete', async () => {
    const agent = await registerAndLogin();
    const todayIso = new Date().toISOString();

    // Create 30-min walking activity (triggers daily_walk_20, daily_log_1, daily_goal_active)
    const createRes = await agent.post('/api/activities').send({
      type: 'walking',
      duration: 30,
      distance: 2.5,
      steps: 3500,
      date: todayIso,
      idempotencyKey: 'unique-walk-1',
    });
    assert.equal(createRes.status, 201);
    assert.ok(createRes.body.rewards.xpEarned > 0);
    assert.ok(createRes.body.rewards.coinsEarned > 0);
    const activityId = createRes.body.activity._id;
    const initialXp = createRes.body.progression.totalXP;

    // Duplicate idempotencyKey does NOT grant double XP
    const dupRes = await agent.post('/api/activities').send({
      type: 'walking',
      duration: 30,
      distance: 2.5,
      date: todayIso,
      idempotencyKey: 'unique-walk-1',
    });
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.duplicate, true);
    assert.equal(dupRes.body.progression.totalXP, initialXp);

    // Check quests & claim daily_walk_20 once
    const questsRes = await agent.get('/api/quests');
    assert.equal(questsRes.status, 200);
    const walkQuest = questsRes.body.daily.find((q) => q.questId === 'daily_walk_20');
    assert.equal(walkQuest.completed, true);
    assert.equal(walkQuest.claimed, false);

    const claimRes = await agent.post('/api/quests/daily_walk_20/claim').send({
      periodKey: walkQuest.periodKey,
    });
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.body.quest.claimed, true);

    // Second claim must fail with 409
    const doubleClaim = await agent.post('/api/quests/daily_walk_20/claim').send({
      periodKey: walkQuest.periodKey,
    });
    assert.equal(doubleClaim.status, 409);

    // Edit activity duration down to 10 mins -> quest reward should be revoked cleanly
    const editRes = await agent.put(`/api/activities/${activityId}`).send({
      duration: 10,
      distance: 1,
    });
    assert.equal(editRes.status, 200);

    const questsAfterEdit = await agent.get('/api/quests');
    const walkQuestAfterEdit = questsAfterEdit.body.daily.find(
      (q) => q.questId === 'daily_walk_20'
    );
    assert.equal(walkQuestAfterEdit.completed, false);
    assert.equal(walkQuestAfterEdit.claimed, false);

    // Delete activity -> XP, coins, boss damage, and quests roll back to zero
    const delRes = await agent.delete(`/api/activities/${activityId}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.progression.totalXP, 0);
    assert.equal(delRes.body.coins, 0);

    const summaryRes = await agent.get('/api/dashboard/summary');
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.body.hero.XP, 0);
    assert.equal(summaryRes.body.boss.damageDealt, 0);
  });

  it('enforces user ownership on activity read/edit/delete', async () => {
    const hero1 = await registerAndLogin('hero1', 'hero1@example.com');
    const created = await hero1.post('/api/activities').send({
      type: 'running',
      duration: 20,
      distance: 3,
    });
    const activityId = created.body.activity._id;

    const hero2 = await registerAndLogin('hero2', 'hero2@example.com');
    const getOther = await hero2.get(`/api/activities/${activityId}`);
    assert.equal(getOther.status, 404);

    const editOther = await hero2.put(`/api/activities/${activityId}`).send({ duration: 50 });
    assert.equal(editOther.status, 404);

    const delOther = await hero2.delete(`/api/activities/${activityId}`);
    assert.equal(delOther.status, 404);
  });

  it('defeats weekly boss, claims once, and revokes boss reward when activity is deleted', async () => {
    const agent = await registerAndLogin('bossSlayer', 'boss@example.com');
    const todayIso = new Date().toISOString();

    const act1 = await agent.post('/api/activities').send({ type: 'hiit', duration: 120, date: todayIso });
    const act2 = await agent.post('/api/activities').send({ type: 'hiit', duration: 120, date: todayIso });
    assert.equal(act1.status, 201);
    assert.equal(act2.status, 201);

    const bossRes = await agent.get('/api/boss');
    assert.equal(bossRes.status, 200);
    assert.equal(bossRes.body.boss.defeated, true);

    const claimRes = await agent.post('/api/boss/claim').send({ weekKey: bossRes.body.boss.weekKey });
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.body.boss.rewardClaimed, true);

    const doubleClaim = await agent.post('/api/boss/claim').send({ weekKey: bossRes.body.boss.weekKey });
    assert.equal(doubleClaim.status, 409);

    const delRes = await agent.delete(`/api/activities/${act2.body.activity._id}`);
    assert.equal(delRes.status, 200);

    const bossAfterDel = await agent.get('/api/boss');
    assert.equal(bossAfterDel.body.boss.defeated, false);
    assert.equal(bossAfterDel.body.boss.rewardClaimed, false);

    // Public profile safe lookup
    const pubRes = await request(app).get('/api/public-profile/bossSlayer');
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.data.username, 'bossSlayer');
  });

  it('configures trust proxy and cleans stale title/fields when changing activity type', async () => {
    assert.equal(app.get('trust proxy'), 1);

    const agent = await registerAndLogin('typeSwitcher', 'switch@example.com');
    const created = await agent.post('/api/activities').send({
      type: 'strength',
      duration: 30,
      exerciseName: 'Bench Press',
      sets: 4,
      reps: 10,
      weight: 60,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.activity.title, 'Bench Press');

    // Also test auto-default label switching: walking -> yoga
    const walk = await agent.post('/api/activities').send({
      type: 'walking',
      duration: 20,
      distance: 2,
      steps: 2500,
    });
    assert.equal(walk.status, 201);
    assert.equal(walk.body.activity.title, 'Walking');

    const switched = await agent
      .put(`/api/activities/${walk.body.activity._id}`)
      .send({ type: 'yoga' });
    assert.equal(switched.status, 200);
    assert.equal(switched.body.activity.type, 'yoga');
    assert.equal(switched.body.activity.title, 'Yoga');
    assert.equal(switched.body.activity.distance, 0);
    assert.equal(switched.body.activity.steps, 0);

    // Strength -> running clears sets/reps/weight/exerciseName
    const switchedStrength = await agent
      .put(`/api/activities/${created.body.activity._id}`)
      .send({ type: 'running', distance: 3 });
    assert.equal(switchedStrength.status, 200);
    assert.equal(switchedStrength.body.activity.sets, 0);
    assert.equal(switchedStrength.body.activity.reps, 0);
    assert.equal(switchedStrength.body.activity.weight, 0);
    assert.equal(switchedStrength.body.activity.exerciseName, '');

    // Custom title is preserved when changing activity type, and XP/coins/attributes/quests/boss stay consistent
    const customWalk = await agent.post('/api/activities').send({
      type: 'walking',
      title: 'Evening Park Stroll',
      duration: 25,
      distance: 2,
      date: new Date().toISOString(),
    });
    assert.equal(customWalk.status, 201);
    assert.equal(customWalk.body.activity.title, 'Evening Park Stroll');

    // Claim daily_walk_20 first, then switch this walk to running -> quest should revoke & boss/XP/attributes stay synced
    const questsBefore = await agent.get('/api/quests');
    const walkQuest = questsBefore.body.daily.find((q) => q.questId === 'daily_walk_20');
    assert.equal(walkQuest.completed, true);
    const claimWalk = await agent
      .post('/api/quests/daily_walk_20/claim')
      .send({ periodKey: walkQuest.periodKey });
    assert.equal(claimWalk.status, 200);

    const switchedCustom = await agent
      .put(`/api/activities/${customWalk.body.activity._id}`)
      .send({ type: 'running' });
    assert.equal(switchedCustom.status, 200);
    assert.equal(switchedCustom.body.activity.title, 'Evening Park Stroll');

    const questsAfter = await agent.get('/api/quests');
    const walkQuestAfter = questsAfter.body.daily.find((q) => q.questId === 'daily_walk_20');
    assert.equal(walkQuestAfter.progress, 0);
    assert.equal(walkQuestAfter.completed, false);
    assert.equal(walkQuestAfter.claimed, false);

    // Total XP & boss damage match remaining ActivityLogs + claimed rewards
    const user = store.users.find((u) => u.email === 'switch@example.com');
    const expectedActivityXp = store.activities.reduce((s, a) => s + a.xpEarned, 0);
    assert.equal(user.XP, expectedActivityXp);
    const bossAfter = await agent.get('/api/boss');
    assert.equal(bossAfter.body.boss.damageDealt, expectedActivityXp);
  });

  it('unlocks level_5_hero achievement immediately when quest claim levels hero to 5 without duplicates', async () => {
    const agent = await registerAndLogin('questLeveler', 'qlv5@example.com');
    const user = store.users.find((u) => u.email === 'qlv5@example.com');
    // Level 5 threshold = 50 * 4 * 5 = 1000 XP. Start near 985 XP so quest (+25 XP) crosses 1000.
    user.XP = 985;
    user.level = 4;

    const act = await agent.post('/api/activities').send({
      type: 'walking',
      duration: 20,
      date: new Date().toISOString(),
    });
    assert.equal(act.status, 201);
    // Reset user to 985 XP and pre-seed duplicate achievement to verify deduplication & quest-claim sync
    user.XP = 985;
    user.level = 4;
    user.achievements = ['first_step', 'first_step'];

    const quests = await agent.get('/api/quests');
    const walkQuest = quests.body.daily.find((q) => q.questId === 'daily_walk_20');
    const claimRes = await agent
      .post('/api/quests/daily_walk_20/claim')
      .send({ periodKey: walkQuest.periodKey });

    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.body.progression.level, 5);
    assert.ok(claimRes.body.newlyUnlockedAchievements.includes('level_5_hero'));
    assert.ok(user.achievements.includes('level_5_hero'));
    assert.equal(
      user.achievements.length,
      new Set(user.achievements).size,
      'Achievements must not contain duplicates'
    );
  });

  it('hashes password once, validates current password, and invalidates older sessions on change', async () => {
    const agent = await registerAndLogin('pwUser', 'pw@example.com');
    // Second independent session logged in before password change
    const olderSession = request.agent(app);
    const secondLogin = await olderSession.post('/login').send({
      email: 'pw@example.com',
      password: 'Password123',
    });
    assert.equal(secondLogin.status, 200);
    assert.equal((await olderSession.get('/auth')).status, 200);

    const wrongCur = await agent.put('/api/settings/password').send({
      currentPassword: 'WrongPassword',
      newPassword: 'NewPassword123',
    });
    assert.equal(wrongCur.status, 400);

    const shortPw = await agent.put('/api/settings/password').send({
      currentPassword: 'Password123',
      newPassword: 'short',
    });
    assert.equal(shortPw.status, 400);

    const samePw = await agent.put('/api/settings/password').send({
      currentPassword: 'Password123',
      newPassword: 'Password123',
    });
    assert.equal(samePw.status, 400);

    const okRes = await agent.put('/api/settings/password').send({
      currentPassword: 'Password123',
      newPassword: 'NewPassword456',
      confirmPassword: 'NewPassword456',
    });
    assert.equal(okRes.status, 200);

    // Password is hashed exactly once
    const user = store.users.find((u) => u.email === 'pw@example.com');
    assert.equal(await bcrypt.compare('NewPassword456', user.password), true);

    // Older session token is immediately invalidated (401), while current refreshed session stays valid (200)
    const olderAuth = await olderSession.get('/auth');
    assert.equal(olderAuth.status, 401);
    const currentAuth = await agent.get('/auth');
    assert.equal(currentAuth.status, 200);

    // Confirm login works with new password and fails with old password
    const oldLogin = await request(app).post('/login').send({
      email: 'pw@example.com',
      password: 'Password123',
    });
    assert.equal(oldLogin.status, 400);

    const newLogin = await request(app).post('/login').send({
      email: 'pw@example.com',
      password: 'NewPassword456',
    });
    assert.equal(newLogin.status, 200);
  });

  it('refreshes Fitbit token single-flight on concurrent 401s, retries once, and clears only matching stale token', async () => {
    const origGet = axios.get;
    const origPost = axios.post;
    process.env.FITBIT_CLIENT_ID = 'fitbit-id';
    process.env.FITBIT_CLIENT_SECRET = 'fitbit-secret';

    const origFindByIdAndUpdate = User.findByIdAndUpdate;
    try {
      const agent = await registerAndLogin('fitbitHero', 'fitbit@example.com');
      const user = store.users.find((u) => u.email === 'fitbit@example.com');
      user.fitbitAccessToken = 'expired-token';
      user.fitbitRefreshToken = 'valid-refresh';

      User.findByIdAndUpdate = async (id, update) => {
        const u = store.users.find((x) => String(x._id) === String(id));
        if (u && update) Object.assign(u, update);
        return u;
      };

      let postRefreshCalls = 0;
      axios.get = async (url, cfg) => {
        if (cfg.headers.Authorization === 'Bearer expired-token') {
          const err = new Error('Unauthorized');
          err.response = { status: 401 };
          throw err;
        }
        assert.equal(cfg.headers.Authorization, 'Bearer fresh-access-token');
        return { data: { 'activities-steps': [{ dateTime: '2026-12-06', value: '5000' }] } };
      };
      axios.post = async () => {
        postRefreshCalls += 1;
        await new Promise((r) => setTimeout(r, 25));
        return {
          data: { access_token: 'fresh-access-token', refresh_token: 'fresh-refresh-token' },
        };
      };

      // Two concurrent requests with expired token should share ONE refresh call and both succeed
      const [res1, res2] = await Promise.all([
        agent.get('/api/dashboard/fitbit-data'),
        agent.get('/api/dashboard/fitbit-data'),
      ]);
      assert.equal(res1.status, 200);
      assert.equal(res2.status, 200);
      assert.equal(postRefreshCalls, 1);
      assert.equal(user.fitbitAccessToken, 'fresh-access-token');
      assert.equal(user.fitbitRefreshToken, 'fresh-refresh-token');

      // Retries happen only once if Fitbit keeps returning 401 even after refresh
      let retryGetCalls = 0;
      let retryPostCalls = 0;
      axios.get = async () => {
        retryGetCalls += 1;
        const err = new Error('Still Unauthorized');
        err.response = { status: 401 };
        throw err;
      };
      axios.post = async () => {
        retryPostCalls += 1;
        return { data: { access_token: 'temp-token', refresh_token: 'temp-refresh' } };
      };

      const persistent401 = await agent.get('/api/dashboard/fitbit-data');
      assert.equal(persistent401.status, 401);
      assert.equal(retryGetCalls, 2); // 1 initial + 1 retry only
      assert.equal(retryPostCalls, 1);
      assert.equal(user.fitbitRefreshToken, 'temp-refresh');

      // When refresh fails with 401, clear tokens and return 401
      axios.post = async () => {
        const err = new Error('Invalid refresh token');
        err.response = { status: 401 };
        throw err;
      };

      const expiredRes = await agent.get('/api/dashboard/fitbit-data');
      assert.equal(expiredRes.status, 401);
      assert.equal(user.fitbitAccessToken, null);
      assert.equal(user.fitbitRefreshToken, null);
    } finally {
      axios.get = origGet;
      axios.post = origPost;
      User.findByIdAndUpdate = origFindByIdAndUpdate;
      delete process.env.FITBIT_CLIENT_ID;
      delete process.env.FITBIT_CLIENT_SECRET;
    }
  });

  it('preserves ISO date boundaries for local timezone filters in GET /api/activities', async () => {
    const agent = await registerAndLogin('tzHero', 'tz@example.com');
    await agent.post('/api/activities').send({
      type: 'walking',
      duration: 20,
      date: '2026-12-05T19:00:00.000Z',
    });
    await agent.post('/api/activities').send({
      type: 'running',
      duration: 25,
      date: '2026-12-06T19:00:00.000Z',
    });

    // Local UTC+05:30 Dec 6 spans 2026-12-05T18:30Z .. 2026-12-06T18:29:59.999Z
    const filtered = await agent.get('/api/activities').query({
      startDate: '2026-12-05T18:30:00.000Z',
      endDate: '2026-12-06T18:29:59.999Z',
    });
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.activities.length, 1);
    assert.equal(filtered.body.activities[0].type, 'walking');
  });
});
