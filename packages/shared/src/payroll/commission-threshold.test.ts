import { describe, expect, it } from 'vitest';
import { KPI_K, PROFILE_K } from '../../test-fixtures/payroll-fixtures.js';
import {
  computeIncome,
  computeLine,
  contractTypeFor,
  explainLine,
  payrollConfigFor,
  payrollDates,
  PAYROLL_SETTINGS,
  roundDong,
  settingFor,
  type IncomeInput,
  type PayrollLineInput,
  type PaySegment,
  type SettingRow,
} from './index.js';

/**
 * Company rule of 30/11/2026: in Sales Engineering and Pre-Sale the KPI commission (20) is paid only when (19) reaches
 * the threshold, 60% by default; under it (20) is 0. Probation does not reduce it. HR changes the departments and the
 * threshold with `quy-tac.nguong-hoa-hong`.
 */

const NOVEMBER = payrollDates(2026, 11);
const KEY = 'quy-tac.nguong-hoa-hong';
const official = (days: number): PaySegment => ({ days, probation: false, amounts: PROFILE_K });
const probation = (days: number): PaySegment => ({ days, probation: true, amounts: PROFILE_K });

const rule = (value: { departments: string[]; threshold: number }): SettingRow => ({
  key: KEY,
  employeeId: null,
  from: '2026-11',
  value,
});

function bonusOf(input: Partial<IncomeInput>, rows: SettingRow[] = []): number {
  const config = payrollConfigFor(rows, 'nv', NOVEMBER);
  const full: IncomeInput = { norm: 22, segments: [official(22)], kpiAmount: KPI_K, block: 'KD', ...input };
  return roundDong(computeIncome(full, config).kpiBonus);
}

describe('the setting "Ngưỡng tính hoa hồng KPI"', () => {
  it('should default to Sales Engineering and Pre-Sale at 60%, from the owner decision of 30/11/2026', () => {
    // Act
    const resolved = settingFor([], KEY, null, '2026-11');

    // Assert
    expect(resolved.value).toEqual({ departments: ['Sales Engineering', 'Pre-Sale'], threshold: 0.6 });
    expect(resolved.isDefault).toBe(true);
    expect(resolved.source).toContain('30/11/2026');
    expect(PAYROLL_SETTINGS[KEY].label).toBe('Ngưỡng tính hoa hồng KPI');
  });

  it('should refuse a threshold above 100% or below 0', () => {
    // Arrange
    const { schema } = PAYROLL_SETTINGS[KEY];

    // Act / Assert
    expect(schema.safeParse({ departments: ['Pre-Sale'], threshold: 1.2 }).success).toBe(false);
    expect(schema.safeParse({ departments: ['Pre-Sale'], threshold: -0.1 }).success).toBe(false);
    expect(schema.safeParse({ departments: [], threshold: 0.5 }).success).toBe(true);
  });

  it('should be part of the versions a month used, for the approval snapshot', () => {
    // Act
    const config = payrollConfigFor([rule({ departments: ['Pre-Sale'], threshold: 0.7 })], 'nv', NOVEMBER);

    // Assert
    expect(config.rules.commissionThreshold).toEqual({ departments: ['Pre-Sale'], threshold: 0.7 });
    expect(config.used.find((r) => r.key === KEY)?.value).toEqual({ departments: ['Pre-Sale'], threshold: 0.7 });
  });
});

describe('KPI commission (20) under the threshold', () => {
  it('should pay nothing to Sales Engineering at 59,99%', () => {
    expect(bonusOf({ department: 'Sales Engineering', kpiPercent: 0.5999 })).toBe(0);
  });

  it('should pay in full at exactly 60%', () => {
    expect(bonusOf({ department: 'Sales Engineering', kpiPercent: 0.6 })).toBe(6_300_000);
  });

  it('should pay in full at 85% in Pre-Sale', () => {
    expect(bonusOf({ department: 'Pre-Sale', kpiPercent: 0.85 })).toBe(8_925_000);
  });

  it('should pay a probation person of the department 100% of KPI × %, not the 90% probation rate', () => {
    expect(bonusOf({ department: 'Pre-Sale', kpiPercent: 0.85, segments: [probation(22)] })).toBe(8_925_000);
  });

  it('should leave another department untouched at 40%', () => {
    expect(bonusOf({ department: 'Marketing', kpiPercent: 0.4 })).toBe(4_200_000);
  });

  it('should leave a person without a department untouched', () => {
    expect(bonusOf({ kpiPercent: 0.4 })).toBe(4_200_000);
  });

  it('should match the department whatever its case and spaces', () => {
    expect(bonusOf({ department: '  sales ENGINEERING ', kpiPercent: 0.44 })).toBe(0);
  });

  it('should pay 55% when HR lowered the threshold to 50%', () => {
    // Arrange
    const rows = [rule({ departments: ['Sales Engineering', 'Pre-Sale'], threshold: 0.5 })];

    // Act / Assert
    expect(bonusOf({ department: 'Sales Engineering', kpiPercent: 0.55 }, rows)).toBe(5_775_000);
    expect(bonusOf({ department: 'Sales Engineering', kpiPercent: 0.49 }, rows)).toBe(0);
  });

  it('should follow the department list HR set', () => {
    // Arrange
    const rows = [rule({ departments: ['Marketing'], threshold: 0.6 })];

    // Act / Assert
    expect(bonusOf({ department: 'Sales Engineering', kpiPercent: 0.44 }, rows)).toBe(4_620_000);
    expect(bonusOf({ department: 'Marketing', kpiPercent: 0.44 }, rows)).toBe(0);
  });
});

describe('the tooltip of (20)', () => {
  function explained(department: string, kpiPercent: number) {
    const contract = contractTypeFor([], 'khong-thoi-han', 'nv', NOVEMBER.monthKey);
    const input: PayrollLineInput = {
      employeeId: 'nv',
      income: { norm: 22, segments: [official(22)], kpiAmount: KPI_K, kpiPercent, block: 'KD', department },
      insurance: {
        month: { month: NOVEMBER.insuranceMonth, codes: {}, contracts: [], joinedOn: null, leftOn: null },
        zone: 'I',
        unionMember: false,
      },
      person: { contract, leftOn: null, dependants: 0, hasCommitment: false },
    };
    const config = payrollConfigFor([], 'nv', NOVEMBER);
    return explainLine(input, computeLine(input, config), config).cells.kpiBonus;
  }

  it('should say why (20) is 0 and link to the setting', () => {
    // Act
    const cell = explained('Sales Engineering', 0.44);

    // Assert
    expect(cell?.formula).toBe('KPI 10.500.000 × 44%: 44% chưa đạt ngưỡng 60% (Sales Engineering) → 0');
    expect(cell?.refs.map((r) => [r.key, r.area])).toEqual([[KEY, 'quy-tac']]);
  });

  it('should show the usual formula with the setting when the department reaches the threshold', () => {
    // Act
    const cell = explained('Pre-Sale', 0.6);

    // Assert
    expect(cell?.formula).toBe('KPI 10.500.000 × 60% = 6.300.000');
    expect(cell?.refs.map((r) => r.key)).toEqual([KEY]);
  });

  it('should keep the plain formula for a department outside the rule', () => {
    expect(explained('Marketing', 0.44)).toEqual({ formula: 'KPI 10.500.000 × 44% = 4.620.000', refs: [] });
  });
});
