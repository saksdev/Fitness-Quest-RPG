const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const mongoose = require('mongoose');

const corsMiddleware = require('./config/corsConfig');
const { isAuthenticated, isAdmin } = require('./middlewares/auth');
const { authLimiter, apiLimiter } = require('./middlewares/rateLimiters');
const { handleError } = require('./utils/errorhandler');

const signupController = require('./controller/SignupController');
const loginController = require('./controller/LoginController');
const forgotPasswordController = require('./controller/ForgotPasswordController');
const { logoutHandler } = require('./Route/Logout');
const {
  getUserDashboardData,
  getDashboardSummaryHandler,
} = require('./Route/UserDashboard');

const publicProfileRoutes = require('./Route/publicProfile');
const profileRoutes = require('./Route/profileRoutes');
const settingsRoutes = require('./Route/SettingsRoutes');
const uploadRoutes = require('./Route/uploadRoutes');
const dashboardFitbit = require('./Route/dashboardfitbit');
const activityRoutes = require('./Route/activityRoutes');
const questRoutes = require('./Route/questRoutes');
const bossRoutes = require('./Route/bossRoutes');
const heroRoutes = require('./Route/heroRoutes');
const aiRoutes = require('./Route/aiRoutes');
const supportRoutes = require('./Route/supportRoutes');
const integrationRoutes = require('./Route/integrationRoutes');
const adminConfigRoutes = require('./Route/adminConfigRoutes');

const app = express();

function resolveTrustProxy(val) {
  if (val === undefined || val === '') return 1;
  if (val === 'true') return true;
  if (val === 'false') return false;
  const parsed = Number(val);
  return Number.isNaN(parsed) ? val : parsed;
}

app.set('trust proxy', resolveTrustProxy(process.env.TRUST_PROXY));
app.disable('x-powered-by');
app.use(helmet());
app.use(corsMiddleware);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

// Root & Health routes
app.get('/', (req, res) => {
  res.status(200).send('Fitness Quest Backend Server is running happily!');
});

app.get('/health', async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db.admin().ping();
      res.status(200).json({ status: 'ok', database: 'connected' });
    } else {
      res.status(503).json({ status: 'error', database: 'disconnected' });
    }
  } catch (error) {
    console.error('Health check database ping failed:', error);
    res.status(500).json({ status: 'error', database: 'error' });
  }
});

// Public API routes
app.use('/api', apiLimiter, publicProfileRoutes);

// Auth routes (with auth rate limiter)
app.post('/signup', authLimiter, signupController.signup);
app.post('/login', authLimiter, loginController.login);
app.post('/logout', isAuthenticated, logoutHandler);
app.post('/forgot-password', authLimiter, forgotPasswordController.forgotPassword);
app.post('/reset-password', authLimiter, forgotPasswordController.resetPassword);

app.get('/auth', isAuthenticated, (req, res) => {
  res.status(200).json({ message: 'Authenticated', userId: req.userId });
});

// Protected routes
app.use('/api/profile', apiLimiter, isAuthenticated, profileRoutes);
app.use('/api/profile', apiLimiter, isAuthenticated, uploadRoutes);
app.use('/api/settings', apiLimiter, isAuthenticated, settingsRoutes);
app.use('/api/activities', apiLimiter, isAuthenticated, activityRoutes);
app.use('/api/quests', apiLimiter, isAuthenticated, questRoutes);
app.use('/api/boss', apiLimiter, isAuthenticated, bossRoutes);
app.use('/api/hero', apiLimiter, isAuthenticated, heroRoutes);
app.use('/api/ai', apiLimiter, isAuthenticated, aiRoutes);
app.use('/api/support', apiLimiter, isAuthenticated, supportRoutes);
app.use('/api/admin/config', apiLimiter, isAuthenticated, isAdmin, adminConfigRoutes);

app.get('/dashboard', apiLimiter, isAuthenticated, getUserDashboardData);
app.get('/api/dashboard/summary', apiLimiter, isAuthenticated, getDashboardSummaryHandler);
app.use('/api/dashboard', apiLimiter, dashboardFitbit);
app.use('/api/integrations', apiLimiter, integrationRoutes);

// Error handling middleware (must be registered after routes)
app.use((err, req, res, next) => {
  if (err && err.message === 'Not allowed by CORS') {
    return res.status(403).json({ success: false, message: 'Not allowed by CORS' });
  }
  handleError(err, res);
});

module.exports = app;
