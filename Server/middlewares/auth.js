const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ErrorHandler } = require('../utils/errorhandler');

const isAuthenticated = async (req, res, next) => {
  try {
    const token = req.cookies ? req.cookies['token'] : null;

    if (!token) {
      return next(new ErrorHandler('Not authenticated', 401));
    }

    if (!process.env.JWT_SECRET) {
      return next(new ErrorHandler('Server configuration error', 500));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.userId).select('tokenVersion');
      if (!user) {
        return next(new ErrorHandler('Invalid or expired token', 401));
      }
      if ((user.tokenVersion || 0) !== (decoded.tokenVersion || 0)) {
        return next(new ErrorHandler('Session invalidated. Please log in again.', 401));
      }
      req.user = { userId: decoded.userId };
      req.userId = decoded.userId;
      next();
    } catch (jwtError) {
      return next(new ErrorHandler('Invalid or expired token', 401));
    }
  } catch (error) {
    next(new ErrorHandler('Authentication failed', 401));
  }
};

const isAdmin = async (req, res, next) => {
  try {
    if (!req.userId) {
      return next(new ErrorHandler('Not authenticated', 401));
    }
    const user = await User.findById(req.userId).select('role name username');
    if (!user) {
      return next(new ErrorHandler('User not found', 404));
    }
    if (user.role !== 'admin') {
      return next(new ErrorHandler('Admin access required', 403));
    }
    req.adminUser = user;
    next();
  } catch (error) {
    next(new ErrorHandler('Authorization check failed', 500));
  }
};

module.exports = { isAuthenticated, isAdmin };
