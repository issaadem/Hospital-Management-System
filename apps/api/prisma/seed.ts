import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function ensureUser(email: string, password: string, fullName: string, role: Role, branchId: string | null, fullNameAm?: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;
  return prisma.user.create({
    data: { email, passwordHash: await bcrypt.hash(password, 12), fullName, fullNameAm: fullNameAm ?? null, role, branchId },
  });
}

async function main() {
  const main = await prisma.branch.upsert({
    where: { code: 'MAIN' }, update: {},
    create: { code: 'MAIN', name: 'Main Hospital', nameAm: 'ዋና ሆስፒታል', city: 'Addis Ababa' },
  });
  await prisma.branch.upsert({
    where: { code: 'BOLE' }, update: {},
    create: { code: 'BOLE', name: 'Bole Clinic', nameAm: 'ቦሌ ክሊኒክ', city: 'Addis Ababa' },
  });
  const services = [
    { code: 'CONSULT-GEN', name: 'General consultation', nameAm: 'አጠቃላይ ምርመራ', category: 'CONSULTATION', price: 300 },
    { code: 'CONSULT-SPEC', name: 'Specialist consultation', nameAm: 'የስፔሻሊስት ምርመራ', category: 'CONSULTATION', price: 600 },
    { code: 'LAB-CBC', name: 'Complete blood count', nameAm: 'የተሟላ የደም ምርመራ', category: 'LAB', price: 250 },
    { code: 'PROC-DRESS', name: 'Wound dressing', nameAm: 'የቁስል ማሰር', category: 'PROCEDURE', price: 150 },
  ];
  for (const s of services) await prisma.serviceItem.upsert({ where: { code: s.code }, update: {}, create: s });
  console.log('Demo branches and service prices ready (fake data only).');

  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    await ensureUser(adminEmail, adminPassword, 'System Administrator', Role.SUPER_ADMIN, null, 'የስርዓት አስተዳዳሪ');
    console.log(`Super admin ready: ${adminEmail}`);
  }
  const demoPassword = process.env.DEMO_STAFF_PASSWORD;
  if (!demoPassword) {
    console.log('DEMO_STAFF_PASSWORD not set, skipping demo staff.');
    return;
  }
  await ensureUser('reception@example.com', demoPassword, 'Demo Receptionist', Role.RECEPTIONIST, main.id);
  await ensureUser('nurse@example.com', demoPassword, 'Demo Nurse', Role.NURSE, main.id);
  await ensureUser('accountant@example.com', demoPassword, 'Demo Accountant', Role.ACCOUNTANT, main.id);
  const doctorUser = await ensureUser('doctor@example.com', demoPassword, 'Dr. Demo Doctor', Role.DOCTOR, main.id);
  const profile = await prisma.doctorProfile.upsert({
    where: { userId: doctorUser.id }, update: {},
    create: { userId: doctorUser.id, branchId: main.id, specialty: 'General Medicine', consultationFee: 300, slotMinutes: 20 },
  });
  if ((await prisma.doctorSchedule.count({ where: { doctorId: profile.id } })) === 0) {
    const data: { doctorId: string; weekday: number; startTime: string; endTime: string }[] = [];
    for (let weekday = 1; weekday <= 6; weekday++) {
      data.push({ doctorId: profile.id, weekday, startTime: '08:00', endTime: '12:00' });
      data.push({ doctorId: profile.id, weekday, startTime: '14:00', endTime: '17:00' });
    }
    await prisma.doctorSchedule.createMany({ data });
  }
  console.log('Demo staff ready (fake accounts).');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });