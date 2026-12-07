const express = require('express');
const heroController = require('../controller/HeroController');

const router = express.Router();

router.get('/', heroController.getHeroProfile);
router.get('/progression', heroController.getHeroProfile);

module.exports = router;
