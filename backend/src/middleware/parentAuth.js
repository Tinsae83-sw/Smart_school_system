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

  return true;
});

/**
 * Router param handler for ':childId'. Express fills req.params only once a
 * route matches, so this check cannot live in parentAuth itself, which runs
 * for the whole router. A malformed ID is left to the route's own validation.
 */
function requireApprovedChild(req, res, next, value) {
  const childId = Number(value);
  if (Number.isInteger(childId) && !req.user.approved_student_ids.includes(childId)) {
    return res.status(403).json({
      error: 'You cannot view records for a child whose admission is not approved.'
    });
  }
  next();
}

module.exports = parentAuth;
module.exports.requireApprovedChild = requireApprovedChild;
