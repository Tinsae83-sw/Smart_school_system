const prisma = require('../config/prisma');
const { authenticate } = require('./authMiddleware');
const { logError } = require('../utils/safeLog');

/**
 * Authentication Middleware for Parent
 * Verifies JWT, allows primary PARENT role OR any staff user who has a
 * linked Parent profile (dual staff/parent case), and attaches parent_id.
 * Single-role users without a Parent profile are rejected with 403.
 */
function parentAuth(req, res, next) {
  return authenticate(req, res, async () => {
    try {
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
        if (req.user.role !== 'PARENT') {
          return res.status(403).json({
            error: 'Access denied. Required roles: PARENT'
          });
        }
        return res.status(403).json({ error: 'Parent profile not found' });
      }

      if (req.user.role === 'STUDENT') {
        return res.status(403).json({
          error: 'Access denied. Required roles: PARENT'
        });
      }

      req.user.parent_id = parent.parent_id;
      req.user.is_dual_role_parent = req.user.role !== 'PARENT';
      req.user.approved_student_ids = parent.student_parents
        .filter(relation => relation.student?.admission_application?.status === 'ACTIVE')
        .map(relation => relation.student_id);

      const requestedChildId = req.params?.childId
        ? Number(req.params.childId)
        : null;
      if (requestedChildId &&
          !req.user.approved_student_ids.includes(requestedChildId)) {
        return res.status(403).json({
          error: 'You cannot view records for a child whose admission is not approved.'
        });
      }
      return next();
    } catch (error) {
      logError('Parent profile authentication error:', error);
      return res.status(500).json({ error: 'Authentication failed' });
    }
  });
}

module.exports = parentAuth;
