const prisma = require('../config/prisma');
const { createRoleAuth } = require('./authMiddleware');

/**
 * PTSA Representative Authentication Middleware
 * Verifies JWT, checks PTSA_REPRESENTATIVE role, and attaches ptsaRepId
 */
const authenticatePTSA = createRoleAuth('PTSA_REPRESENTATIVE', async (req) => {
  const rep = await prisma.pTSARepresentative.findUnique({
    where: { user_id: req.user.user_id },
    select: { ptsa_rep_id: true }
  });

  if (rep) {
    req.ptsaRepId = rep.ptsa_rep_id;
  }
  return true;
});

module.exports = { authenticatePTSA };
