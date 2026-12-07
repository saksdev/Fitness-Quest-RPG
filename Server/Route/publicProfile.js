const express = require('express');
const User = require('../models/User');
const { ErrorHandler } = require('../utils/errorhandler');
const { leanIfSupported } = require('../utils/leanHelper');
const {
  BASE_ATTRIBUTE,
  ACHIEVEMENTS_CATALOG,
  calculateLevelProgress,
  getAchievementsWithStatus,
} = require('../services/progressionService');

const router = express.Router();

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/public-profile/:username', async (req, res, next) => {
  try {
    const rawUsername = req.params.username;
    if (!rawUsername || !rawUsername.trim()) {
      return next(new ErrorHandler('Username is required', 400));
    }

    const safeUsername = escapeRegExp(rawUsername.trim());
    const user = await leanIfSupported(
      User.findOne({
        username: { $regex: new RegExp(`^${safeUsername}$`, 'i') },
      }).select('-password -resetPasswordToken -resetPasswordExpire')
    );

    if (!user) {
      return next(new ErrorHandler('Profile not found', 404));
    }

    const progression = calculateLevelProgress(user.XP || 0);
    const unlockedAchievements = getAchievementsWithStatus(user.achievements || []).filter(
      (a) => a.unlocked
    );

    const publicProfileData = {
      name: user.name,
      username: user.username,
      bio: user.bio || '',
      profilePicture: user.profilePicture,
      XP: progression.totalXP,
      level: progression.level,
      title: progression.title,
      xpIntoLevel: progression.xpIntoLevel,
      xpRequiredForNext: progression.xpRequiredForNext,
      progressPercent: progression.progressPercent,
      coins: user.Points || 0,
      attributes: user.attributes || {
        strength: BASE_ATTRIBUTE,
        agility: BASE_ATTRIBUTE,
        endurance: BASE_ATTRIBUTE,
        vitality: BASE_ATTRIBUTE,
      },
      achievements: unlockedAchievements,
      totalAchievementsCount: ACHIEVEMENTS_CATALOG.length,
      twitter: user.twitterUrl || '',
      description: user.description || progression.title,
      joinedAt: user.createdAt || null,
    };

    res.json({
      success: true,
      statusCode: 200,
      data: publicProfileData,
    });
  } catch (error) {
    console.error('Error in publicProfile:', error);
    next(new ErrorHandler('Server error', 500));
  }
});

module.exports = router;
