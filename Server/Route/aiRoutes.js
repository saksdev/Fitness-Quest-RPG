const express = require('express');
const aiController = require('../controller/AiController');

const router = express.Router();

router.get('/insights', aiController.getInsights);
router.get('/weekly-summary', aiController.getInsights);

module.exports = router;
