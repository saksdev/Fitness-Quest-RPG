const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
  },
  XP: {
    type: Number,
    default: 0,
    min: 0,
  },
  Points: {
    type: Number,
    default: 0,
    min: 0,
  },
  level: {
    type: Number,
    default: 1,
    min: 1,
  },
  attributes: {
    strength: { type: Number, default: 10, min: 1 },
    agility: { type: Number, default: 10, min: 1 },
    endurance: { type: Number, default: 10, min: 1 },
    vitality: { type: Number, default: 10, min: 1 },
  },
  dailyGoalMinutes: {
    type: Number,
    default: 30,
    min: 5,
    max: 600,
  },
  achievements: {
    type: [String],
    default: [],
  },
  description: {
    type: String,
    default: 'Novice Adventurer',
  },
  twitterUrl: {
    type: String,
    default: ''
  },
  bio: {
    type: String,
    default: '',
  },
  profilePicture: {
    type: String,
    default: '',
  },
  resetPasswordToken: {
    type: String,
    default: null,
  },
  resetPasswordExpire: {
    type: Date,
    default: null,
  },
  tokenVersion: {
    type: Number,
    default: 0,
  },
  aiInsightsCache: {
    weekKey: { type: String, default: null },
    dataHash: { type: String, default: null },
    generatedAt: { type: Date, default: null },
    summary: { type: String, default: '' },
    insights: { type: [String], default: [] },
    suggestions: { type: [String], default: [] },
    source: { type: String, default: 'fallback' },
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
  fitbitAccessToken: {
    type: String,
    default: null
  },
  fitbitRefreshToken: {
    type: String,
    default: null
  },
  fitbitUserId: {
    type: String,
    default: null
  }
});

const User = mongoose.model('User', userSchema);

module.exports = User;
