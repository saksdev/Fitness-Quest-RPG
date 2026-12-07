const mongoose = require('mongoose');

const appConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'system_integrations',
    },
    googleHealth: {
      clientId: { type: String, default: '' },
      encryptedClientSecret: { type: String, default: null },
      redirectUri: { type: String, default: '' },
      encryptedWebhookToken: { type: String, default: null },
    },
    gemini: {
      encryptedApiKey: { type: String, default: null },
      model: { type: String, default: '' },
    },
    cloudinary: {
      cloudName: { type: String, default: '' },
      apiKey: { type: String, default: '' },
      encryptedApiSecret: { type: String, default: null },
    },
    gmail: {
      user: { type: String, default: '' },
      clientId: { type: String, default: '' },
      encryptedClientSecret: { type: String, default: null },
      encryptedRefreshToken: { type: String, default: null },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

const AppConfig = mongoose.model('AppConfig', appConfigSchema);

module.exports = { AppConfig };
