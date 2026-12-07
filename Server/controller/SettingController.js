const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ErrorHandler } = require('../utils/errorhandler');
const { getAuthCookieOptions } = require('../utils/cookieOptions');

function isValidHttpUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const settingsController = {
  updateProfile: async (req, res, next) => {
    try {
      const { name, twitterUrl, bio, dailyGoalMinutes } = req.body || {};

      const user = await User.findById(req.userId);
      if (!user) {
        return next(new ErrorHandler('User not found', 404));
      }

      if (name !== undefined) {
        const cleanName = String(name).trim();
        if (cleanName.length < 1 || cleanName.length > 30) {
          return next(new ErrorHandler('Name must be between 1 and 30 characters', 400));
        }
        user.name = cleanName;
      }

      if (twitterUrl !== undefined) {
        const cleanUrl = String(twitterUrl).trim();
        if (!isValidHttpUrl(cleanUrl)) {
          return next(new ErrorHandler('Twitter/X URL must be a valid http(s) URL', 400));
        }
        user.twitterUrl = cleanUrl;
      }

      if (bio !== undefined) {
        user.bio = String(bio).trim().slice(0, 160);
      }

      if (dailyGoalMinutes !== undefined) {
        const goal = Number(dailyGoalMinutes);
        if (!Number.isFinite(goal) || goal < 5 || goal > 600) {
          return next(new ErrorHandler('Daily goal must be between 5 and 600 minutes', 400));
        }
        user.dailyGoalMinutes = Math.round(goal);
      }

      user.updatedAt = new Date();
      await user.save();

      res.json({
        message: 'Profile updated successfully',
        user: {
          name: user.name,
          twitterUrl: user.twitterUrl,
          bio: user.bio,
          dailyGoalMinutes: user.dailyGoalMinutes,
          profilePicture: user.profilePicture,
        },
      });
    } catch (error) {
      console.error('Error in updateProfile:', error);
      next(new ErrorHandler('Server error', 500));
    }
  },

  changePassword: async (req, res, next) => {
    try {
      const { currentPassword, newPassword, confirmPassword } = req.body || {};

      if (!currentPassword || !newPassword) {
        return next(new ErrorHandler('Current password and new password are required', 400));
      }

      const nextPassword = String(newPassword);
      if (nextPassword.length < 8 || nextPassword.length > 128) {
        return next(new ErrorHandler('New password must be between 8 and 128 characters', 400));
      }

      if (confirmPassword !== undefined && nextPassword !== String(confirmPassword)) {
        return next(new ErrorHandler('New passwords do not match', 400));
      }

      const user = await User.findById(req.userId);
      if (!user) {
        return next(new ErrorHandler('User not found', 404));
      }

      const isMatch = await bcrypt.compare(String(currentPassword), user.password);
      if (!isMatch) {
        return next(new ErrorHandler('Current password is incorrect', 400));
      }

      if (String(currentPassword) === nextPassword) {
        return next(new ErrorHandler('New password must be different from current password', 400));
      }

      user.password = await bcrypt.hash(nextPassword, 10);
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      user.updatedAt = new Date();
      await user.save();

      // Re-issue current session cookie with the new tokenVersion so older tokens are invalidated
      if (process.env.JWT_SECRET) {
        const freshToken = jwt.sign(
          { userId: user._id, tokenVersion: user.tokenVersion },
          process.env.JWT_SECRET,
          { expiresIn: '7d' }
        );
        res.cookie('token', freshToken, {
          ...getAuthCookieOptions(),
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }

      return res.status(200).json({ message: 'Password updated successfully' });
    } catch (error) {
      console.error('Error in changePassword:', error);
      next(new ErrorHandler('Server error', 500));
    }
  },
};

module.exports = settingsController;
