const activityService = require('../services/activityService');
const statsService = require('../services/statsService');

const activityController = {
  summary: async (req, res, next) => {
    try {
      const summary = await statsService.getDashboardSummary(req.userId);
      res.status(200).json({ success: true, ...summary });
    } catch (error) {
      next(error);
    }
  },
  create: async (req, res, next) => {
    try {
      const result = await activityService.createActivity(req.userId, req.body);
      res.status(result.duplicate ? 200 : 201).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  },

  list: async (req, res, next) => {
    try {
      const data = await activityService.listActivities(req.userId, req.query);
      res.status(200).json({
        success: true,
        ...data,
      });
    } catch (error) {
      next(error);
    }
  },

  getOne: async (req, res, next) => {
    try {
      const activity = await activityService.getActivityById(req.userId, req.params.id);
      res.status(200).json({
        success: true,
        activity,
      });
    } catch (error) {
      next(error);
    }
  },

  update: async (req, res, next) => {
    try {
      const result = await activityService.updateActivity(
        req.userId,
        req.params.id,
        req.body
      );
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  },

  remove: async (req, res, next) => {
    try {
      const result = await activityService.deleteActivity(req.userId, req.params.id);
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = activityController;
