const express = require('express');
const router = express.Router();
const profileController = require('../controller/ProfileController');

// Get user profile
router.get('/', profileController.getProfile);

module.exports = router;
