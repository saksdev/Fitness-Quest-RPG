const mongoose = require('mongoose');

const bossProgressSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    weekKey: {
      type: String,
      required: true,
    },
    bossName: {
      type: String,
      required: true,
    },
    bossTitle: {
      type: String,
      default: 'Weekly Raid Boss',
    },
    maxHp: {
      type: Number,
      required: true,
      min: 1,
    },
    damageDealt: {
      type: Number,
      default: 0,
      min: 0,
    },
    defeated: {
      type: Boolean,
      default: false,
    },
    rewardClaimed: {
      type: Boolean,
      default: false,
    },
    claimedAt: {
      type: Date,
      default: null,
    },
    xpReward: {
      type: Number,
      default: 120,
      min: 0,
    },
    coinReward: {
      type: Number,
      default: 50,
      min: 0,
    },
  },
  { timestamps: true }
);

bossProgressSchema.index({ user: 1, weekKey: 1 }, { unique: true });

const BossProgress = mongoose.model('BossProgress', bossProgressSchema);

module.exports = BossProgress;
