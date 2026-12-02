const express = require('express');
const router = express.Router();
const principalController = require('../controllers/principalController');
const publicController = require('../controllers/publicController');

/**
 * PUBLIC ROUTES
 * Accessible to all users without authentication
 */

// Get School Policies (public endpoint)
// GET /api/public/policies
router.get('/policies', principalController.getAcademicPolicies);

// Landing Page Data (public endpoints)
// GET /api/public/school-info
router.get('/school-info', publicController.getSchoolInfo);

// GET /api/public/academic-programs
router.get('/academic-programs', publicController.getAcademicPrograms);

// GET /api/public/contact-info
router.get('/contact-info', publicController.getContactInfo);

// Get School Classes (public endpoint for registration form)
// GET /api/public/classes
router.get('/classes', publicController.getPublicClasses);

// Get Department names (public endpoint for teacher registration form)
// GET /api/public/departments
router.get('/departments', publicController.getPublicDepartments);

// Self-service registration for students and parents
// POST /api/public/register
router.post('/register', publicController.registerPublicUser);

module.exports = router;
