const BossProgress = require('../models/BossProgress');
const { evaluateAchievements } = require('./progressionService');
const { getUnifiedAllTimeTotals } = require('./unifiedActivityReader');

async function syncUserAchievements(user, session = null) {
  const [totals, bossesDefeated] = await Promise.all([
    getUnifiedAllTimeTotals(user._id, session),
    BossProgress.countDocuments({ user: user._id, defeated: true }).session(session),
  ]);

  const stats = {
    totalActivities: totals.totalActivities,
    totalMinutes: totals.totalMinutes,
    totalDistance: totals.totalDistance,
    level: user.level || 1,
    bossesDefeated,
  };

  const prevSet = new Set(user.achievements || []);
  const nextIds = Array.from(new Set(evaluateAchievements(stats)));
  const newlyUnlocked = nextIds.filter((id) => !prevSet.has(id));
  user.achievements = nextIds;
  return newlyUnlocked;
}

module.exports = { syncUserAchievements };
