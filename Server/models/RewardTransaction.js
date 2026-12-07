const mongoose = require('mongoose');

const REWARD_SOURCE_TYPES = [
  'imported_activity',
  'daily_movement_milestone',
  'quest',
  'boss',
  'plan_adherence',
  'legacy_activity',
];

const rewardTransactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: REWARD_SOURCE_TYPES,
      required: true,
    },
    sourceId: {
      type: String,
      required: true,
    },
    rewardType: {
      type: String,
      enum: ['xp_and_coins', 'xp', 'coins', 'reversal'],
      default: 'xp_and_coins',
    },
    xpAmount: {
      type: Number,
      required: true,
    },
    coinAmount: {
      type: Number,
      required: true,
    },
    attributeGains: {
      strength: { type: Number, default: 0 },
      agility: { type: Number, default: 0 },
      endurance: { type: Number, default: 0 },
      vitality: { type: Number, default: 0 },
    },
    dateKey: {
      type: String,
      default: null,
      index: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
    },
    reversedAt: {
      type: Date,
      default: null,
    },
    reversalReason: {
      type: String,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

rewardTransactionSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true }
);
rewardTransactionSchema.index({ user: 1, dateKey: 1, sourceType: 1 });

const RewardTransaction = mongoose.model('RewardTransaction', rewardTransactionSchema);

module.exports = {
  RewardTransaction,
  REWARD_SOURCE_TYPES,
};
