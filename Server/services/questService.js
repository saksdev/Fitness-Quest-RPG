const QuestProgress = require('../models/QuestProgress');
const User = require('../models/User');
const {
  getDayKey,
  getDayBounds,
  getWeekKey,
  getWeekBounds,
} = require('../utils/dateUtils');
const { getUnifiedWorkoutsForRange } = require('./unifiedActivityReader');
const { applyUserLevelAndDescription } = require('./progressionService');
const { syncUserAchievements } = require('./achievementService');
const { runWithOptionalTransaction } = require('../utils/dbTransaction');
const { ErrorHandler } = require('../utils/errorhandler');

function getQuestCatalog(user) {
  const dailyGoal = Math.max(5, Number(user?.dailyGoalMinutes) || 30);
  return [
    {
      questId: 'daily_walk_20',
      category: 'daily',
      title: 'Brisk Wanderer',
      description: 'Walk for at least 20 minutes today.',
      target: 20,
      unit: 'min',
      xpReward: 25,
      coinReward: 10,
      computeProgress: (dailyLogs) =>
        dailyLogs
          .filter((l) => l.type === 'walking')
          .reduce((sum, l) => sum + (l.duration || 0), 0),
    },
    {
      questId: 'daily_log_1',
      category: 'daily',
      title: 'Daily Adventurer',
      description: 'Record at least 1 fitness activity today.',
      target: 1,
      unit: 'activity',
      xpReward: 20,
      coinReward: 8,
      computeProgress: (dailyLogs) => dailyLogs.length,
    },
    {
      questId: 'daily_goal_active',
      category: 'daily',
      title: 'Daily Goal Crusher',
      description: `Reach ${dailyGoal} active minutes today.`,
      target: dailyGoal,
      unit: 'min',
      xpReward: 35,
      coinReward: 15,
      computeProgress: (dailyLogs) =>
        dailyLogs.reduce((sum, l) => sum + (l.duration || 0), 0),
    },
    {
      questId: 'weekly_4_activities',
      category: 'weekly',
      title: 'Consistent Hero',
      description: 'Complete 4 fitness activities this week.',
      target: 4,
      unit: 'activities',
      xpReward: 80,
      coinReward: 35,
      computeProgress: (weeklyLogs) => weeklyLogs.length,
    },
    {
      questId: 'weekly_10km',
      category: 'weekly',
      title: 'Trail Blazer',
      description: 'Walk or run a total distance of 10 km this week.',
      target: 10,
      unit: 'km',
      xpReward: 100,
      coinReward: 40,
      computeProgress: (weeklyLogs) =>
        Number(
          weeklyLogs
            .filter((l) => l.type === 'walking' || l.type === 'running')
            .reduce((sum, l) => sum + (l.distance || 0), 0)
            .toFixed(2)
        ),
    },
    {
      questId: 'weekly_2_strength',
      category: 'weekly',
      title: 'Iron Forged',
      description: 'Complete 2 strength training sessions this week.',
      target: 2,
      unit: 'sessions',
      xpReward: 75,
      coinReward: 30,
      computeProgress: (weeklyLogs) =>
        weeklyLogs.filter((l) => l.type === 'strength').length,
    },
  ];
}

async function syncQuestsForDate(user, referenceDate = new Date(), session = null) {
  const dayKey = getDayKey(referenceDate);
  const weekKey = getWeekKey(referenceDate);
  const dayBounds = getDayBounds(dayKey);
  const weekBounds = getWeekBounds(weekKey);

  const [dailyLogs, weeklyLogs] = await Promise.all([
    getUnifiedWorkoutsForRange(user._id, dayBounds.start, dayBounds.end, session),
    getUnifiedWorkoutsForRange(user._id, weekBounds.start, weekBounds.end, session),
  ]);

  const catalog = getQuestCatalog(user);
  const updatedQuests = [];
  let rewardsRevoked = false;

  for (const def of catalog) {
    const periodKey = def.category === 'daily' ? dayKey : weekKey;
    const logs = def.category === 'daily' ? dailyLogs : weeklyLogs;
    const rawProgress = def.computeProgress(logs);
    const progress = Math.min(rawProgress, def.target);
    const completed = rawProgress >= def.target;

    let doc = await QuestProgress.findOne({
      user: user._id,
      questId: def.questId,
      periodKey,
    }).session(session);

    if (!doc) {
      doc = new QuestProgress({
        user: user._id,
        questId: def.questId,
        periodKey,
        category: def.category,
        title: def.title,
        description: def.description,
        progress,
        target: def.target,
        unit: def.unit,
        xpReward: def.xpReward,
        coinReward: def.coinReward,
        completed,
        claimed: false,
      });
    } else {
      doc.title = def.title;
      doc.description = def.description;
      doc.target = def.target;
      doc.unit = def.unit;
      doc.xpReward = def.xpReward;
      doc.coinReward = def.coinReward;
      doc.progress = progress;
      doc.completed = completed;

      if (doc.claimed && !completed) {
        user.XP = Math.max(0, (user.XP || 0) - doc.xpReward);
        user.Points = Math.max(0, (user.Points || 0) - doc.coinReward);
        doc.claimed = false;
        doc.claimedAt = null;
        rewardsRevoked = true;
      }
    }

    try {
      await doc.save({ session });
    } catch (err) {
      if (err && err.code === 11000 && !session) {
        const existing = await QuestProgress.findOne({
          user: user._id,
          questId: def.questId,
          periodKey,
        });
        if (!existing) throw err;
        existing.title = def.title;
        existing.description = def.description;
        existing.target = def.target;
        existing.unit = def.unit;
        existing.xpReward = def.xpReward;
        existing.coinReward = def.coinReward;
        existing.progress = progress;
        existing.completed = completed;
        await existing.save();
        doc = existing;
      } else {
        throw err;
      }
    }
    updatedQuests.push(doc);
  }

  if (rewardsRevoked) {
    applyUserLevelAndDescription(user);
  }

  return {
    dayKey,
    weekKey,
    daily: updatedQuests.filter((q) => q.category === 'daily'),
    weekly: updatedQuests.filter((q) => q.category === 'weekly'),
    rewardsRevoked,
  };
}

async function getUserQuests(userId, referenceDate = new Date()) {
  const user = await User.findById(userId);
  if (!user) throw new ErrorHandler('User not found', 404);
  const synced = await syncQuestsForDate(user, referenceDate, null);
  if (synced.rewardsRevoked) {
    await user.save();
  }
  return synced;
}

async function claimQuestReward(userId, questId, periodKeyInput) {
  return runWithOptionalTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) throw new ErrorHandler('User not found', 404);

    // Ensure quests for today/current week are up to date before claiming
    const refDate = new Date();
    await syncQuestsForDate(user, refDate, session);
    const fallbackPeriod = questId.startsWith('weekly_')
      ? getWeekKey(refDate)
      : getDayKey(refDate);
    const periodKey = periodKeyInput || fallbackPeriod;

    const quest = await QuestProgress.findOne({
      user: userId,
      questId,
      periodKey,
    }).session(session);

    if (!quest) {
      throw new ErrorHandler('Quest not found for this period', 404);
    }
    if (!quest.completed) {
      throw new ErrorHandler('Quest requirements are not completed yet', 400);
    }
    if (quest.claimed) {
      throw new ErrorHandler('Quest reward already claimed', 409);
    }

    const claimedDoc = await QuestProgress.findOneAndUpdate(
      { _id: quest._id, completed: true, claimed: false },
      { $set: { claimed: true, claimedAt: new Date() } },
      { new: true, session }
    );

    if (!claimedDoc) {
      throw new ErrorHandler('Quest reward already claimed', 409);
    }

    const previousLevel = user.level || 1;
    user.XP = (user.XP || 0) + claimedDoc.xpReward;
    user.Points = (user.Points || 0) + claimedDoc.coinReward;
    user.updatedAt = new Date();
    const progression = applyUserLevelAndDescription(user);
    const newlyUnlockedAchievements = await syncUserAchievements(user, session);
    await user.save({ session });

    return {
      quest: claimedDoc,
      rewards: {
        xpEarned: claimedDoc.xpReward,
        coinsEarned: claimedDoc.coinReward,
        leveledUp: progression.level > previousLevel,
        newLevel: progression.level,
      },
      progression,
      coins: user.Points,
      newlyUnlockedAchievements,
    };
  });
}

module.exports = {
  getQuestCatalog,
  syncQuestsForDate,
  getUserQuests,
  claimQuestReward,
};
