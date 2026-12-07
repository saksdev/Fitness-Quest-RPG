const aiCompanionService = require('../services/aiCompanionService');

const aiController = {
  getInsights: async (req, res, next) => {
    try {
      const refresh = req.query.refresh === 'true';
      const data = await aiCompanionService.getAiInsights(req.userId, { refresh });
      res.status(200).json({
        success: true,
        ...data,
      });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = aiController;
