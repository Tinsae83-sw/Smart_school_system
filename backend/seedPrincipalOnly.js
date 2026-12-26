const bcrypt = require('bcrypt');
const prisma = require('./src/config/prisma');

async function main() {
  const password = 'Password123!';
  const password_hash = await bcrypt.hash(password, 10);

  const user = await prisma.user.upsert({
    where: { email: 'principal@school.edu' },
    update: {
      full_name: 'Abraham Tekle',
      first_name: 'Abraham',
      middle_name: 'Alemu',
      last_name: 'Tekle',
      phone_number: '+251911000010',
      password_hash,
      role: 'PRINCIPAL',
      is_active: true,
      preferred_language: 'en'
    },
    create: {
      full_name: 'Abraham Tekle',
      first_name: 'Abraham',
      middle_name: 'Alemu',
      last_name: 'Tekle',
      email: 'principal@school.edu',
      phone_number: '+251911000010',
      password_hash,
      role: 'PRINCIPAL',
      is_active: true,
      preferred_language: 'en'
    }
  });

  await prisma.principal.upsert({
    where: { employee_id: 'PRIN-001' },
    update: { user_id: user.user_id, appointment_date: new Date('2020-09-01') },
    create: {
      user_id: user.user_id,
      employee_id: 'PRIN-001',
      appointment_date: new Date('2020-09-01')
    }
  });

  console.log(`Principal seeded: ${user.email} (user_id=${user.user_id})`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
