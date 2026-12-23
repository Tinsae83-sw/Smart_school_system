
// ============================================================
// STUDENT CONTROLLER
// ============================================================

// Helper function to get student ID (requires authentication)
async function getStudentId(req) {
  // Must be authenticated - use the authenticated student ID
  if (req.studentId) {
    return req.studentId;
  }
  
  // No authentication - throw error
  throw new Error('Authentication required. No student ID found in request.');
}

module.exports = { getStudentId };
