import type { PayrollMonthInputsInput, ReviewItem } from '@careers/shared';

/**
 * What Rà soát lets HR fix right where the warning is, on a draft month: a number to type, an account or an email to
 * add, a block to pick, or a typed number to give back to the web. Dates and % KPI have their own tables.
 */
export type ReviewEdit =
  | { kind: 'hours' }
  | { kind: 'bank' }
  | { kind: 'email' }
  | { kind: 'block' }
  /** One click puts the computed number back: the same save the grid's "Về số tính" makes. */
  | { kind: 'reset'; label: string; input: PayrollMonthInputsInput }
  /** One click takes the typed Truy lĩnh / truy thu of `origin` ("YYYY-MM") off the person's month. */
  | { kind: 'dropRetro'; label: string; origin: string };

const computedOf = (message: string, pattern: RegExp) => pattern.exec(message)?.[1] ?? '';

function overrideReset(item: ReviewItem): ReviewEdit | null {
  const computed = computedOf(item.message, /khác số tính (\S+)$/);
  const label = `Dùng số web tính (${computed})`;
  if (item.cell === 'kpiPercent') return { kind: 'reset', label, input: { kpiPercent: null } };
  if (item.cell === 'overtimePay') return { kind: 'reset', label, input: { restDays: null } };
  return null;
}

function dropRetro(item: ReviewItem): ReviewEdit | null {
  const found = /từ T(\d{1,2})\/(\d{4})/.exec(item.message);
  if (!found) return null;
  const origin = `${found[2]}-${String(found[1]).padStart(2, '0')}`;
  return { kind: 'dropRetro', label: 'Bỏ khoản gõ tay', origin };
}

/** The fix in place for one person's warning; null when it is fixed elsewhere (the link). */
export function editOf(item: ReviewItem): ReviewEdit | null {
  if (!item.employeeId) return null;
  switch (item.code) {
    case 'overtime-without-hours':
      return { kind: 'hours' };
    case 'missing-bank-account':
      return { kind: 'bank' };
    case 'missing-payslip-email':
      return { kind: 'email' };
    case 'missing-block':
      return { kind: 'block' };
    case 'override-differs':
      return overrideReset(item);
    case 'leave-payout-typed': {
      const computed = computedOf(item.message, /số tính ([\d.]+)/);
      return { kind: 'reset', label: `Dùng số web tính (${computed}đ)`, input: { leavePayout: null } };
    }
    case 'retro-typed-stale':
      return dropRetro(item);
    default:
      return null;
  }
}
