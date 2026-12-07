const express = require('express');
const supportController = require('../controller/SupportController');
const { isAdmin } = require('../middlewares/auth');

const router = express.Router();

// User support chat routes
router.get('/tickets', supportController.listMyTickets);
router.post('/tickets', supportController.createTicket);
router.get('/tickets/:id', supportController.getMyTicket);
router.post('/tickets/:id/messages', supportController.sendUserMessage);

// Admin / team support inbox routes
router.get('/admin/tickets', isAdmin, supportController.adminListTickets);
router.get('/admin/tickets/:id', isAdmin, supportController.adminGetTicket);
router.post('/admin/tickets/:id/messages', isAdmin, supportController.adminReply);
router.patch('/admin/tickets/:id/status', isAdmin, supportController.adminUpdateStatus);

module.exports = router;
