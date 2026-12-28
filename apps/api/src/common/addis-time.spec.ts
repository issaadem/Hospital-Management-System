import { addisDateOf, dayRange, instantAt, isValidDate, weekdayOf } from './addis-time';

describe('Addis Ababa time helpers (UTC+3)', () => {
  it('validates YYYY-MM-DD dates strictly', () => {
    expect(isValidDate('2026-12-28')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('28-12-2026')).toBe(false);
  });

  it('converts UTC instants to Addis Ababa calendar day', () => {
    // 22:30 UTC on Dec 27 is 01:30 EAT on Dec 28
    expect(addisDateOf(new Date('2026-12-27T22:30:00.000Z'))).toBe('2026-12-28');
  });

  it('computes 24-hour day ranges aligned to UTC+3', () => {
    const r = dayRange('2026-12-28');
    expect(r.start.toISOString()).toBe('2026-12-27T21:00:00.000Z');
    expect(r.end.toISOString()).toBe('2026-12-28T21:00:00.000Z');
  });

  it('converts local Addis time and weekday accurately', () => {
    expect(instantAt('2026-12-28', '08:30').toISOString()).toBe('2026-12-28T05:30:00.000Z');
    expect(weekdayOf('2026-12-28')).toBe(1); // Monday
  });
});
