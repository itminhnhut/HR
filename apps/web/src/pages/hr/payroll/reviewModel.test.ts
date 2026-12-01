import type { ReviewItem } from '@careers/shared';
import { describe, expect, it } from 'vitest';
import type { ReviewEdit } from './reviewEdits';
import { reviewSections, reviewTarget, type ReviewTask } from './reviewModel';
import { BACK, CONTEXT, sample, SAMPLES } from './reviewTestData';

/**
 * Every kind of warning is either fixed right in Rà soát or opens exactly the place that fixes it (drawer, part,
 * cell, setting), always with the way back to Rà soát.
 */

type Action = 'confirm' | 'kpi' | ReviewEdit['kind'] | 'link';

const ROW = '/hr/luong?ky=2026-11&nv=nv-a';
const cell = (name: string) => `${ROW}&tinh=${name}&nguoi=nv-a&${BACK}`;
const profile = (part: string) => `/hr/luong?ky=2026-11&hs=nv-a&phan=${part}&${BACK}`;
const PERSON_FORM = `/hr/cham-cong/nhan-vien?nv=nv-a&${BACK}`;
const SHEET = `/hr/cham-cong?ky=2026-11&nv=nv-a&${BACK}`;
const CONFIG = '/hr/luong/cau-hinh?ky=2026-11&muc=';

/** code → what HR does in Rà soát and the exact link it shows. */
const EXPECTED: Record<string, [Action, string]> = {
  'unconfirmed-date': ['confirm', PERSON_FORM],
  'kpi-missing': ['kpi', cell('kpiPercent')],
  'overtime-without-hours': ['hours', cell('overtimePay')],
  'missing-bank-account': ['bank', profile('ngan-hang')],
  'missing-payslip-email': ['email', PERSON_FORM],
  'missing-block': ['block', PERSON_FORM],
  'override-differs': ['reset', cell('kpiPercent')],
  'leave-payout-typed': ['reset', `${ROW}&${BACK}`],
  'retro-typed-stale': ['dropRetro', `${ROW}&${BACK}#truy-linh`],
  'missing-profile': ['link', profile('muc')],
  'profile-gap': ['link', profile('muc')],
  'missing-contract': ['link', profile('muc')],
  'unknown-contract': ['link', profile('muc')],
  'default-official-contract': ['link', profile('muc')],
  'probation-too-long': ['link', profile('muc')],
  'below-zone-minimum': ['link', profile('muc')],
  'insurance-floor': ['link', profile('muc')],
  'commitment-expired': ['link', profile('cam-ket')],
  'commitment-exceeds': ['link', profile('cam-ket')],
  'probation-no-commitment': ['link', profile('cam-ket')],
  'insurance-paid-untaxed': ['link', profile('dinh-ky')],
  'negative-net': ['link', cell('netPay')],
  'change-over-10': ['link', cell('netPay')],
  'clothing-cap': ['link', cell('exempt')],
  'leave-left': ['link', `${ROW}&${BACK}`],
  'overtime-limit': ['link', cell('overtimePay')],
  'unlawful-override': ['link', cell('socialBase')],
  'insurance-provisional': ['link', cell('socialBase')],
  'retro-typed': ['link', `${ROW}&${BACK}#truy-linh`],
  'leave-overdrawn': ['link', SHEET],
  'paid-days-over-norm': ['link', SHEET],
  'paid-days-override': ['link', SHEET],
  'sunday-makeup': ['link', SHEET],
  'overtime-base': ['link', `${CONFIG}khoan-luong&khoa=khoan.luong.vao-lam-them&${BACK}`],
  'closing-unconfirmed': ['link', `/hr/cham-cong?ky=2026-11&${BACK}`],
  'checklist-pending': ['link', `/hr/luong/ho-so?ky=2026-11&${BACK}`],
  'union-fund-off': ['link', `${CONFIG}bao-hiem&khoa=tuy-chon.d03&${BACK}`],
  'contract-commitment': ['link', `${CONFIG}loai-hd&${BACK}`],
  'block-from-person': ['link', `/hr/cham-cong/nhan-vien?${BACK}`],
  'previous-month-draft': ['link', `/hr/luong?ky=2026-10&${BACK}`],
  'year-open-month': ['link', `/hr/luong?ky=2026-10&${BACK}`],
  'retro-pending': ['link', `/hr/luong?ky=2026-11&${BACK}#truy-linh`],
  'retro-carried': ['link', `/hr/luong?ky=2026-11&${BACK}#truy-linh`],
};

/** The action and the link of the only task one warning makes. */
function actionOf(task: ReviewTask | undefined): [Action, string | undefined] {
  if (task?.kind === 'dates') return ['confirm', task.rows[0]?.target?.to];
  if (task?.kind === 'kpi') return ['kpi', task.people[0]?.target?.to];
  if (task?.kind === 'one') return [task.person?.edit?.kind ?? 'link', task.target?.to];
  return ['link', undefined];
}

describe('what HR does about each kind of warning', () => {
  it('should cover every kind the engine gives', () => {
    // Assert
    expect(Object.keys(EXPECTED).sort()).toEqual(Object.keys(SAMPLES).sort());
  });

  it.each(Object.entries(EXPECTED))('%s: should be %j', (code, [action, to]) => {
    // Arrange
    const items = [sample(code)];

    // Act
    const { todo, check, info } = reviewSections(items, CONTEXT);

    // Assert
    expect(actionOf([...todo, ...check, ...info][0])).toEqual([action, to]);
  });
});

describe('the fixes in place', () => {
  const editOfCode = (code: string, change: Partial<ReviewItem> = {}) => {
    const item = { ...sample(code), ...change };
    const [task] = reviewSections([item], CONTEXT).check;
    return task?.kind === 'one' ? task.person?.edit : undefined;
  };

  it('should give the % KPI or the rest days back to the web, and say the number it gives back', () => {
    // Act
    const kpi = editOfCode('override-differs');
    const rest = editOfCode('override-differs', {
      cell: 'overtimePay',
      message: 'Công làm thêm ngày nghỉ gõ 2 khác số tính 1',
    });

    // Assert
    expect(kpi).toEqual({ kind: 'reset', label: 'Dùng số web tính (53,18%)', input: { kpiPercent: null } });
    expect(rest).toEqual({ kind: 'reset', label: 'Dùng số web tính (1)', input: { restDays: null } });
  });

  it('should give the leave payout back to the web and take a stale typed retro off by its month', () => {
    // Act + Assert
    expect(editOfCode('leave-payout-typed')).toEqual({
      kind: 'reset',
      label: 'Dùng số web tính (1.050.000đ)',
      input: { leavePayout: null },
    });
    expect(editOfCode('retro-typed-stale')).toEqual({ kind: 'dropRetro', label: 'Bỏ khoản gõ tay', origin: '2026-10' });
  });
});

describe('a month of the tax year in another calendar year', () => {
  it('should open December of the year before from January', () => {
    // Arrange
    const open = { ...sample('year-open-month'), message: 'Tháng 12 chưa duyệt — số cộng dồn năm đang lấy bản nháp' };
    const context = { monthKey: '2027-01', search: 'ky=2027-01', block: null };

    // Act + Assert
    expect(reviewTarget(open, context)).toEqual({ to: '/hr/luong?ky=2026-12', words: 'Mở tháng 12' });
    expect(reviewTarget(sample('previous-month-draft'), context)?.to).toBe('/hr/luong?ky=2026-12');
  });
});
