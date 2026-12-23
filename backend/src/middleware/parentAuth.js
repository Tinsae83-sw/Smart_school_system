const prisma = require('../config/prisma');
const { createRoleAuth } = require('./authMiddleware');

/**
 * Authentication Middleware for Parent
 * Verifies JWT, checks PARENT role, and attaches parent_id
 */
const parentAuth = createRoleAuth('PARENT', async (req, res) => {
  const parent = await prisma.parent.findUnique({
    where: { user_id: req.user.user_id },
    select: {
      parent_id: true,
      student_parents: {
        select: {
          student_id: true,
          student: {
            select: {
              user_id: true,
              admission_application: { select: { status: true } }
            }
          }
        }
      }
    }
  });

  if (!parent) {
    res.status(403).json({ error: 'Parent profile not found' });
    return false;
  }

  req.user.parent_id = parent.parent_id;
  req.user.approved_student_ids = parent.student_parents
    .filter(relation => relation.student?.admission_application?.status === 'ACTIVE')
    .map(relation => relation.student_id);

  const requestedChildId = req.params?.childId
    ? Number(req.params.childId)
    : null;
  if (requestedChildId &&
      !req.user.approved_student_ids.includes(requestedChildId)) {
    res.status(403).json({
      error: 'You cannot view records for a child whose admission is not approved.'
    });
    return false;
  }
  return true;
});

module.exports = parentAuth;
