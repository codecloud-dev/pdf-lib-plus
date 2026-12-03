import { numberToString } from 'src/utils/numbers';

describe('numberToString', () => {
  it('keeps ordinary decimals and integers', () => {
    expect(numberToString(0)).toBe('0');
    expect(numberToString(21)).toBe('21');
    expect(numberToString(-43)).toBe('-43');
    expect(numberToString(0.5)).toBe('0.5');
  });

  it('expands small exponents without floating-point artifacts', () => {
    // 1e-7 used to become 0.00000009999999999999999 via num *= 10**e.
    expect(numberToString(1e-7)).toBe('0.0000001');
    expect(numberToString(-1e-7)).toBe('-0.0000001');
    expect(numberToString(1e-6)).toBe('0.000001');
  });

  it('expands large exponents without scientific notation', () => {
    expect(numberToString(1e21)).toBe('1000000000000000000000');
  });
});
