const prisma = require('./config/prisma');
const { seedRolePermissions } = require('./utils/permissions');

async function main() {
  const result = await seedRolePermissions(prisma);
  console.log(`Seeded ${result.count} role permission grants.`);
}

main()
  .catch((error) => {
    console.error('Unable to seed role permissions:', error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
