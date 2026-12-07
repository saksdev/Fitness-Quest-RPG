const User = require('../models/User');
const { ErrorHandler } = require('../utils/errorhandler');
const { leanIfSupported } = require('../utils/leanHelper');
const {
  BASE_ATTRIBUTE,
  calculateLevelProgress,
  getAchievementsWithStatus,
} = require('../services/progressionService');

const profileController = {
  getProfile: async (req, res, next) => {
    try {
      if (!req.userId) {
        return next(new ErrorHandler('User not authenticated', 401));
      }

      const profile = await leanIfSupported(
        User.findById(req.userId).select('-password -resetPasswordToken -resetPasswordExpire')
      );
      if (!profile) {
        return next(new ErrorHandler('Profile not found', 404));
      }

      const progression = calculateLevelProgress(profile.XP);

      res.json({
        role: profile.role || 'user',
        name: profile.name,
        email: profile.email,
        username: profile.username,
        XP: profile.XP,
        Points: profile.Points,
        coins: profile.Points,
        level: progression.level,
        title: progression.title,
        xpIntoLevel: progression.xpIntoLevel,
        xpRequiredForNext: progression.xpRequiredForNext,
        progressPercent: progression.progressPercent,
        attributes: profile.attributes || {
          strength: BASE_ATTRIBUTE,
          agility: BASE_ATTRIBUTE,
          endurance: BASE_ATTRIBUTE,
          vitality: BASE_ATTRIBUTE,
        },
        dailyGoalMinutes: profile.dailyGoalMinutes || 30,
        achievements: getAchievementsWithStatus(profile.achievements || []),
        bio: profile.bio,
        description: profile.description,
        profilePicture: profile.profilePicture,
        createdAt: profile.createdAt,
        twitterUrl: profile.twitterUrl,
      });
    } catch (error) {
      console.error('Error in getProfile:', error);
      next(new ErrorHandler('Server error', 500));
    }
  },
};

module.exports = profileController;
