const mongoose = require('mongoose');
const { SUPPORTED_PROVIDERS } = require('./Integration');

const activitySyncSchema = new mongoose.Schema(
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
      index: true,
    },
    provider: {
      type: String,
      enum: SUPPORTED_PROVIDERS,
      required: true,
    },
    syncType: {
      type: String,
      enum: ['initial', 'incremental', 'manual', 'webhook'],
      default: 'incremental',
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'partial', 'failed'],
      required: true,
    },
    dataStream: {
      type: String,
      enum: ['reconciled', 'raw'],
      default: 'reconciled',
    },
    dataTypesRequested: {
      type: [String],
      default: [],
    },
    dataTypesSucceeded: {
      type: [String],
      default: [],
    },
    dataTypesDenied: {
      type: [String],
      default: [],
    },
    recordsFetched: {
      type: Number,
      default: 0,
      min: 0,
    },
    recordsNormalized: {
      type: Number,
      default: 0,
      min: 0,
    },
    recordsInserted: {
      type: Number,
      default: 0,
      min: 0,
    },
    recordsUpdated: {
      type: Number,
      default: 0,
      min: 0,
    },
    recordsSkipped: {
      type: Number,
      default: 0,
      min: 0,
    },
    errorSummary: {
      type: String,
      default: null,
    },
    cursorBefore: {
      type: String,
      default: null,
    },
    cursorAfter: {
      type: String,
      default: null,
    },
    windowStart: {
      type: Date,
      default: null,
    },
    windowEnd: {
      type: Date,
      default: null,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    errorCode: {
      type: String,
      default: null,
    },
    errorMessage: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

activitySyncSchema.index({ user: 1, provider: 1, startedAt: -1 });
activitySyncSchema.index({ integration: 1, startedAt: -1 });

const ActivitySync = mongoose.model('ActivitySync', activitySyncSchema);

module.exports = ActivitySync;
