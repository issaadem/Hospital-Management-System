// Income Tax (Amendment) Proclamation 1395/2025 monthly brackets: [up to, rate, deduction].
const BRACKETS = [[2000, 0, 0], [4000, 0.15, 300], [7000, 0.2, 500], [10000, 0.25, 850], [14000, 0.3, 1350], [Infinity, 0.35, 2050]];
// Under Ethiopian tax law, mandatory employee pension (7% of basic salary) is NOT deductible before income tax.
const PENSION_BEFORE_TAX = false;
const round = (n: number) => Math.round(n * 100) / 100;

export function payslip(basic: number, allowance: number) {
  const gross = round(basic + allowance);
  const pension = round(basic * 0.07);
  const taxable = PENSION_BEFORE_TAX ? gross - pension : gross;
  const [, rate, deduction] = BRACKETS.find(([limit]) => taxable <= limit)!;
  const tax = round(taxable * rate - deduction);
  return { gross, tax, pension, employerPension: round(basic * 0.11), net: round(gross - tax - pension) };
}
