const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  calculateLevelProgress,
  calculateActivityRewards,
  evaluateAchievements,
} = require('../services/progressionService');
const { validateActivityPayload } = require('../services/activityService');
const {
  getDayKey,
  getWeekKey,
  getWeekBounds,
  getPreviousWeekKey,
} = require('../utils/dateUtils');

describe('Progression Service', () => {
  it('computes level progression accurately across thresholds', () => {
    const lv1 = calculateLevelProgress(0);
    assert.equal(lv1.level, 1);
    assert.equal(lv1.xpIntoLevel, 0);
    assert.equal(lv1.xpRequiredForNext, 100);

    const lv2 = calculateLevelProgress(100);
    assert.equal(lv2.level, 2);
    assert.equal(lv2.xpIntoLevel, 0);
    assert.equal(lv2.xpRequiredForNext, 200);

    const lv3 = calculateLevelProgress(350);
    assert.equal(lv3.level, 3);
    assert.equal(lv3.xpIntoLevel, 50);
    assert.equal(lv3.xpRequiredForNext, 300);
  });

  it('calculates balanced rewards and attribute gains per activity type', () => {
    const walk = calculateActivityRewards({ type: 'walking', duration: 30, distance: 2 });
    assert.equal(walk.xpEarned, 40);
    assert.equal(walk.coinsEarned, 14);
    assert.equal(walk.attributeGains.endurance, 2);
    assert.equal(walk.attributeGains.vitality, 1);

    const strength = calculateActivityRewards({
      type: 'strength',
      duration: 45,
      sets: 4,
      reps: 10,
    });
    assert.ok(strength.xpEarned >= 68);
    assert.equal(strength.attributeGains.strength, 2);
    assert.equal(strength.attributeGains.vitality, 1);

    const shortSession = calculateActivityRewards({ type: 'yoga', duration: 3 });
    assert.equal(shortSession.xpEarned, 10);
    assert.equal(shortSession.attributeGains.vitality, 0);
  });

  it('validates activity payloads and rejects invalid types or durations', () => {
    assert.throws(
      () => validateActivityPayload({ type: 'swimming', duration: 30 }, false),
      /Activity type must be one of/
    );
    assert.throws(
      () => validateActivityPayload({ type: 'running', duration: 0 }, false),
      /Duration must be between 1 and 1440/
    );
    const clean = validateActivityPayload(
      { type: 'running', duration: 25, distance: 4.5, notes: '  Morning jog  ' },
      false
    );
    assert.equal(clean.type, 'running');
    assert.equal(clean.duration, 25);
    assert.equal(clean.distance, 4.5);
    assert.equal(clean.notes, 'Morning jog');
  });

  it('evaluates achievements deterministically', () => {
    const unlocked = evaluateAchievements({
      totalActivities: 5,
      totalMinutes: 160,
      totalDistance: 26,
      level: 5,
      bossesDefeated: 1,
    });
    assert.ok(unlocked.includes('first_step'));
    assert.ok(unlocked.includes('consistent_five'));
    assert.ok(unlocked.includes('endurance_150'));
    assert.ok(unlocked.includes('road_runner_25'));
    assert.ok(unlocked.includes('level_5_hero'));
    assert.ok(unlocked.includes('boss_slayer'));
  });
});

describe('Date Utilities', () => {
  it('computes consistent UTC dayKey, weekKey, and bounds', () => {
    const date = new Date('2026-12-06T12:00:00Z');
    assert.equal(getDayKey(date), '2026-12-06');
    const wk = getWeekKey(date);
    assert.match(wk, /^\d{4}-W\d{2}$/);
    const bounds = getWeekBounds(wk);
    assert.ok(bounds.start <= date && date <= bounds.end);
    const prev = getPreviousWeekKey(date);
    assert.notEqual(prev, wk);
  });
});
