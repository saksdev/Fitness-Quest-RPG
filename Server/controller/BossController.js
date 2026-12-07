const bossService = require('../services/bossService');

const bossController = {
  getCurrent: async (req, res, next) => {
    try {
      const boss = await bossService.getCurrentBoss(req.userId);
      res.status(200).json({
        success: true,
        boss,
      });
    } catch (error) {
      next(error);
    }
  },

  claimReward: async (req, res, next) => {
    try {
      const { weekKey } = req.body || {};
      const result = await bossService.claimBossReward(req.userId, weekKey);
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = bossController;
