const express = require('express');
const router = express.Router();
const principalController = require('../controllers/principalController');
const publicController = require('../controllers/publicController');

// PUBLIC ROUTES
router.get('/policies', principalController.getAcademicPolicies);
router.get('/school-info', publicController.getSchoolInfo);
router.get('/academic-programs', publicController.getAcademicPrograms);
router.get('/contact-info', publicController.getContactInfo);
router.get('/classes', publicController.getPublicClasses);
router.get('/departments', publicController.getPublicDepartments);

module.exports = router;
