process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-fitness-quest';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const mongoose = require('mongoose');

const User = require('../models/User');
const { ActivityLog } = require('../models/ActivityLog');
const {
  buildDeterministicFallback,
  validateAiPayload,
  getAiInsights,
} = require('../services/aiCompanionService');

describe('AI Companion Service', () => {
  const originalAxiosPost = axios.post;

  afterEach(() => {
    axios.post = originalAxiosPost;
    delete process.env.GEMINI_API_KEY;
  });

  it('handles empty activity history without inventing workouts', () => {
    const fallback = buildDeterministicFallback({
      user: { name: 'Alex', level: 1, dailyGoalMinutes: 30 },
      currentWeekKey: '2026-W49',
      previousWeekKey: '2026-W48',
      totalAllTimeActivities: 0,
      currentWeek: { activitiesCount: 0, totalMinutes: 0, totalDistance: 0, activeDaysCount: 0, byType: {} },
      previousWeek: { activitiesCount: 0, totalMinutes: 0, totalDistance: 0, activeDaysCount: 0, byType: {} },
    });

    assert.match(fallback.summary, /not recorded any fitness activities yet/i);
    assert.ok(fallback.insights.length >= 1);
    assert.ok(fallback.suggestions.length >= 1);
  });

  it('handles missing previous-week data cleanly', () => {
    const fallback = buildDeterministicFallback({
      user: { name: 'Alex', level: 2, dailyGoalMinutes: 30 },
      currentWeekKey: '2026-W49',
      previousWeekKey: '2026-W48',
      totalAllTimeActivities: 3,
      currentWeek: {
        activitiesCount: 3,
        totalMinutes: 90,
        totalDistance: 5,
        activeDaysCount: 3,
        byType: { walking: { count: 3, minutes: 90, distance: 5 } },
      },
      previousWeek: { activitiesCount: 0, totalMinutes: 0, totalDistance: 0, activeDaysCount: 0, byType: {} },
    });

    assert.match(fallback.summary, /3 activities/i);
    assert.match(fallback.summary, /90 minutes/i);
    assert.ok(fallback.insights.some((i) => /Previous-week activity data is not available/i.test(i)));
  });

  it('rejects invalid AI payloads', () => {
    assert.equal(validateAiPayload(null), null);
    assert.equal(validateAiPayload({ summary: '', insights: [], suggestions: [] }), null);
    assert.equal(validateAiPayload({ summary: 'Ok', insights: ['a'], suggestions: [] }), null);

    const valid = validateAiPayload({
      summary: 'You ran 30 minutes.',
      insights: ['Consistent pace'],
      suggestions: ['Rest tomorrow'],
    });
    assert.equal(valid.summary, 'You ran 30 minutes.');

    // Sanity guard rejects fabricated current-week workout count when currentWeek has 0 activities
    const hallucinated = validateAiPayload(
      {
        summary: 'You completed 4 activities this week!',
        insights: ['Great streak'],
        suggestions: ['Keep going'],
      },
      { currentWeek: { activitiesCount: 0 } }
    );
    assert.equal(hallucinated, null);
  });

  it('falls back gracefully on AI API rate limit/failure and caches result', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-for-test';
    axios.post = async () => {
      const err = new Error('Rate limited');
      err.response = { status: 429 };
      throw err;
    };

    const userId = new mongoose.Types.ObjectId();
    const fakeUser = {
      _id: userId,
      name: 'Taylor',
      level: 2,
      dailyGoalMinutes: 30,
      aiInsightsCache: null,
      async save() {
        return this;
      },
    };

    User.findById = () => fakeUser;
    ActivityLog.find = () => [
      { type: 'walking', duration: 35, distance: 3, xpEarned: 50, date: new Date() },
    ];
    ActivityLog.countDocuments = async () => 1;

    const first = await getAiInsights(userId);
    assert.equal(first.source, 'fallback');
    assert.equal(first.cached, false);
    assert.match(first.summary, /1 activity/i);
    assert.match(first.summary, /35 minutes/i);

    // Second call with unchanged stats returns cached response
    const second = await getAiInsights(userId);
    assert.equal(second.cached, true);
    assert.equal(second.summary, first.summary);
  });

  it('enforces refresh cooldown when AI cache is recent and stats are unchanged', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-for-test';
    let providerCalls = 0;
    axios.post = async () => {
      providerCalls += 1;
      return {
        data: {
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary: 'You completed 1 activity for 30 minutes.',
                      insights: ['Steady start this week.'],
                      suggestions: ['Take a light walk tomorrow.'],
                    }),
                  },
                ],
              },
            },
          ],
        },
      };
    };

    const userId = new mongoose.Types.ObjectId();
    const fakeUser = {
      _id: userId,
      name: 'Jordan',
      level: 1,
      dailyGoalMinutes: 30,
      aiInsightsCache: null,
      async save() {
        return this;
      },
    };

    User.findById = () => fakeUser;
    ActivityLog.find = () => [
      { type: 'walking', duration: 30, distance: 2, xpEarned: 40, date: new Date() },
    ];
    ActivityLog.countDocuments = async () => 1;

    const first = await getAiInsights(userId, { refresh: true });
    assert.equal(first.source, 'ai');
    assert.equal(providerCalls, 1);

    // Immediate second refresh with unchanged stats respects 60s cooldown
    const second = await getAiInsights(userId, { refresh: true });
    assert.equal(second.cached, true);
    assert.equal(second.cooldownActive, true);
    assert.equal(providerCalls, 1);
  });
});
