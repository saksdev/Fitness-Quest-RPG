const mongoose = require('mongoose');
const { ACTIVITY_TYPES } = require('./ActivityLog');
const { SUPPORTED_PROVIDERS } = require('./Integration');

const importedActivitySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    integration: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Integration',
      required: true,
    },
    provider: {
      type: String,
      enum: SUPPORTED_PROVIDERS,
      required: true,
    },
    providerRecordId: {
      type: String,
      required: true,
      trim: true,
    },
    dataStream: {
      type: String,
      enum: ['reconciled', 'raw'],
      default: 'reconciled',
    },
    activityType: {
      type: String,
      enum: ACTIVITY_TYPES,
      required: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    startTime: {
      type: Date,
      required: true,
      index: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    durationSeconds: {
      type: Number,
      min: 0,
      default: null,
    },
    distanceMeters: {
      type: Number,
      min: 0,
      default: null,
    },
    steps: {
      type: Number,
      min: 0,
      default: null,
    },
    calories: {
      type: Number,
      min: 0,
      default: null,
    },
    averageHeartRate: {
      type: Number,
      min: 0,
      default: null,
    },
    timezoneOffsetMinutes: {
      type: Number,
      default: null,
    },
    dateKey: {
      type: String,
      required: true,
      index: true,
    },
    syncStatus: {
      type: String,
      enum: ['synced', 'updated', 'deleted'],
      default: 'synced',
    },
    rewarded: {
      type: Boolean,
      default: false,
    },
    rawMetadata: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
    syncedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

importedActivitySchema.index(
  { user: 1, provider: 1, providerRecordId: 1 },
  { unique: true }
);
importedActivitySchema.index({ user: 1, startTime: -1 });
importedActivitySchema.index({ user: 1, activityType: 1, startTime: -1 });

const ImportedActivity = mongoose.model('ImportedActivity', importedActivitySchema);

module.exports = ImportedActivity;
