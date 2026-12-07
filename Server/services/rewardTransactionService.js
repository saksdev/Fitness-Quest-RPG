const { RewardTransaction } = require('../models/RewardTransaction');
const User = require('../models/User');
const {
  BASE_ATTRIBUTE,
  calculateActivityRewards,
  applyUserLevelAndDescription,
} = require('./progressionService');

const MAX_DAILY_AUTO_XP = 600;

const DAILY_STEP_MILESTONES = [
  { steps: 5000, xp: 20, coins: 8, attr: 'endurance', attrVal: 1 },
  { steps: 10000, xp: 30, coins: 12, attr: 'endurance', attrVal: 1 },
];

function ensureUserAttributes(user) {
  if (!user.attributes) {
    user.attributes = {
      strength: BASE_ATTRIBUTE,
      agility: BASE_ATTRIBUTE,
      endurance: BASE_ATTRIBUTE,
      vitality: BASE_ATTRIBUTE,
    };
  }
}

async function getRemainingDailyAutoXp(userId, dateKey, session = null) {
  const txs = await RewardTransaction.find({
    user: userId,
    dateKey,
    sourceType: { $in: ['imported_activity', 'daily_movement_milestone'] },
    reversedAt: null,
  }).session(session);

  const used = txs.reduce((sum, tx) => sum + (tx.xpAmount || 0), 0);
  return Math.max(0, MAX_DAILY_AUTO_XP - used);
}

async function applyTransaction({
  user,
  sourceType,
  sourceId,
  xpAmount,
  coinAmount,
  attributeGains = {},
  dateKey,
  idempotencyKey,
  session = null,
}) {
  const existing = await RewardTransaction.findOne({
    user: user._id,
    idempotencyKey,
  }).session(session);

  if (existing) {
    return { awarded: false, duplicate: true, transaction: existing };
  }

  const tx = new RewardTransaction({
    user: user._id,
    sourceType,
    sourceId: String(sourceId),
    rewardType: 'xp_and_coins',
    xpAmount,
    coinAmount,
    attributeGains: {
      strength: attributeGains.strength || 0,
      agility: attributeGains.agility || 0,
      endurance: attributeGains.endurance || 0,
      vitality: attributeGains.vitality || 0,
    },
    dateKey,
    idempotencyKey,
  });

  try {
    await tx.save({ session });
  } catch (err) {
    if (err?.code === 11000) {
      return { awarded: false, duplicate: true, transaction: null };
    }
    throw err;
  }

  ensureUserAttributes(user);
  user.XP = (user.XP || 0) + xpAmount;
  user.Points = (user.Points || 0) + coinAmount;
  for (const attr of ['strength', 'agility', 'endurance', 'vitality']) {
    const gain = Number(attributeGains[attr]) || 0;
    if (gain > 0) {
      user.attributes[attr] = (Number(user.attributes[attr]) || BASE_ATTRIBUTE) + gain;
    }
  }
  applyUserLevelAndDescription(user);

  return { awarded: true, duplicate: false, transaction: tx };
}

async function awardForImportedActivity(user, importedActivity, session = null) {
  const idempotencyKey = `imported_activity:${importedActivity.provider}:${importedActivity.providerRecordId}`;

  const durationMinutes = importedActivity.durationSeconds
    ? Math.max(1, Math.round(importedActivity.durationSeconds / 60))
    : 0;
  if (durationMinutes < 1) {
    return { awarded: false, duplicate: false, reason: 'no_duration' };
  }

  const distanceKm = importedActivity.distanceMeters
    ? importedActivity.distanceMeters / 1000
    : 0;

  const baseReward = calculateActivityRewards({
    type: importedActivity.activityType,
    duration: durationMinutes,
    distance: distanceKm,
  });

  const remaining = await getRemainingDailyAutoXp(user._id, importedActivity.dateKey, session);
  const cappedXp = Math.min(baseReward.xpEarned, remaining);
  const ratio = baseReward.xpEarned > 0 ? cappedXp / baseReward.xpEarned : 0;
  const cappedCoins = cappedXp > 0 ? Math.max(1, Math.round(baseReward.coinsEarned * ratio)) : 0;
  const attributeGains = cappedXp > 0 ? baseReward.attributeGains : {};

  if (cappedXp <= 0) {
    return { awarded: false, duplicate: false, reason: 'daily_auto_xp_cap_reached' };
  }

  return applyTransaction({
    user,
    sourceType: 'imported_activity',
    sourceId: importedActivity._id || importedActivity.providerRecordId,
    xpAmount: cappedXp,
    coinAmount: cappedCoins,
    attributeGains,
    dateKey: importedActivity.dateKey,
    idempotencyKey,
    session,
  });
}

async function awardDailyStepMilestones(user, dailyMetric, session = null) {
  if (dailyMetric.steps === null || dailyMetric.steps === undefined) {
    return [];
  }

  const awarded = [];
  for (const milestone of DAILY_STEP_MILESTONES) {
    if (dailyMetric.steps < milestone.steps) continue;

    const remaining = await getRemainingDailyAutoXp(user._id, dailyMetric.dateKey, session);
    if (remaining <= 0) break;

    const xpAmount = Math.min(milestone.xp, remaining);
    const idempotencyKey = `daily_steps:${dailyMetric.source}:${dailyMetric.dateKey}:${milestone.steps}`;
    const res = await applyTransaction({
      user,
      sourceType: 'daily_movement_milestone',
      sourceId: `${dailyMetric.dateKey}:${milestone.steps}`,
      xpAmount,
      coinAmount: xpAmount === milestone.xp ? milestone.coins : Math.max(1, Math.round(milestone.coins * (xpAmount / milestone.xp))),
      attributeGains: { [milestone.attr]: milestone.attrVal },
      dateKey: dailyMetric.dateKey,
      idempotencyKey,
      session,
    });
    if (res.awarded) awarded.push(res.transaction);
  }
  return awarded;
}

module.exports = {
  MAX_DAILY_AUTO_XP,
  DAILY_STEP_MILESTONES,
  getRemainingDailyAutoXp,
  awardForImportedActivity,
  awardDailyStepMilestones,
};
