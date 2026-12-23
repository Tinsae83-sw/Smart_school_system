const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');

async function getParentId(req) {
  return req.user.parent_id;
}

module.exports = { prisma, logError, getParentId };
