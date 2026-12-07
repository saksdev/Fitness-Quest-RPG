const express = require('express');
const crypto = require('crypto');
const axios = require('axios');
const User = require('../models/User');
const { Integration } = require('../models/Integration');
const { isAuthenticated } = require('../middlewares/auth');

const router = express.Router();
const inFlightRefreshes = new Map();

function getFitbitStateSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required to verify Fitbit OAuth state');
  }
  return process.env.JWT_SECRET;
}

function signFitbitState(userId) {
  const payload = `${userId}.${Date.now()}`;
  const sig = crypto
    .createHmac('sha256', getFitbitStateSecret())
    .update(payload)
    .digest('hex');
  return Buffer.from(`${payload}.${sig}`).toString('base64url');
}

function verifyFitbitState(stateToken) {
  try {
    if (!process.env.JWT_SECRET) return null;
    const decoded = Buffer.from(String(stateToken), 'base64url').toString('utf8');
    const parts = decoded.split('.');
    if (parts.length !== 3) return null;
    const [userId, ts, sig] = parts;
    const payload = `${userId}.${ts}`;
    const expected = crypto
      .createHmac('sha256', getFitbitStateSecret())
      .update(payload)
      .digest('hex');
    if (sig.length !== expected.length) {
      return null;
    }
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return null;
    }
    if (Date.now() - Number(ts) > 15 * 60 * 1000) {
      return null;
    }
    return userId;
  } catch {
    return null;
  }
}

async function exchangeCodeForTokens(code) {
  const params = new URLSearchParams();
  params.append('grant_type', 'authorization_code');
  params.append('code', code);
  params.append('redirect_uri', process.env.FITBIT_CALLBACK_URL);

  const auth = Buffer.from(
    `${process.env.FITBIT_CLIENT_ID}:${process.env.FITBIT_CLIENT_SECRET}`
  ).toString('base64');

  const response = await axios.post('https://api.fitbit.com/oauth2/token', params, {
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });
  return response.data;
}

async function performFitbitRefresh(user) {
  if (!user.fitbitRefreshToken) {
    throw new Error('Missing Fitbit refresh token');
  }
  if (!process.env.FITBIT_CLIENT_ID || !process.env.FITBIT_CLIENT_SECRET) {
    throw new Error('Fitbit client credentials are not configured');
  }

  const usedRefreshToken = user.fitbitRefreshToken;
  const params = new URLSearchParams();
  params.append('grant_type', 'refresh_token');
  params.append('refresh_token', usedRefreshToken);

  const auth = Buffer.from(
    `${process.env.FITBIT_CLIENT_ID}:${process.env.FITBIT_CLIENT_SECRET}`
  ).toString('base64');

  const response = await axios.post('https://api.fitbit.com/oauth2/token', params, {
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });

  const tokens = response.data;
  const nextAccessToken = tokens.access_token;
  const nextRefreshToken = tokens.refresh_token || usedRefreshToken;

  await User.findByIdAndUpdate(user._id, {
    fitbitAccessToken: nextAccessToken,
    fitbitRefreshToken: nextRefreshToken,
  });

  user.fitbitAccessToken = nextAccessToken;
  user.fitbitRefreshToken = nextRefreshToken;
  return nextAccessToken;
}

async function refreshFitbitTokens(user) {
  const userKey = String(user._id);
  if (inFlightRefreshes.has(userKey)) {
    return inFlightRefreshes.get(userKey);
  }

  const refreshPromise = performFitbitRefresh(user).finally(() => {
    inFlightRefreshes.delete(userKey);
  });
  inFlightRefreshes.set(userKey, refreshPromise);
  return refreshPromise;
}

async function fetchFitbitSteps(accessToken) {
  const response = await axios.get(
    'https://api.fitbit.com/1/user/-/activities/steps/date/today/7d.json',
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  return response.data;
}

router.get('/connect-fitbit', isAuthenticated, async (req, res) => {
  try {
    const activeGoogleHealth = await Integration.findOne({
      user: req.userId,
      provider: 'google_health',
      status: 'connected',
    });
    if (activeGoogleHealth) {
      return res.status(409).json({
        message: 'Google Health is already connected. Legacy Fitbit linking cannot run concurrently.',
      });
    }
    return res.status(410).json({
      message: 'Legacy Fitbit Web API linking is retired. Please connect Google Health instead.',
      deprecated: true,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to check integration status' });
  }
});

router.get('/fitbit/callback', async (req, res) => {
  const { code, state, error } = req.query;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

  if (error) {
    return res.redirect(
      `${frontendUrl}/dashboard?fitbit_connection=failed&error=${encodeURIComponent(error)}`
    );
  }

  try {
    if (!code) {
      throw new Error('No authorization code received from Fitbit');
    }

    const userId = verifyFitbitState(state);
    if (!userId) {
      throw new Error('Invalid or expired OAuth state parameter');
    }

    const tokens = await exchangeCodeForTokens(code);

    await User.findByIdAndUpdate(userId, {
      fitbitAccessToken: tokens.access_token,
      fitbitRefreshToken: tokens.refresh_token,
      fitbitUserId: tokens.user_id,
    });

    res.redirect(`${frontendUrl}/dashboard?fitbit_connection=success`);
  } catch (err) {
    console.error('Error in Fitbit callback:', err.message);
    res.redirect(
      `${frontendUrl}/dashboard?fitbit_connection=failed&error=${encodeURIComponent(err.message)}`
    );
  }
});

router.get('/fitbit-status', isAuthenticated, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json({
      isConnected: !!user.fitbitAccessToken,
      deprecated: true,
      migrationRecommended: true,
    });
  } catch (error) {
    console.error('Error checking Fitbit status:', error);
    res.status(500).json({ message: 'Error checking Fitbit status' });
  }
});

router.get('/fitbit-data', isAuthenticated, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!user.fitbitAccessToken) {
      return res.status(400).json({ message: 'Fitbit not connected' });
    }

    try {
      const data = await fetchFitbitSteps(user.fitbitAccessToken);
      return res.json(data);
    } catch (fitbitErr) {
      if (fitbitErr.response?.status === 401 && user.fitbitRefreshToken) {
        const failedRefreshToken = user.fitbitRefreshToken;
        let freshToken;
        try {
          freshToken = await refreshFitbitTokens(user);
        } catch (refreshErr) {
          const refreshStatus = refreshErr.response?.status;
          if (refreshStatus === 400 || refreshStatus === 401) {
            const latestUser = await User.findById(user._id);
            if (latestUser && latestUser.fitbitRefreshToken === failedRefreshToken) {
              await User.findByIdAndUpdate(user._id, {
                fitbitAccessToken: null,
                fitbitRefreshToken: null,
                fitbitUserId: null,
              });
            }
            return res.status(401).json({
              message: 'Fitbit session expired. Please reconnect Fitbit.',
            });
          }
          throw refreshErr;
        }

        try {
          const retriedData = await fetchFitbitSteps(freshToken);
          return res.json(retriedData);
        } catch (retryErr) {
          if (retryErr.response?.status === 401) {
            return res.status(401).json({
              message: 'Fitbit authorization failed. Please reconnect Fitbit.',
            });
          }
          throw retryErr;
        }
      }
      throw fitbitErr;
    }
  } catch (error) {
    console.error('Error fetching Fitbit data:', error.message);
    res.status(500).json({ message: 'Error fetching Fitbit data' });
  }
});

router.post('/disconnect-fitbit', isAuthenticated, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.userId, {
      fitbitAccessToken: null,
      fitbitRefreshToken: null,
      fitbitUserId: null,
    });
    res.json({ success: true, message: 'Fitbit disconnected' });
  } catch (error) {
    console.error('Error disconnecting Fitbit:', error);
    res.status(500).json({ message: 'Error disconnecting Fitbit' });
  }
});

module.exports = router;
