import { PrismaService } from '../prisma/prisma.service';
import { dayRange, instantAt, weekdayOf } from './addis-time';

const pad = (n: number) => String(n).padStart(2, '0');

export async function freeSlotsFor(
  prisma: PrismaService,
  doctor: { id: string; slotMinutes: number },
  date: string,
): Promise<Date[]> {
  if (await prisma.doctorLeave.findUnique({ where: { doctorId_date: { doctorId: doctor.id, date } } })) return [];
  const schedules = await prisma.doctorSchedule.findMany({ where: { doctorId: doctor.id, weekday: weekdayOf(date) } });
  const { start, end } = dayRange(date);
  const booked = await prisma.appointment.findMany({
    where: { doctorId: doctor.id, slotKey: { not: null }, scheduledAt: { gte: start, lt: end } },
    select: { scheduledAt: true },
  });
  const taken = new Set(booked.map((b) => b.scheduledAt.getTime()));
  const now = Date.now();
  const seen = new Set<number>();
  const out: Date[] = [];
  for (const s of schedules) {
    const [sh, sm] = s.startTime.split(':').map(Number);
    const [eh, em] = s.endTime.split(':').map(Number);
    for (let t = sh * 60 + sm; t + doctor.slotMinutes <= eh * 60 + em; t += doctor.slotMinutes) {
      const at = instantAt(date, `${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
      const time = at.getTime();
      if (time > now && !taken.has(time) && !seen.has(time)) {
        seen.add(time);
        out.push(at);
      }
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}