const googleHealthAdapter = require('./googleHealthAdapter');
const { ErrorHandler } = require('../../utils/errorhandler');

const PROVIDERS_META = [
  {
    provider: 'google_health',
    name: 'Google Health',
    description: 'Reconciled activity, steps, workouts, and Fitbit/Pixel health sync via Google OAuth 2.0.',
    available: true,
    phase: 1,
    supportsOAuth: true,
    supportsWebhooks: true,
    supportsReconciledStream: true,
    adapter: googleHealthAdapter,
  },
  {
    provider: 'strava',
    name: 'Strava',
    description: 'Outdoor runs, rides, and workout sessions (planned in Phase 7).',
    available: false,
    phase: 7,
    supportsOAuth: true,
    supportsWebhooks: true,
    supportsReconciledStream: false,
    adapter: null,
  },
  {
    provider: 'garmin',
    name: 'Garmin Health',
    description: 'Garmin wearable activities (subject to Garmin Developer Program approval).',
    available: false,
    phase: 7,
    supportsOAuth: true,
    supportsWebhooks: true,
    supportsReconciledStream: false,
    adapter: null,
  },
  {
    provider: 'health_connect',
    name: 'Android Health Connect',
    description: 'On-device Android sync via a future native companion bridge (unavailable in web browser).',
    available: false,
    phase: 7,
    supportsOAuth: false,
    supportsWebhooks: false,
    supportsReconciledStream: false,
    requiresNativeBridge: true,
    adapter: null,
  },
  {
    provider: 'healthkit',
    name: 'Apple HealthKit',
    description: 'On-device iPhone sync via a future native iOS bridge (unavailable in web browser).',
    available: false,
    phase: 7,
    supportsOAuth: false,
    supportsWebhooks: false,
    supportsReconciledStream: false,
    requiresNativeBridge: true,
    adapter: null,
  },
];

function getProviderMeta(providerId) {
  const entry = PROVIDERS_META.find((p) => p.provider === providerId);
  if (!entry) {
    throw new ErrorHandler(`Unsupported health provider: ${providerId}`, 400);
  }
  return entry;
}

function getActiveAdapter(providerId) {
  const meta = getProviderMeta(providerId);
  if (!meta.available || !meta.adapter) {
    throw new ErrorHandler(
      `${meta.name} integration is not available yet${meta.requiresNativeBridge ? ' (requires native mobile bridge)' : ''}.`,
      501
    );
  }
  return meta.adapter;
}

module.exports = {
  PROVIDERS_META,
  getProviderMeta,
  getActiveAdapter,
};
