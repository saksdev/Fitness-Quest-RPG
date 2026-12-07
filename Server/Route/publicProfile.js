const express = require('express');
const User = require('../models/User');
const { ErrorHandler } = require('../utils/errorhandler');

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
    const user = await User.findOne({
      username: { $regex: new RegExp(`^${safeUsername}$`, 'i') },
    });

    if (!user) {
      return next(new ErrorHandler('Profile not found', 404));
    }

    const publicProfileData = {
      name: user.name,
      username: user.username,
      bio: user.bio || '',
      profilePicture: user.profilePicture,
      XP: user.XP,
      level: user.level,
      twitter: user.twitterUrl,
      description: user.description,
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
