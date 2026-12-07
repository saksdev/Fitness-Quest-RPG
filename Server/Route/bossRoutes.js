const express = require('express');
const bossController = require('../controller/BossController');

const router = express.Router();

router.get('/', bossController.getCurrent);
router.post('/claim', bossController.claimReward);

module.exports = router;
