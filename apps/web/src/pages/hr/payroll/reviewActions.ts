import {
  payrollBankSchema,
  todayInVietnam,
  type EmployeeDto,
  type EmployeeInput,
  type PayrollMonthInputsInput,
} from '@careers/shared';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, type PayrollMonthDto } from '../../../api';
import { errorMessage } from '../parts';
import { inputOf } from '../timesheet/LeaveJobDialog';
import { parseNumberInput } from './monthInputsModel';
import { bankStartOf } from './profiles/profileModel';
import type { DateField, DateTask } from './reviewModel';

/**
 * What Rà soát saves in place: a date confirmed, a month input (% KPI, hours, a typed number given back), a block or
 * an email on the person, a bank account. Every save reads the month again, so the warning goes once it is fixed.
 */

const CONFIRMED: Readonly<Record<DateField, 'joinedOnConfirmed' | 'officialOnConfirmed' | 'leftOnConfirmed'>> = {
  joinedOn: 'joinedOnConfirmed',
  officialOn: 'officialOnConfirmed',
  leftOn: 'leftOnConfirmed',
};

/** Why "Đúng" cannot confirm this date: the person's date changed since the timesheet was closed. */
export function confirmBlockedReason(row: DateTask, person: EmployeeDto | undefined): string | null {
  if (!person) return 'Không tìm thấy người này ở Chấm công › Nhân viên. Bấm Sửa để xem.';
  if (person[row.field] !== row.iso) return 'Ngày ở Chấm công › Nhân viên đã khác ngày này. Bấm Sửa để xem.';
  return null;
}

export interface ConfirmSave {
  id: string;
  name: string;
  input: EmployeeInput;
}

/**
 * One save per person: their fields as they are, with each listed date marked "Đã kiểm tra, ngày này đúng". A date
 * that changed since is left for HR to look at.
 */
export function confirmSaves(rows: readonly DateTask[], people: readonly EmployeeDto[]): ConfirmSave[] {
  const ids = [...new Set(rows.map((r) => r.employeeId))];
  return ids.flatMap((id) => {
    const person = people.find((p) => p.id === id);
    const mine = rows.filter((r) => r.employeeId === id && confirmBlockedReason(r, person) === null);
    if (!person || mine.length === 0) return [];
    const flags = Object.fromEntries(mine.map((r) => [CONFIRMED[r.field], true]));
    return [{ id, name: mine[0]?.name ?? person.fullName, input: { ...inputOf(person), ...flags } }];
  });
}

export interface ConfirmResult {
  done: number;
  failed: string[];
}

const monthQuery = (month: PayrollMonthDto) => ['hr', 'payroll', 'month', month.year, month.month];

/** The month, the people and Hồ sơ lương read again after a save. */
const refresh = (qc: QueryClient, month: PayrollMonthDto) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['hr', 'employees'] }),
    qc.invalidateQueries({ queryKey: ['hr', 'timesheet'] }),
    qc.invalidateQueries({ queryKey: ['hr', 'payroll', 'profiles'] }),
    qc.invalidateQueries({ queryKey: monthQuery(month) }),
  ]);

/** Confirms dates in place, one person after another; the people refused are said by name. */
export function useConfirmDates(month: PayrollMonthDto) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ rows, people }: { rows: readonly DateTask[]; people: readonly EmployeeDto[] }) => {
      const saves = confirmSaves(rows, people);
      const failed: string[] = [];
      for (const save of saves) {
        try {
          await api.hrUpdateEmployee(save.id, save.input);
        } catch (error) {
          failed.push(`${save.name}: ${errorMessage(error)}`);
        }
      }
      return { done: saves.length - failed.length, failed } satisfies ConfirmResult;
    },
    onSettled: () => refresh(qc, month),
  });
}

type Parsed = { ok: true; value: number } | { ok: false; error: string };

/** "80" or "80,5" as % KPI; empty is not an answer here, the % is missing. */
export function kpiPatch(text: string): { ok: true; kpiPercent: number } | { ok: false; error: string } {
  if (!text.trim()) return { ok: false, error: 'Nhập % KPI, ví dụ 80.' };
  const parsed = parseNumberInput('kpiPercent', text);
  if (!parsed.ok) return parsed;
  const value = parsed.patch.kpiPercent;
  return typeof value === 'number' ? { ok: true, kpiPercent: value } : { ok: false, error: 'Nhập % KPI, ví dụ 80.' };
}

/** "8" or "7,5" weekday overtime hours; more than 0, in half hours (the server says so too). */
export function hoursOf(text: string): Parsed {
  const parsed = parseNumberInput('overtimeHours', text);
  const value = parsed.ok ? parsed.patch.overtimeHours : undefined;
  if (!parsed.ok) return parsed;
  if (typeof value !== 'number' || value <= 0) return { ok: false, error: 'Nhập số giờ, ví dụ 8 hoặc 7,5.' };
  return { ok: true, value };
}

/** One person's month inputs, saved as the grid's cells save them, then the month read again. */
export function useSaveInput(month: PayrollMonthDto) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ employeeId, input }: { employeeId: string; input: PayrollMonthInputsInput }) =>
      api.hrPayrollSaveInputs(month.monthKey, employeeId, input),
    onSuccess: () => refresh(qc, month),
  });
}

/** A field of the person in Chấm công › Nhân viên (block, payslip email); the other fields are sent as they are. */
export function useSaveEmployee(month: PayrollMonthDto) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ employeeId, change }: { employeeId: string; change: Partial<EmployeeInput> }) => {
      const people = await qc.fetchQuery({ queryKey: ['hr', 'employees'], queryFn: () => api.hrEmployees() });
      const person = people.find((p) => p.id === employeeId);
      if (!person) throw new Error('Không tìm thấy người này ở Chấm công › Nhân viên.');
      return api.hrUpdateEmployee(employeeId, { ...inputOf(person), ...change });
    },
    onSuccess: () => refresh(qc, month),
  });
}

/** The bank and the number checked as the server checks them; the number is never kept anywhere else. */
export function bankInputOf(bank: string, accountNumber: string) {
  const parsed = payrollBankSchema.pick({ bank: true, accountNumber: true }).safeParse({ bank, accountNumber });
  if (parsed.success) return { ok: true as const, value: parsed.data };
  return { ok: false as const, error: parsed.error.issues[0]?.message ?? 'Kiểm tra lại ngân hàng và số tài khoản.' };
}

/**
 * A first account added as Hồ sơ lương adds it: from the day the person joined (else their first level), so every
 * month has it; a later one from today.
 */
export function useAddBank(month: PayrollMonthDto) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      employeeId,
      bank,
      accountNumber,
    }: {
      employeeId: string;
      bank: string;
      accountNumber: string;
    }) => {
      const profile = await api.hrPayrollProfile(employeeId);
      const { changedOn } = bankStartOf(profile, todayInVietnam());
      return api.hrPayrollAddBank(employeeId, { bank, accountNumber, changedOn });
    },
    onSuccess: (_saved, { employeeId }) =>
      Promise.all([refresh(qc, month), qc.invalidateQueries({ queryKey: ['hr', 'payroll', 'profile', employeeId] })]),
  });
}
