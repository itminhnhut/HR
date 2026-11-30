import type { EmployeeDto, PayrollLineDto, PayrollMonthDto } from '@careers/shared';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { givePayrollRight } from '../test/payroll-flow.js';
import { createFlow, type Flow } from '../test/timesheet-flow.js';

/**
 * Ngưỡng tính hoa hồng KPI (company rule, chốt 30/11/2026): in Sales Engineering and Pre-Sale the KPI commission (20)
 * is paid only from 60% of (19); under it (20) is 0. The month reads the department frozen in the close. A made-up
 * company in November 2026 (26/10–25/11).
 */

let flow: Flow;

beforeAll(async () => {
  flow = await createFlow();
});

beforeEach(async () => {
  await flow.reset();
});

const KPI = 5_000_000;

async function hire(code: string, department: string): Promise<EmployeeDto> {
  const person = await flow.addPerson({
    code,
    fullName: `NV ${code}`,
    joinedOn: '2025-03-01',
    department,
    block: 'KD',
  });
  const level = {
    effectiveOn: '2025-03-01',
    contractTypeId: 'khong-thoi-han',
    kpiAmount: KPI,
    amounts: { luong: 15_000_000 },
  };
  await flow.payroll('POST', `/profiles/${person.id}/versions`, level, 201);
  return person;
}

async function closeNovember() {
  await flow.at('2026-11-26');
  await flow.close(2026, 11);
}

const typeKpi = (person: EmployeeDto, kpiPercent: number) =>
  flow.payroll('PUT', `/months/2026-11/lines/${person.id}/inputs`, { kpiPercent }, 200);

async function lineOf(person: EmployeeDto): Promise<PayrollLineDto> {
  const month = await flow.payroll<PayrollMonthDto>('GET', '/months/2026-11');
  const line = month.lines.find((l) => l.employeeId === person.id);
  if (!line) throw new Error(`${person.code} has no line`);
  return line;
}

describe('KPI commission threshold of a month (20)', () => {
  it('should pay 0 to a Sales Engineering person typed 44% and say why', async () => {
    // Arrange
    await givePayrollRight(flow);
    const person = await hire('NV41', 'Sales Engineering');
    await closeNovember();
    await typeKpi(person, 0.44);

    // Act
    const line = await lineOf(person);

    // Assert
    expect(line.cells.kpiPercent).toBe(0.44);
    expect(line.cells.kpiBonus).toBe(0);
    expect(line.explain.kpiBonus?.formula).toBe('KPI 5.000.000 × 44%: 44% chưa đạt ngưỡng 60% (Sales Engineering) → 0');
    expect(line.explain.kpiBonus?.refs.map((r) => [r.key, r.area])).toEqual([['quy-tac.nguong-hoa-hong', 'quy-tac']]);
  });

  it('should pay KPI × % in full at 60% and to another department under it', async () => {
    // Arrange
    await givePayrollRight(flow);
    const presale = await hire('NV42', 'Pre-Sale');
    const marketing = await hire('NV43', 'Marketing');
    await closeNovember();
    await typeKpi(presale, 0.6);
    await typeKpi(marketing, 0.44);

    // Act
    const [a, b] = [await lineOf(presale), await lineOf(marketing)];

    // Assert
    expect(a.cells.kpiBonus).toBe(3_000_000);
    expect(b.cells.kpiBonus).toBe(2_200_000);
  });

  it('should go by the department of the close when the person moves after it', async () => {
    // Arrange: closed in Sales Engineering, moved to Marketing afterwards
    await givePayrollRight(flow);
    const person = await hire('NV44', 'Sales Engineering');
    await closeNovember();
    await flow.updatePerson(person, { department: 'Marketing' });
    await typeKpi(person, 0.44);

    // Act
    const line = await lineOf(person);

    // Assert
    expect(line.cells.kpiBonus).toBe(0);
  });

  it('should pay under 60% once HR takes the department off the list', async () => {
    // Arrange
    await givePayrollRight(flow);
    const person = await hire('NV45', 'Sales Engineering');
    await closeNovember();
    await typeKpi(person, 0.44);
    const value = { departments: ['Pre-Sale'], threshold: 0.6 };
    await flow.payroll('POST', '/settings', { key: 'quy-tac.nguong-hoa-hong', from: '2026-11', value }, 201);

    // Act
    const line = await lineOf(person);

    // Assert
    expect(line.cells.kpiBonus).toBe(2_200_000);
  });
});
