const mongoose = require('mongoose');

const SUPPORTED_PROVIDERS = [
  'google_health',
  'strava',
  'garmin',
  'health_connect',
  'healthkit',
];

const INTEGRATION_STATUSES = [
  'connected',
  'disconnected',
  'expired',
  'revoked',
  'error',
];

const integrationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: SUPPORTED_PROVIDERS,
      required: true,
    },
    providerAccountId: {
      type: String,
      default: null,
    },
    legacyProviderUserId: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: INTEGRATION_STATUSES,
      default: 'disconnected',
    },
    encryptedAccessToken: {
      type: String,
      default: null,
      select: false,
    },
    encryptedRefreshToken: {
      type: String,
      default: null,
      select: false,
    },
    tokenExpiresAt: {
      type: Date,
      default: null,
    },
    grantedScopes: {
      type: [String],
      default: [],
    },
    missingScopes: {
      type: [String],
      default: [],
    },
    preferredStream: {
      type: String,
      enum: ['reconciled', 'raw'],
      default: 'reconciled',
    },
    syncCursor: {
      type: String,
      default: null,
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    lastSyncStatus: {
      type: String,
      enum: ['never', 'completed', 'partial', 'failed'],
      default: 'never',
    },
    lastError: {
      code: { type: String, default: null },
      message: { type: String, default: null },
      at: { type: Date, default: null },
    },
    connectedAt: {
      type: Date,
      default: null,
    },
    disconnectedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

integrationSchema.index({ user: 1, provider: 1 }, { unique: true });
integrationSchema.index({ provider: 1, providerAccountId: 1 });

const Integration = mongoose.model('Integration', integrationSchema);

module.exports = {
  Integration,
  SUPPORTED_PROVIDERS,
  INTEGRATION_STATUSES,
};
