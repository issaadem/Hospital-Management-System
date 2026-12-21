import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  await prisma.branch.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: { code: 'MAIN', name: 'Main Hospital', nameAm: 'ዋና ሆስፒታል', city: 'Addis Ababa' },
  });
  await prisma.branch.upsert({
    where: { code: 'BOLE' },
    update: {},
    create: { code: 'BOLE', name: 'Bole Clinic', nameAm: 'ቦሌ ክሊኒክ', city: 'Addis Ababa' },
  });
  console.log('Demo branches ready (fake data only).');

  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log('SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set, skipping the super admin.');
    return;
  }
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    console.log('Super admin already exists, leaving it unchanged.');
    return;
  }
  await prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 12),
      fullName: 'System Administrator',
      fullNameAm: 'የስርዓት አስተዳዳሪ',
      role: Role.SUPER_ADMIN,
    },
  });
  console.log(`Super admin created: ${email}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });