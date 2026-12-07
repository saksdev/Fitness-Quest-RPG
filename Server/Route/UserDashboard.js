const User = require('../models/User');
const { isAuthenticated } = require('../middlewares/auth');
const statsService = require('../services/statsService');
const { calculateLevelProgress } = require('../services/progressionService');

const authenticateToken = isAuthenticated;

const getUserDashboardData = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const progression = calculateLevelProgress(user.XP);

    const userData = {
      userId: user._id,
      role: user.role || 'user',
      name: user.name,
      username: user.username,
      profilePicture: user.profilePicture,
      level: progression.level,
      XP: progression.totalXP,
      coins: user.Points || 0,
      Points: user.Points || 0,
      title: progression.title,
    };

    res.json(userData);
  } catch (error) {
    console.error('Error fetching user data:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const getDashboardSummaryHandler = async (req, res, next) => {
  try {
    const summary = await statsService.getDashboardSummary(req.userId);
    res.status(200).json({
      success: true,
      ...summary,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  authenticateToken,
  getUserDashboardData,
  getDashboardSummaryHandler,
};
