const mongoose = require('mongoose');

const questProgressSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    questId: {
      type: String,
      required: true,
    },
    periodKey: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      enum: ['daily', 'weekly'],
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    progress: {
      type: Number,
      default: 0,
      min: 0,
    },
    target: {
      type: Number,
      required: true,
      min: 1,
    },
    unit: {
      type: String,
      default: '',
    },
    xpReward: {
      type: Number,
      required: true,
      min: 0,
    },
    coinReward: {
      type: Number,
      required: true,
      min: 0,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    claimed: {
      type: Boolean,
      default: false,
    },
    claimedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

questProgressSchema.index(
  { user: 1, questId: 1, periodKey: 1 },
  { unique: true }
);

const QuestProgress = mongoose.model('QuestProgress', questProgressSchema);

module.exports = QuestProgress;
