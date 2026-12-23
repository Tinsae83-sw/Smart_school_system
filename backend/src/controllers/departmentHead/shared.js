const prisma = require('../../config/prisma');

// Helper function to get department head ID (with or without authentication)
async function getDepartmentHeadId(req) {
  // If authenticated, use the authenticated department head ID
  if (req.user?.user_id) {
    return req.user.user_id;
  }

  // For development without authentication, use the first department head with a department assigned
  const deptHead = await prisma.departmentHead.findFirst({
    where: {
      department: { not: null }
    }
  });

  if (!deptHead) {
    throw new Error('No department head with assigned department found in database');
  }

  return deptHead.user_id;
}

module.exports = { getDepartmentHeadId };
