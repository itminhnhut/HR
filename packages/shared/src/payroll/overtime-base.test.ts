import { describe, expect, it } from 'vitest';
import { computeLine, contractTypeFor, payrollConfigFor, payrollDates, type PayrollLineInput } from './index.js';

/**
 * (25) is paid on the hourly rate of the time pay and the position allowance only: HR's November file
 * `(I+J)/công chuẩn/8 × (giờ × 150% + ngày nghỉ × 8 × 200% + ngày lễ × 8 × 300%)`, and NĐ 145/2020 Đ.55 k1 a, which
 * leaves out support not tied to the job (meal, fuel and phone, clothing, housing, attendance).
 */

const MONTH = payrollDates(2026, 11);
const SETTINGS = [{ key: 'quy-tac.thang-dau', employeeId: null, from: '2026-10', value: '2026-10' }];
const AMOUNTS = {
  luong: 6_000_000,
  'trach-nhiem': 1_000_000,
  com: 1_200_000,
  'xang-dt': 3_000_000,
  'trang-phuc': 400_000,
  'nha-o': 2_530_000,
  'chuyen-can': 1_200_000,
};

function lineWith(overtime: { weekdayHours: number; restDays: number; holidayDays: number }, probation = false) {
  const kind = contractTypeFor([], probation ? 'thu-viec' : 'khong-thoi-han', 'nv', MONTH.monthKey);
  const input: PayrollLineInput = {
    employeeId: 'nv',
    income: { norm: 25, segments: [{ days: 25, probation, amounts: AMOUNTS }], kpiAmount: 0, block: 'BO', overtime },
    insurance: {
      month: {
        month: MONTH.insuranceMonth,
        codes: {},
        contracts: [{ from: '2020-01-01', insured: kind.insured }],
        joinedOn: null,
        leftOn: null,
      },
      zone: 'I',
      unionMember: false,
    },
    person: { contract: kind, leftOn: null, dependants: 0, hasCommitment: probation },
  };
  return computeLine(input, payrollConfigFor(SETTINGS, 'nv', MONTH));
}

describe('overtime pay (25)', () => {
  it('should pay weekday hours on the time pay and position allowance only', () => {
    // Act
    const line = lineWith({ weekdayHours: 10, restDays: 0, holidayDays: 0 });

    // Assert: 7.000.000 ÷ 25 ÷ 8 × 10 × 150%
    expect(line.cells.overtimePay).toBe(525_000);
  });

  it('should pay a rest day at 200% and a holiday at 300% of that same daily rate', () => {
    // Act
    const line = lineWith({ weekdayHours: 0, restDays: 1, holidayDays: 1 });

    // Assert: 7.000.000 ÷ 25 × (200% + 300%)
    expect(line.cells.overtimePay).toBe(1_400_000);
  });

  it('should take 90% of that rate on probation, as the file does', () => {
    // Act
    const line = lineWith({ weekdayHours: 10, restDays: 1, holidayDays: 0 }, true);

    // Assert: 7.000.000 × 90% ÷ 25 ÷ 8 × (10 × 150% + 8 × 200%)
    expect(line.cells.overtimePay).toBe(976_500);
  });
});
