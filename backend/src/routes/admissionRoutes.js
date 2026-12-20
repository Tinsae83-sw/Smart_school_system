const express = require('express');
const router = express.Router();
const admissionController = require('../controllers/admissionController');
const { authenticate } = require('../middleware/authMiddleware');

router.use(authenticate);

// Applications
router.post('/applications', admissionController.createApplication);
router.get('/applications', admissionController.listApplications);
router.get('/applications/:id', admissionController.getApplication);
router.get('/by-student/:studentId', admissionController.getApplicationByStudent);
router.patch('/applications/:id/approve', admissionController.approveApplication);
router.patch('/applications/:id/reject', admissionController.rejectApplication);
router.patch('/applications/:id/request-information', admissionController.requestApplicationInformation);

// Documents (upload uses the global multer instance from server.js)
router.post('/applications/:id/photo', (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed.' });
    }
    next();
  });
}, admissionController.uploadStudentPhoto);
router.post('/applications/:id/documents', (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed.' });
    }
    next();
  });
}, admissionController.uploadDocument);
router.get('/applications/:id/documents', admissionController.listApplicationDocuments);
router.get('/documents/:documentId/download', admissionController.downloadDocument);
router.patch('/documents/:documentId/verify', admissionController.verifyDocument);
router.patch('/documents/:documentId/reject', admissionController.rejectDocument);
router.patch('/documents/:documentId/request-correction', admissionController.requestDocumentCorrection);

// Students grouped by class (sidebar listing)
router.get('/students-by-class', admissionController.getStudentsByClass);
router.get('/classes/:classId/students', admissionController.getClassStudents);
router.put('/students/:studentId', admissionController.updateStudent);
router.delete('/students/:studentId', admissionController.deleteStudent);

// Parent search (for linking existing accounts)
router.get('/parents/search', admissionController.searchParents);

module.exports = router;
