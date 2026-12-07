const express = require('express');
const integrationController = require('../controller/IntegrationController');
const { isAuthenticated } = require('../middlewares/auth');

const router = express.Router();

// Authenticated integration management endpoints
router.get('/', isAuthenticated, integrationController.list);
router.get('/:provider/connect', isAuthenticated, integrationController.connect);
router.get('/:provider/status', isAuthenticated, integrationController.status);
router.post('/:provider/sync', isAuthenticated, integrationController.sync);
router.get('/:provider/syncs', isAuthenticated, integrationController.history);
router.post('/:provider/disconnect', isAuthenticated, integrationController.disconnect);

// OAuth callback (authenticated via HMAC-signed state) & provider webhook (verified via webhook token)
router.get('/:provider/callback', integrationController.callback);
router.post('/:provider/webhook', integrationController.webhook);

module.exports = router;
