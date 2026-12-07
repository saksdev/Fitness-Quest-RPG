const questService = require('../services/questService');

const questController = {
  getQuests: async (req, res, next) => {
    try {
      const data = await questService.getUserQuests(req.userId);
      res.status(200).json({
        success: true,
        ...data,
      });
    } catch (error) {
      next(error);
    }
  },

  claimQuest: async (req, res, next) => {
    try {
      const { questId } = req.params;
      const { periodKey } = req.body || {};
      const result = await questService.claimQuestReward(
        req.userId,
        questId,
        periodKey
      );
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = questController;
