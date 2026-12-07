const mongoose = require('mongoose');

const ACTIVITY_TYPES = [
  'walking',
  'running',
  'cycling',
  'strength',
  'yoga',
  'hiit',
  'other',
];

const activityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ACTIVITY_TYPES,
      required: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    duration: {
      type: Number,
      required: true,
      min: 1,
      max: 1440,
    },
    distance: {
      type: Number,
      min: 0,
      max: 1000,
      default: 0,
    },
    steps: {
      type: Number,
      min: 0,
      max: 500000,
      default: 0,
    },
    exerciseName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    sets: {
      type: Number,
      min: 0,
      max: 200,
      default: 0,
    },
    reps: {
      type: Number,
      min: 0,
      max: 5000,
      default: 0,
    },
    weight: {
      type: Number,
      min: 0,
      max: 2000,
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    date: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    xpEarned: {
      type: Number,
      required: true,
      min: 0,
    },
    coinsEarned: {
      type: Number,
      required: true,
      min: 0,
    },
    attributeGains: {
      strength: { type: Number, default: 0, min: 0 },
      agility: { type: Number, default: 0, min: 0 },
      endurance: { type: Number, default: 0, min: 0 },
      vitality: { type: Number, default: 0, min: 0 },
    },
    idempotencyKey: {
      type: String,
      default: undefined,
    },
    source: {
      type: String,
      enum: ['legacy_manual', 'google_health', 'strava', 'garmin', 'health_connect', 'healthkit'],
      default: 'legacy_manual',
    },
    providerRecordId: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

activityLogSchema.index({ user: 1, date: -1 });
activityLogSchema.index({ user: 1, type: 1, date: -1 });
activityLogSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, sparse: true }
);

const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);

module.exports = { ActivityLog, ACTIVITY_TYPES };
