const BossProgress = require('../models/BossProgress');
const User = require('../models/User');
const { getWeekKey, getWeekBounds } = require('../utils/dateUtils');
const { getUnifiedWorkoutsForRange } = require('./unifiedActivityReader');
const { applyUserLevelAndDescription } = require('./progressionService');
const { syncUserAchievements } = require('./achievementService');
const { runWithOptionalTransaction } = require('../utils/dbTransaction');
const { ErrorHandler } = require('../utils/errorhandler');

const WEEKLY_BOSSES = [
  { bossName: 'Sloth Titan', bossTitle: 'Guardian of Idle Days', maxHp: 250, xpReward: 120, coinReward: 50 },
  { bossName: 'Fatigue Golem', bossTitle: 'Colossus of Excuses', maxHp: 300, xpReward: 140, coinReward: 60 },
  { bossName: 'Inertia Wyrm', bossTitle: 'Drifter of Stagnation', maxHp: 320, xpReward: 150, coinReward: 65 },
  { bossName: 'Shadow Sprinter', bossTitle: 'Phantom of Endurance', maxHp: 280, xpReward: 130, coinReward: 55 },
];

function getBossTemplateForWeek(weekKey) {
  const match = /W(\d{2})$/.exec(weekKey);
  const weekNum = match ? Number(match[1]) : 1;
  return WEEKLY_BOSSES[weekNum % WEEKLY_BOSSES.length];
}

async function syncBossForDate(user, referenceDate = new Date(), session = null) {
  const weekKey = getWeekKey(referenceDate);
  const bounds = getWeekBounds(weekKey);
  const template = getBossTemplateForWeek(weekKey);

  const weeklyLogs = await getUnifiedWorkoutsForRange(
    user._id,
    bounds.start,
    bounds.end,
    session
  );

  const damageDealt = weeklyLogs.reduce((sum, log) => sum + (log.xpEarned || 0), 0);
  const defeated = damageDealt >= template.maxHp;

  let boss = await BossProgress.findOne({ user: user._id, weekKey }).session(session);
  let rewardRevoked = false;

  if (!boss) {
    boss = new BossProgress({
      user: user._id,
      weekKey,
      bossName: template.bossName,
      bossTitle: template.bossTitle,
      maxHp: template.maxHp,
      damageDealt,
      defeated,
      rewardClaimed: false,
      xpReward: template.xpReward,
      coinReward: template.coinReward,
    });
  } else {
    boss.damageDealt = damageDealt;
    boss.defeated = defeated;
    if (boss.rewardClaimed && !defeated) {
      user.XP = Math.max(0, (user.XP || 0) - boss.xpReward);
      user.Points = Math.max(0, (user.Points || 0) - boss.coinReward);
      boss.rewardClaimed = false;
      boss.claimedAt = null;
      applyUserLevelAndDescription(user);
      rewardRevoked = true;
    }
  }

  try {
    await boss.save({ session });
  } catch (err) {
    if (err && err.code === 11000 && !session) {
      const existing = await BossProgress.findOne({ user: user._id, weekKey });
      if (!existing) throw err;
      existing.damageDealt = damageDealt;
      existing.defeated = defeated;
      await existing.save();
      boss = existing;
    } else {
      throw err;
    }
  }
  return { boss, rewardRevoked };
}

async function getCurrentBoss(userId, referenceDate = new Date()) {
  const user = await User.findById(userId);
  if (!user) throw new ErrorHandler('User not found', 404);
  const { boss, rewardRevoked } = await syncBossForDate(user, referenceDate, null);
  if (rewardRevoked) {
    await user.save();
  }
  return boss;
}

async function claimBossReward(userId, weekKeyInput) {
  return runWithOptionalTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) throw new ErrorHandler('User not found', 404);

    const weekKey = weekKeyInput || getWeekKey(new Date());
    await syncBossForDate(user, new Date(), session);

    const boss = await BossProgress.findOne({ user: userId, weekKey }).session(session);
    if (!boss) {
      throw new ErrorHandler('Boss progress not found for this week', 404);
    }
    if (!boss.defeated) {
      throw new ErrorHandler('Weekly Boss is not defeated yet', 400);
    }
    if (boss.rewardClaimed) {
      throw new ErrorHandler('Boss reward already claimed', 409);
    }

    const claimed = await BossProgress.findOneAndUpdate(
      { _id: boss._id, defeated: true, rewardClaimed: false },
      { $set: { rewardClaimed: true, claimedAt: new Date() } },
      { new: true, session }
    );

    if (!claimed) {
      throw new ErrorHandler('Boss reward already claimed', 409);
    }

    const previousLevel = user.level || 1;
    user.XP = (user.XP || 0) + claimed.xpReward;
    user.Points = (user.Points || 0) + claimed.coinReward;
    user.updatedAt = new Date();
    const progression = applyUserLevelAndDescription(user);
    const newlyUnlockedAchievements = await syncUserAchievements(user, session);

    await user.save({ session });

    return {
      boss: claimed,
      rewards: {
        xpEarned: claimed.xpReward,
        coinsEarned: claimed.coinReward,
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
  WEEKLY_BOSSES,
  getBossTemplateForWeek,
  syncBossForDate,
  getCurrentBoss,
  claimBossReward,
};
