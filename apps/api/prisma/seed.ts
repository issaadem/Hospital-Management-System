import { PrismaClient } from '@prisma/client';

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
  console.log('Seeded demo branches (fake data only).');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });