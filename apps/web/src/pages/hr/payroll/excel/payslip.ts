import { roundDong } from '@careers/shared';
import { dayText, monthKeyText, versionText } from './format';
import { orderedRows } from './rows';
import type { PayrollAdjustment, PayrollCash, PayrollExportLine, PayrollExportMonth, PayrollExportRow } from './types';

export { payslipFileName } from './format';

/**
 * One person's payslip (spec 11.7, BLLĐ Đ.95 k3): days, overtime, income, deductions and net pay, read from the
 * month's own version, the account cut to its last four digits, a draft marked NHÁP. No signature block (Q4).
 */

export type PayslipFormat = 'money' | 'days' | 'hours' | 'percent';

export interface PayslipLine {
  label: string;
  /** The monthly level of a component, beside what was paid of it. */
  base?: number | null;
  /** Null: the month does not say what was paid of this line; the cell stays empty. */
  amount: number | null;
  format: PayslipFormat;
  /** "of which" lines under another line. */
  isDetail?: boolean;
  isTotal?: boolean;
}

export interface PayslipSection {
  title: string;
  lines: PayslipLine[];
}

export interface Payslip {
  employeeId: string;
  code: string;
  name: string;
  monthLabel: string;
  title: string;
  isDraft: boolean;
  stamp: string;
  /** L-F20: "Thay phiếu bản lần 1". */
  replaces: string | null;
  info: [label: string, value: string][];
  sections: PayslipSection[];
  netPay: number;
  /** Null when the month carries no bank details: no transfer line. */
  bank: string | null;
  /** HR's own note of the person this month; empty when HR wrote none (no automatic note on the payslip). */
  notes: string[];
}

const moneyLine = (label: string, amount: number, extra: Partial<PayslipLine> = {}): PayslipLine => ({
  label,
  amount,
  format: 'money',
  ...extra,
});

function daysSection(line: PayrollExportLine, norm: number): PayslipSection {
  return {
    title: 'Ngày công',
    lines: [
      { label: 'Công chuẩn', amount: norm, format: 'days' },
      { label: 'Ngày công hưởng lương', amount: line.cells.paidDays, format: 'days' },
      moneyLine('Lương 1 ngày', line.cells.dailyRate),
      { label: '% đánh giá KPI', amount: line.cells.kpiPercent, format: 'percent' },
    ],
  };
}

function overtimeSection(line: PayrollExportLine): PayslipSection {
  const { weekdayHours, restDays, holidayDays } = line.overtime;
  return {
    title: 'Làm thêm',
    lines: [
      { label: 'Giờ làm thêm ngày thường', amount: weekdayHours, format: 'hours' },
      { label: 'Công làm thêm ngày nghỉ', amount: restDays, format: 'days' },
      { label: 'Công làm thêm ngày lễ', amount: holidayDays, format: 'days' },
    ],
  };
}

function incomeSection(row: PayrollExportRow): PayslipSection {
  const { line, person, adjustments = [] } = row;
  const leave = roundDong(line.income.leavePayout);
  // A component the person has no level of stays off the payslip.
  const components = line.income.componentPaid
    .filter((c) => c.amount !== 0 || (c.paid !== null && roundDong(c.paid) !== 0))
    .map((c) => ({
      ...moneyLine(c.component.name, 0, { base: c.amount }),
      amount: c.paid === null ? null : roundDong(c.paid),
    }));
  const details = [
    ...(leave > 0 ? [moneyLine('Tiền phép chưa nghỉ', leave, { isDetail: true })] : []),
    ...adjustments.map((a) =>
      moneyLine(`${a.amount < 0 ? 'Truy thu' : 'Truy lĩnh'} ${monthKeyText(a.originMonth)} · ${a.reason}`, a.amount, {
        isDetail: true,
      }),
    ),
  ];
  return {
    title: 'Thu nhập',
    lines: [
      ...components,
      moneyLine('Thưởng hiệu suất', line.cells.kpiBonus, { base: person.kpiAmount }),
      moneyLine('Thu nhập khác', line.cells.otherIncome),
      ...details,
      moneyLine('Tiền làm thêm', line.cells.overtimePay),
      moneyLine('Tổng thu nhập', line.cells.income, { isTotal: true }),
    ],
  };
}

const TAX_LABEL: Record<NonNullable<PayrollExportLine['tax']['method']>, string> = {
  progressive: 'Thuế TNCN (lũy tiến)',
  flat10: 'Thuế TNCN (khấu trừ 10%)',
  none: 'Thuế TNCN (có cam kết, không khấu trừ)',
};

function deductionSection(line: PayrollExportLine): PayslipSection {
  const c = line.cells;
  return {
    title: 'Khấu trừ',
    lines: [
      moneyLine('Lương đóng BH', c.socialBase, { isDetail: true }),
      moneyLine('BHXH', c.social),
      moneyLine('BHYT', c.health),
      moneyLine('BHTN', c.unemployment),
      moneyLine('Đoàn phí công đoàn', c.unionFee),
      moneyLine(line.tax.method ? TAX_LABEL[line.tax.method] : 'Thuế TNCN', c.tax),
      moneyLine('Tổng khấu trừ', c.totalDeductions, { isTotal: true }),
    ],
  };
}

/**
 * (32) for the employee: "Hỗ trợ" with the insurance the company pays for them, "Công ty thu hộ" the refund less the
 * advance. Together they are (32), so the slip still adds up to net pay. The payroll grid keeps its own (32) columns.
 */
function cashSection(line: PayrollExportLine, cash: PayrollCash | undefined): PayslipSection {
  const lines = cash
    ? [
        moneyLine('Hỗ trợ', cash.support + (line.insurancePaid?.amount ?? 0)),
        moneyLine('Công ty thu hộ', cash.refund - cash.advance),
      ]
    : [moneyLine('Hỗ trợ / Công ty thu hộ', line.cells.cash)];
  return { title: 'Khoản khác (32)', lines };
}

/** Truy lĩnh / truy thu of earlier months paid with this one: named, so a net pay that moved explains itself. */
function retroSection(retro: readonly PayrollAdjustment[]): PayslipSection[] {
  if (retro.length === 0) return [];
  const lines = retro.map((a) =>
    moneyLine(`${a.amount < 0 ? 'Truy thu' : 'Truy lĩnh'} ${monthKeyText(a.originMonth)} · ${a.reason}`, a.amount),
  );
  return [{ title: 'Truy lĩnh / truy thu (đã tính trong Thực nhận)', lines }];
}

const lastFour = (account: string | null) => (account ? `****${account.replace(/\s/g, '').slice(-4)}` : 'Chưa có STK');

/** What a payslip reads of its month: no configuration, so the month on screen can make one too. */
export type PayslipMonth = Pick<PayrollExportMonth, 'dates' | 'stamp' | 'norms' | 'isBankUnknown'>;

function headOf(month: PayslipMonth) {
  const { dates, stamp } = month;
  const round = stamp.kind === 'approved' ? stamp.round : 0;
  return {
    monthLabel: `T${dates.month}/${dates.year}`,
    title: `PHIẾU LƯƠNG THÁNG ${dates.month}/${dates.year}`,
    isDraft: stamp.kind === 'draft',
    stamp: versionText(stamp),
    replaces: round > 1 ? `Thay phiếu bản lần ${round - 1}` : null,
  };
}

export function payslipOf(month: PayslipMonth, row: PayrollExportRow): Payslip {
  const { person, line } = row;
  const norm = month.norms.find((n) => n.region === person.region)?.norm ?? 0;
  const { period } = month.dates;
  return {
    ...headOf(month),
    employeeId: person.employeeId,
    code: person.code,
    name: person.name,
    info: [
      ['Mã NV', person.code],
      ['Họ và tên', person.name],
      ...(person.title === null ? [] : [['Chức danh', person.title] satisfies [string, string]]),
      ['Bộ phận', person.block ?? ''],
      ['Khu vực', person.region],
      ['Loại hợp đồng', person.contractName],
      ['Kỳ công', `${dayText(period.from)}–${dayText(period.to)}`],
    ],
    sections: [
      daysSection(line, norm),
      overtimeSection(line),
      incomeSection(row),
      deductionSection(line),
      cashSection(line, row.cash),
      ...retroSection(row.retro ?? []),
    ],
    netPay: line.cells.netPay,
    bank: month.isBankUnknown ? null : `${person.bankName ?? 'Chưa có ngân hàng'} · ${lastFour(person.bankAccount)}`,
    // HR's own note only; the automatic insurance note stays in (52) of the payroll file.
    notes: person.note?.trim() ? [person.note.trim()] : [],
  };
}

/** The payslips of the chosen people (all when none is given), in the month's row order (D13). */
export function payslipsOf(month: PayrollExportMonth, employeeIds?: readonly string[]): Payslip[] {
  const chosen = employeeIds ? new Set(employeeIds) : null;
  return orderedRows(month)
    .filter((r) => !chosen || chosen.has(r.person.employeeId))
    .map((r) => payslipOf(month, r));
}
