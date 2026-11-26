const prisma = require('../config/prisma');
const { createRoleAuth } = require('./authMiddleware');

/**
 * Authentication Middleware for Teacher
 * Verifies JWT, checks TEACHER role, and attaches teacher_id
 */
const authenticateTeacher = createRoleAuth('TEACHER', async (req, res) => {
  const teacher = await prisma.teacher.findUnique({
    where: { user_id: req.user.user_id },
    select: { teacher_id: true }
  });

  if (!teacher) {
    res.status(403).json({ error: 'Teacher record not found' });
    return false;
  }

  req.teacherId = teacher.teacher_id;
  return true;
});

module.exports = {
  authenticateTeacher
};
