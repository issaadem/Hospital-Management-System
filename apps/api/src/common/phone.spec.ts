import { normalizePhone } from './phone';

describe('Ethiopian phone normalization', () => {
  it('returns null for empty or blank inputs', () => {
    expect(normalizePhone(undefined)).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone('   ')).toBeNull();
  });

  it('normalizes local 09/07 numbers to +251 format', () => {
    expect(normalizePhone('0911234567')).toBe('+251911234567');
    expect(normalizePhone('0711 234 567')).toBe('+251711234567');
  });

  it('accepts existing +251 numbers', () => {
    expect(normalizePhone('+251911234567')).toBe('+251911234567');
  });

  it('rejects malformed numbers', () => {
    expect(() => normalizePhone('12345')).toThrow();
  });
});
