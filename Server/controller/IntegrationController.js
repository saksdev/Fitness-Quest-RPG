const healthIntegrationService = require('../services/healthIntegrationService');

const integrationController = {
  list: async (req, res, next) => {
    try {
      const data = await healthIntegrationService.listIntegrationsForUser(req.userId);
      res.status(200).json({ success: true, ...data });
    } catch (error) {
      next(error);
    }
  },

  connect: async (req, res, next) => {
    try {
      const { provider } = req.params;
      const { authUrl } = healthIntegrationService.initiateOAuthConnect(req.userId, provider);
      if (req.query.mode === 'json') {
        return res.status(200).json({ success: true, authUrl });
      }
      return res.redirect(authUrl);
    } catch (error) {
      next(error);
    }
  },

  callback: async (req, res) => {
    const { provider } = req.params;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    try {
      const result = await healthIntegrationService.handleOAuthCallback(provider, req.query);
      const params = new URLSearchParams({
        integration: provider,
        status: 'success',
      });
      if (result.migratedFromFitbit) params.set('migrated', 'fitbit');
      return res.redirect(`${frontendUrl}/dashboard/setting?${params.toString()}`);
    } catch (error) {
      const params = new URLSearchParams({
        integration: provider,
        status: 'failed',
        error: error.message || 'Authorization failed',
      });
      return res.redirect(`${frontendUrl}/dashboard/setting?${params.toString()}`);
    }
  },

  sync: async (req, res, next) => {
    try {
      const { provider } = req.params;
      const result = await healthIntegrationService.syncIntegration(req.userId, provider, {
        syncType: 'manual',
      });
      res.status(200).json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  },

  history: async (req, res, next) => {
    try {
      const { provider } = req.params;
      const syncs = await healthIntegrationService.getSyncHistory(
        req.userId,
        provider,
        req.query.limit
      );
      res.status(200).json({ success: true, syncs });
    } catch (error) {
      next(error);
    }
  },

  status: async (req, res, next) => {
    try {
      const { provider } = req.params;
      const statusData = await healthIntegrationService.getIntegrationStatus(req.userId, provider);
      res.status(200).json({ success: true, ...statusData });
    } catch (error) {
      next(error);
    }
  },

  disconnect: async (req, res, next) => {
    try {
      const { provider } = req.params;
      const result = await healthIntegrationService.disconnectIntegration(req.userId, provider);
      res.status(200).json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  },

  webhook: async (req, res, next) => {
    try {
      const { provider } = req.params;
      const result = await healthIntegrationService.handleWebhook(provider, req);
      res.status(200).json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = integrationController;
