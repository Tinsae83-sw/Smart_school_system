const prisma = require('./config/prisma');
const { setSetting } = require('./utils/systemSettings');

async function main() {
  const policy = await require('./utils/systemSettings').getSetting('otp_policy');
  await setSetting('otp_policy', { ...policy, enabled: false }, null, prisma);
  console.log('OTP has been disabled.');
}

main()
  .catch((error) => {
    console.error('Unable to disable OTP:', error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
