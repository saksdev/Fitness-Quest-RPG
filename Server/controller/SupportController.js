const supportService = require('../services/supportService');

const supportController = {
  listMyTickets: async (req, res, next) => {
    try {
      const data = await supportService.listUserTickets(req.userId);
      res.status(200).json({ success: true, ...data });
    } catch (error) {
      next(error);
    }
  },

  createTicket: async (req, res, next) => {
    try {
      const ticket = await supportService.createUserTicket(req.userId, req.body || {});
      res.status(201).json({ success: true, ticket });
    } catch (error) {
      next(error);
    }
  },

  getMyTicket: async (req, res, next) => {
    try {
      const ticket = await supportService.getUserTicketById(req.userId, req.params.id);
      res.status(200).json({ success: true, ticket });
    } catch (error) {
      next(error);
    }
  },

  sendUserMessage: async (req, res, next) => {
    try {
      const ticket = await supportService.addUserMessage(
        req.userId,
        req.params.id,
        req.body || {}
      );
      res.status(201).json({ success: true, ticket });
    } catch (error) {
      next(error);
    }
  },

  adminListTickets: async (req, res, next) => {
    try {
      const data = await supportService.listAdminTickets({
        status: req.query.status,
      });
      res.status(200).json({ success: true, ...data });
    } catch (error) {
      next(error);
    }
  },

  adminGetTicket: async (req, res, next) => {
    try {
      const ticket = await supportService.getAdminTicketById(req.params.id);
      res.status(200).json({ success: true, ticket });
    } catch (error) {
      next(error);
    }
  },

  adminReply: async (req, res, next) => {
    try {
      const ticket = await supportService.addAdminReply(
        req.adminUser,
        req.params.id,
        req.body || {}
      );
      res.status(201).json({ success: true, ticket });
    } catch (error) {
      next(error);
    }
  },

  adminUpdateStatus: async (req, res, next) => {
    try {
      const ticket = await supportService.updateTicketStatus(
        req.params.id,
        req.body?.status
      );
      res.status(200).json({ success: true, ticket });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = supportController;
