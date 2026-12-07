const mongoose = require('mongoose');
const { SUPPORTED_PROVIDERS } = require('./Integration');

const dailyHealthMetricSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
    },
    timezone: {
      type: String,
      default: 'UTC',
    },
    source: {
      type: String,
      enum: SUPPORTED_PROVIDERS,
      required: true,
    },
    dataStream: {
      type: String,
      enum: ['reconciled', 'raw'],
      default: 'reconciled',
    },
    steps: {
      type: Number,
      min: 0,
      default: null,
    },
    activeMinutes: {
      type: Number,
      min: 0,
      default: null,
    },
    distanceMeters: {
      type: Number,
      min: 0,
      default: null,
    },
    calories: {
      type: Number,
      min: 0,
      default: null,
    },
    sleepMinutes: {
      type: Number,
      min: 0,
      default: null,
    },
    restingHeartRate: {
      type: Number,
      min: 0,
      default: null,
    },
    weightKg: {
      type: Number,
      min: 0,
      default: null,
    },
    syncedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

dailyHealthMetricSchema.index(
  { user: 1, dateKey: 1, source: 1 },
  { unique: true }
);
dailyHealthMetricSchema.index({ user: 1, dateKey: -1 });

const DailyHealthMetric = mongoose.model('DailyHealthMetric', dailyHealthMetricSchema);

module.exports = DailyHealthMetric;
