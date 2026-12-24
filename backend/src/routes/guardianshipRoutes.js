const express = require('express');
const guardianshipController = require('../controllers/guardianshipController');

const router = express.Router();

router.get('/search', guardianshipController.search);
router.get('/students/:studentId/links', guardianshipController.links);
router.post('/links', guardianshipController.link);
router.delete('/links/:linkId', guardianshipController.unlink);
router.get('/requests', guardianshipController.requests);
router.post('/requests/:requestId/:action', guardianshipController.review);

module.exports = router;
