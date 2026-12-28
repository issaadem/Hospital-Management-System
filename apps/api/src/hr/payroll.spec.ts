import { payslip } from './payroll';

describe('Ethiopian payroll calculation (Proclamation 1395/2025)', () => {
  it('applies 0% tax up to 2,000 ETB', () => {
    const r = payslip(2000, 0);
    expect(r.gross).toBe(2000);
    expect(r.tax).toBe(0);
    expect(r.pension).toBe(140);
    expect(r.employerPension).toBe(220);
    expect(r.net).toBe(1860);
  });

  it('applies 15% bracket between 2,001 and 4,000 ETB', () => {
    const r = payslip(3000, 0);
    expect(r.tax).toBe(150); // 3000 * 0.15 - 300
    expect(r.pension).toBe(210);
    expect(r.net).toBe(2640);
  });

  it('calculates 10,000 ETB salary accurately with pension after tax', () => {
    const r = payslip(10000, 0);
    expect(r.gross).toBe(10000);
    expect(r.tax).toBe(1650); // 10000 * 0.25 - 850
    expect(r.pension).toBe(700);
    expect(r.employerPension).toBe(1100);
    expect(r.net).toBe(7650);
  });

  it('includes taxable allowance in tax base but computes pension on basic only', () => {
    const r = payslip(12000, 4000);
    expect(r.gross).toBe(16000);
    expect(r.tax).toBe(3550); // 16000 * 0.35 - 2050
    expect(r.pension).toBe(840); // 7% of 12000
    expect(r.employerPension).toBe(1320); // 11% of 12000
    expect(r.net).toBe(11610);
  });
});
