const User = require('../models/User');
const BossProgress = require('../models/BossProgress');
const {
  BASE_ATTRIBUTE,
  calculateLevelProgress,
  getAchievementsWithStatus,
} = require('../services/progressionService');
const { getUnifiedAllTimeTotals } = require('../services/unifiedActivityReader');
const { ErrorHandler } = require('../utils/errorhandler');

const heroController = {
  getHeroProfile: async (req, res, next) => {
    try {
      const user = await User.findById(req.userId);
      if (!user) return next(new ErrorHandler('Hero not found', 404));

      const progression = calculateLevelProgress(user.XP);
      const [totals, bossesDefeated] = await Promise.all([
        getUnifiedAllTimeTotals(user._id),
        BossProgress.countDocuments({ user: user._id, defeated: true }),
      ]);

      res.status(200).json({
        success: true,
        hero: {
          name: user.name,
          username: user.username,
          bio: user.bio,
          profilePicture: user.profilePicture,
          twitterUrl: user.twitterUrl,
          dailyGoalMinutes: user.dailyGoalMinutes || 30,
          level: progression.level,
          title: progression.title,
          XP: progression.totalXP,
          xpIntoLevel: progression.xpIntoLevel,
          xpRequiredForNext: progression.xpRequiredForNext,
          progressPercent: progression.progressPercent,
          coins: user.Points || 0,
          Points: user.Points || 0,
          attributes: user.attributes || {
            strength: BASE_ATTRIBUTE,
            agility: BASE_ATTRIBUTE,
            endurance: BASE_ATTRIBUTE,
            vitality: BASE_ATTRIBUTE,
          },
          achievements: getAchievementsWithStatus(user.achievements || []),
          totals: {
            activities: totals.totalActivities,
            minutes: totals.totalMinutes,
            distance: totals.totalDistance,
            bossesDefeated,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = heroController;
