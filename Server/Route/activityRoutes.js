const express = require('express');
const activityController = require('../controller/ActivityController');

const router = express.Router();

router.get('/', activityController.list);
router.get('/summary', activityController.summary);
router.post('/', activityController.create);
router.get('/:id', activityController.getOne);
router.put('/:id', activityController.update);
router.delete('/:id', activityController.remove);

module.exports = router;
