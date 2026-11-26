const prisma = require('../config/prisma');
const { createRoleAuth } = require('./authMiddleware');

/**
 * Authentication Middleware for Student
 * Verifies JWT, checks STUDENT role, and attaches student_id
 */
const authenticateStudent = createRoleAuth('STUDENT', async (req, res) => {
  const student = await prisma.student.findUnique({
    where: { user_id: req.user.user_id },
    select: { student_id: true }
  });

  if (!student) {
    res.status(403).json({ error: 'Student profile not found' });
    return false;
  }

  req.studentId = student.student_id;
  return true;
});

module.exports = {
  authenticateStudent
};
