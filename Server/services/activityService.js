const mongoose = require('mongoose');
const { ActivityLog, ACTIVITY_TYPES } = require('../models/ActivityLog');
const User = require('../models/User');
const {
  BASE_ATTRIBUTE,
  ACTIVITY_RULES,
  calculateActivityRewards,
  applyUserLevelAndDescription,
} = require('./progressionService');
const { syncUserAchievements } = require('./achievementService');
const { syncQuestsForDate } = require('./questService');
const { syncBossForDate } = require('./bossService');
const { getDayKey, getWeekKey } = require('../utils/dateUtils');
const { runWithOptionalTransaction } = require('../utils/dbTransaction');
const { leanIfSupported } = require('../utils/leanHelper');
const { ErrorHandler } = require('../utils/errorhandler');

function sanitizeNumber(value, min = 0, max = 100000, defaultVal = 0) {
  if (value === undefined || value === null || value === '') return defaultVal;
  const num = Number(value);
  if (!Number.isFinite(num)) return NaN;
  return num;
}

function validateActivityPayload(payload, isUpdate = false) {
  const errors = [];
  const type = payload.type;

  if (!isUpdate || type !== undefined) {
    if (!type || !ACTIVITY_TYPES.includes(type)) {
      errors.push(`Activity type must be one of: ${ACTIVITY_TYPES.join(', ')}`);
    }
  }

  if (!isUpdate || payload.duration !== undefined) {
    const duration = sanitizeNumber(payload.duration, 1, 1440, NaN);
    if (Number.isNaN(duration) || duration < 1 || duration > 1440) {
      errors.push('Duration must be between 1 and 1440 minutes');
    }
  }

  const numericChecks = [
    ['distance', 0, 1000],
    ['steps', 0, 500000],
    ['sets', 0, 200],
    ['reps', 0, 5000],
    ['weight', 0, 2000],
  ];

  for (const [field, min, max] of numericChecks) {
    if (payload[field] !== undefined && payload[field] !== null && payload[field] !== '') {
      const val = Number(payload[field]);
      if (!Number.isFinite(val) || val < min || val > max) {
        errors.push(`${field} must be a number between ${min} and ${max}`);
      }
    }
  }

  let parsedDate;
  if (payload.date !== undefined && payload.date !== null && payload.date !== '') {
    parsedDate = new Date(payload.date);
    if (Number.isNaN(parsedDate.getTime())) {
      errors.push('Invalid activity date');
    }
  } else if (!isUpdate) {
    parsedDate = new Date();
  }

  if (errors.length > 0) {
    throw new ErrorHandler(errors.join('. '), 400);
  }

  const clean = {};
  if (type !== undefined) clean.type = type;
  if (payload.title !== undefined) clean.title = String(payload.title).trim().slice(0, 100);
  if (payload.duration !== undefined) clean.duration = Math.round(Number(payload.duration));
  if (payload.distance !== undefined) clean.distance = payload.distance === '' ? 0 : Number(payload.distance);
  if (payload.steps !== undefined) clean.steps = payload.steps === '' ? 0 : Math.round(Number(payload.steps));
  if (payload.exerciseName !== undefined) clean.exerciseName = String(payload.exerciseName).trim().slice(0, 100);
  if (payload.sets !== undefined) clean.sets = payload.sets === '' ? 0 : Math.round(Number(payload.sets));
  if (payload.reps !== undefined) clean.reps = payload.reps === '' ? 0 : Math.round(Number(payload.reps));
  if (payload.weight !== undefined) clean.weight = payload.weight === '' ? 0 : Number(payload.weight);
  if (payload.notes !== undefined) clean.notes = String(payload.notes).trim().slice(0, 500);
  if (parsedDate) clean.date = parsedDate;
  if (payload.idempotencyKey) clean.idempotencyKey = String(payload.idempotencyKey).trim().slice(0, 100);

  return clean;
}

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

function applyAttributeDelta(user, addGains = {}, subtractGains = {}) {
  ensureUserAttributes(user);
  for (const key of ['strength', 'agility', 'endurance', 'vitality']) {
    const current = Number(user.attributes[key]) || BASE_ATTRIBUTE;
    const nextVal = current + (Number(addGains[key]) || 0) - (Number(subtractGains[key]) || 0);
    user.attributes[key] = Math.max(BASE_ATTRIBUTE, nextVal);
  }
}

function invalidateAiCache(user) {
  user.aiInsightsCache = {
    weekKey: null,
    dataHash: null,
    generatedAt: null,
    summary: '',
    insights: [],
    suggestions: [],
    source: 'fallback',
  };
}

async function createActivity(userId, rawPayload) {
  const clean = validateActivityPayload(rawPayload, false);

  return runWithOptionalTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) throw new ErrorHandler('User not found', 404);

    if (clean.idempotencyKey) {
      const existing = await ActivityLog.findOne({
        user: userId,
        idempotencyKey: clean.idempotencyKey,
      }).session(session);
      if (existing) {
        const progression = applyUserLevelAndDescription(user);
        return {
          activity: existing,
          rewards: {
            xpEarned: existing.xpEarned,
            coinsEarned: existing.coinsEarned,
            attributeGains: existing.attributeGains,
            leveledUp: false,
            newLevel: progression.level,
          },
          progression,
          coins: user.Points,
          duplicate: true,
        };
      }
    }

    const title =
      clean.title ||
      (clean.type === 'strength' && clean.exerciseName
        ? clean.exerciseName
        : ACTIVITY_RULES[clean.type].label);

    const rewards = calculateActivityRewards(clean);

    const activity = new ActivityLog({
      user: userId,
      type: clean.type,
      title,
      duration: clean.duration,
      distance: clean.distance || 0,
      steps: clean.steps || 0,
      exerciseName: clean.exerciseName || '',
      sets: clean.sets || 0,
      reps: clean.reps || 0,
      weight: clean.weight || 0,
      notes: clean.notes || '',
      date: clean.date,
      xpEarned: rewards.xpEarned,
      coinsEarned: rewards.coinsEarned,
      attributeGains: rewards.attributeGains,
      idempotencyKey: clean.idempotencyKey,
    });

    await activity.save({ session });

    const previousLevel = user.level || 1;
    user.XP = (user.XP || 0) + rewards.xpEarned;
    user.Points = (user.Points || 0) + rewards.coinsEarned;
    applyAttributeDelta(user, rewards.attributeGains, {});
    const progression = applyUserLevelAndDescription(user);

    const quests = await syncQuestsForDate(user, activity.date, session);
    const { boss } = await syncBossForDate(user, activity.date, session);
    const newlyUnlockedAchievements = await syncUserAchievements(user, session);

    invalidateAiCache(user);
    user.updatedAt = new Date();
    await user.save({ session });

    return {
      activity,
      rewards: {
        ...rewards,
        leveledUp: progression.level > previousLevel,
        previousLevel,
        newLevel: progression.level,
      },
      progression,
      coins: user.Points,
      attributes: user.attributes,
      quests,
      boss,
      newlyUnlockedAchievements,
      duplicate: false,
    };
  });
}

async function listActivities(userId, query = {}) {
  const filter = { user: userId };

  if (query.type && ACTIVITY_TYPES.includes(query.type)) {
    filter.type = query.type;
  }

  if (query.startDate || query.endDate) {
    filter.date = {};
    if (query.startDate) {
      const rawStart = String(query.startDate);
      const start = new Date(rawStart);
      if (!Number.isNaN(start.getTime())) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawStart)) {
          start.setUTCHours(0, 0, 0, 0);
        }
        filter.date.$gte = start;
      }
    }
    if (query.endDate) {
      const rawEnd = String(query.endDate);
      const end = new Date(rawEnd);
      if (!Number.isNaN(end.getTime())) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawEnd)) {
          end.setUTCHours(23, 59, 59, 999);
        }
        filter.date.$lte = end;
      }
    }
    if (Object.keys(filter.date).length === 0) delete filter.date;
  }

  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
  const page = Math.max(1, Number(query.page) || 1);
  const skip = (page - 1) * limit;

  const [activities, total] = await Promise.all([
    leanIfSupported(ActivityLog.find(filter).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit)),
    ActivityLog.countDocuments(filter),
  ]);

  return {
    activities,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1,
    },
  };
}

async function getActivityById(userId, activityId) {
  if (!mongoose.Types.ObjectId.isValid(activityId)) {
    throw new ErrorHandler('Invalid activity ID', 400);
  }
  const activity = await leanIfSupported(ActivityLog.findOne({ _id: activityId, user: userId }));
  if (!activity) {
    throw new ErrorHandler('Activity not found', 404);
  }
  return activity;
}

async function updateActivity(userId, activityId, rawPayload) {
  if (!mongoose.Types.ObjectId.isValid(activityId)) {
    throw new ErrorHandler('Invalid activity ID', 400);
  }
  const clean = validateActivityPayload(rawPayload, true);

  return runWithOptionalTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) throw new ErrorHandler('User not found', 404);

    const activity = await ActivityLog.findOne({ _id: activityId, user: userId }).session(session);
    if (!activity) throw new ErrorHandler('Activity not found', 404);

    const oldDate = new Date(activity.date);
    const oldType = activity.type;
    const oldXp = activity.xpEarned || 0;
    const oldCoins = activity.coinsEarned || 0;
    const oldAttrGains = { ...(activity.attributeGains || {}) };

    const mergedType = clean.type || oldType;
    const typeChanged = clean.type !== undefined && clean.type !== oldType;

    // Clear fields incompatible with the new activity type unless explicitly provided in this update
    const supportsDistance = ['walking', 'running', 'cycling', 'other'].includes(mergedType);
    const supportsSteps = mergedType === 'walking';
    const supportsStrength = mergedType === 'strength';

    if (typeChanged) {
      if (!supportsDistance && clean.distance === undefined) activity.distance = 0;
      if (!supportsSteps && clean.steps === undefined) activity.steps = 0;
      if (!supportsStrength) {
        if (clean.exerciseName === undefined) activity.exerciseName = '';
        if (clean.sets === undefined) activity.sets = 0;
        if (clean.reps === undefined) activity.reps = 0;
        if (clean.weight === undefined) activity.weight = 0;
      }
    }

    const mergedDuration = clean.duration !== undefined ? clean.duration : activity.duration;
    const mergedDistance = clean.distance !== undefined ? clean.distance : (supportsDistance ? activity.distance : 0);
    const mergedSets = clean.sets !== undefined ? clean.sets : (supportsStrength ? activity.sets : 0);
    const mergedReps = clean.reps !== undefined ? clean.reps : (supportsStrength ? activity.reps : 0);

    const newRewards = calculateActivityRewards({
      type: mergedType,
      duration: mergedDuration,
      distance: mergedDistance,
      sets: mergedSets,
      reps: mergedReps,
    });

    if (clean.type !== undefined) activity.type = clean.type;
    if (clean.title !== undefined) {
      activity.title = clean.title || ACTIVITY_RULES[mergedType].label;
    } else if (typeChanged) {
      const oldDefaultLabel = ACTIVITY_RULES[oldType]?.label;
      if (!activity.title || activity.title === oldDefaultLabel) {
        activity.title =
          mergedType === 'strength' && (clean.exerciseName || activity.exerciseName)
            ? clean.exerciseName || activity.exerciseName
            : ACTIVITY_RULES[mergedType].label;
      }
    }
    if (clean.duration !== undefined) activity.duration = clean.duration;
    if (clean.distance !== undefined) activity.distance = supportsDistance ? clean.distance : 0;
    if (clean.steps !== undefined) activity.steps = supportsSteps ? clean.steps : 0;
    if (clean.exerciseName !== undefined) activity.exerciseName = supportsStrength ? clean.exerciseName : '';
    if (clean.sets !== undefined) activity.sets = supportsStrength ? clean.sets : 0;
    if (clean.reps !== undefined) activity.reps = supportsStrength ? clean.reps : 0;
    if (clean.weight !== undefined) activity.weight = supportsStrength ? clean.weight : 0;
    if (clean.notes !== undefined) activity.notes = clean.notes;
    if (clean.date !== undefined) activity.date = clean.date;

    activity.xpEarned = newRewards.xpEarned;
    activity.coinsEarned = newRewards.coinsEarned;
    activity.attributeGains = newRewards.attributeGains;

    await activity.save({ session });

    const previousLevel = user.level || 1;
    user.XP = Math.max(0, (user.XP || 0) - oldXp + newRewards.xpEarned);
    user.Points = Math.max(0, (user.Points || 0) - oldCoins + newRewards.coinsEarned);
    applyAttributeDelta(user, newRewards.attributeGains, oldAttrGains);
    let progression = applyUserLevelAndDescription(user);

    await syncQuestsForDate(user, activity.date, session);
    await syncBossForDate(user, activity.date, session);

    if (getDayKey(oldDate) !== getDayKey(activity.date)) {
      await syncQuestsForDate(user, oldDate, session);
    }
    if (getWeekKey(oldDate) !== getWeekKey(activity.date)) {
      await syncBossForDate(user, oldDate, session);
    }

    progression = applyUserLevelAndDescription(user);
    await syncUserAchievements(user, session);

    invalidateAiCache(user);
    user.updatedAt = new Date();
    await user.save({ session });

    return {
      activity,
      rewards: {
        ...newRewards,
        xpDelta: newRewards.xpEarned - oldXp,
        coinsDelta: newRewards.coinsEarned - oldCoins,
        leveledUp: progression.level > previousLevel,
        newLevel: progression.level,
      },
      progression,
      coins: user.Points,
      attributes: user.attributes,
    };
  });
}

async function deleteActivity(userId, activityId) {
  if (!mongoose.Types.ObjectId.isValid(activityId)) {
    throw new ErrorHandler('Invalid activity ID', 400);
  }

  return runWithOptionalTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) throw new ErrorHandler('User not found', 404);

    const activity = await ActivityLog.findOneAndDelete({
      _id: activityId,
      user: userId,
    }).session(session);

    if (!activity) {
      throw new ErrorHandler('Activity not found', 404);
    }

    user.XP = Math.max(0, (user.XP || 0) - (activity.xpEarned || 0));
    user.Points = Math.max(0, (user.Points || 0) - (activity.coinsEarned || 0));
    applyAttributeDelta(user, {}, activity.attributeGains || {});
    let progression = applyUserLevelAndDescription(user);

    await syncQuestsForDate(user, activity.date, session);
    await syncBossForDate(user, activity.date, session);
    progression = applyUserLevelAndDescription(user);
    await syncUserAchievements(user, session);

    invalidateAiCache(user);
    user.updatedAt = new Date();
    await user.save({ session });

    return {
      deletedId: activity._id,
      reversedRewards: {
        xp: activity.xpEarned,
        coins: activity.coinsEarned,
      },
      progression,
      coins: user.Points,
      attributes: user.attributes,
    };
  });
}

module.exports = {
  validateActivityPayload,
  createActivity,
  listActivities,
  getActivityById,
  updateActivity,
  deleteActivity,
  syncUserAchievements,
};
