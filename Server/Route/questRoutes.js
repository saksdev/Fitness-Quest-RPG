const express = require('express');
const questController = require('../controller/QuestController');

const router = express.Router();

router.get('/', questController.getQuests);
router.get('/progress', questController.getQuests);
router.post('/:questId/claim', questController.claimQuest);

module.exports = router;
