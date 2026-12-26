import { BadRequestException } from '@nestjs/common';

export function normalizePhone(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('251')) digits = digits.slice(3);
  digits = digits.replace(/^0+/, '');
  if (!/^[1-9]\d{8}$/.test(digits)) throw new BadRequestException('Phone number is not a valid Ethiopian number.');
  return `+251${digits}`;
}