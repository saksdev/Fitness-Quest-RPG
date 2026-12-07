const express = require('express');
const appConfigService = require('../services/appConfigService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const config = await appConfigService.getSanitizedConfig();
    res.status(200).json({ success: true, config });
  } catch (err) {
    next(err);
  }
});

router.put('/:section', async (req, res, next) => {
  try {
    const config = await appConfigService.updateConfigSection(
      req.params.section,
      req.body || {},
      req.userId
    );
    res.status(200).json({
      success: true,
      message: 'Configuration saved and applied',
      config,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:section', async (req, res, next) => {
  try {
    const config = await appConfigService.clearConfigSection(
      req.params.section,
      req.userId
    );
    res.status(200).json({
      success: true,
      message: 'Saved dashboard configuration cleared',
      config,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
