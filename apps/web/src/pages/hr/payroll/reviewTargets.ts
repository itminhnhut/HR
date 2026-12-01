import type { ReviewItem } from '@careers/shared';
import { isCellKey } from './cellSources';
import { blockLink, FILTER_PARAMS } from './payrollModel';

/**
 * Rà soát without React (spec 11.3): exactly where each warning is fixed. A number opens the person on Bảng lương,
 * on the cell's own drawer when it has one; a level, a commitment or an account opens the person's Hồ sơ lương on
 * that part; a date or a block opens the person in Chấm công; a setting opens Cấu hình on that setting.
 */

export interface ReviewTarget {
  to: string;
  /** "Sửa ở Chấm công": where the click goes, in HR's words. */
  words: string;
}

export interface ReviewContext {
  monthKey: string;
  /** The page's own search: the month and the filters stay when the link stays on Bảng lương. */
  search: string;
  /** The person's block on the month's line (a Khối warning). */
  block: string | null;
  /** The month's pay components, to find the one a warning names. */
  components?: readonly { id: string; name: string }[];
}

/** The address parameter that brings HR back to Rà soát from the place a link opened. */
export const RETURN_PARAM = 'quay-lai';

const AT_TIMESHEET = 'Sửa ở Chấm công';
const AT_PROFILE = 'Sửa ở Hồ sơ lương';
const AT_CONFIG = 'Xem ở Cấu hình';
const AT_GRID = 'Xem trên bảng lương';

/** The part of Hồ sơ lương each kind opens on (`phan=`). */
const PROFILE_PARTS: Readonly<Record<string, string>> = {
  'missing-profile': 'muc',
  'profile-gap': 'muc',
  'missing-contract': 'muc',
  'unknown-contract': 'muc',
  'default-official-contract': 'muc',
  'probation-too-long': 'muc',
  'below-zone-minimum': 'muc',
  'insurance-floor': 'muc',
  'commitment-expired': 'cam-ket',
  'commitment-exceeds': 'cam-ket',
  'probation-no-commitment': 'cam-ket',
  'insurance-paid-untaxed': 'dinh-ky',
  'missing-bank-account': 'ngan-hang',
};
/** Seen on the person's row of the timesheet of the month. */
const SHEET_CODES = new Set(['paid-days-over-norm', 'paid-days-override', 'leave-overdrawn', 'sunday-makeup']);
/** About Truy lĩnh / truy thu: the list on Bảng lương. */
const RETRO_CODES = new Set(['retro-typed', 'retro-typed-stale', 'retro-pending', 'retro-carried']);
/** Bảng lương's own parameters that open something over it; a link sets its own. */
const OVERLAYS = ['rs', 'hs', 'phan', 'them', 'tinh', 'nguoi', 'phieu', FILTER_PARAMS.people, RETURN_PARAM];

const gridSearch = (search: string, change: (next: URLSearchParams) => void) => {
  const next = new URLSearchParams(search);
  OVERLAYS.forEach((name) => next.delete(name));
  change(next);
  return `/hr/luong?${next.toString()}`;
};

const rowLink = (search: string, employeeId: string) =>
  gridSearch(search, (next) => next.set(FILTER_PARAMS.people, employeeId));

const cellLink = (search: string, employeeId: string, cell: string) =>
  gridSearch(search, (next) => {
    next.set(FILTER_PARAMS.people, employeeId);
    next.set('tinh', cell);
    next.set('nguoi', employeeId);
  });

/** The person's Hồ sơ lương open over the grid on one part (`muc` marks this month's level). */
const profileLink = (search: string, employeeId: string, part: string) =>
  gridSearch(search, (next) => {
    next.set('hs', employeeId);
    next.set('phan', part);
  });

const RETRO_HASH = '#truy-linh';

const configAt = (monthKey: string, group: string, key?: string) =>
  `/hr/luong/cau-hinh?ky=${monthKey}&muc=${group}${key ? `&khoa=${encodeURIComponent(key)}` : ''}`;

/** "YYYY-MM" of month "MM" of the same tax year as `monthKey`: a later month number is of the year before. */
function sameTaxYearKey(monthKey: string, month: number): string {
  const year = Number(monthKey.slice(0, 4));
  const isYearBefore = month > Number(monthKey.slice(5, 7));
  return `${isYearBefore ? year - 1 : year}-${String(month).padStart(2, '0')}`;
}

function previousKey(monthKey: string): string {
  const month = Number(monthKey.slice(5, 7));
  const year = Number(monthKey.slice(0, 4));
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
}

function monthTarget(item: ReviewItem, context: ReviewContext): ReviewTarget | null {
  const { monthKey } = context;
  const month = Number(/^Tháng (\d+)/.exec(item.message)?.[1] ?? 0);
  if (RETRO_CODES.has(item.code))
    return { to: gridSearch(context.search, () => undefined) + RETRO_HASH, words: AT_GRID };
  switch (item.code) {
    case 'closing-unconfirmed':
      return { to: `/hr/cham-cong?ky=${monthKey}`, words: 'Mở Chấm công' };
    case 'block-from-person':
      return { to: '/hr/cham-cong/nhan-vien', words: 'Mở Chấm công' };
    case 'checklist-pending':
      return { to: `/hr/luong/ho-so?ky=${monthKey}`, words: 'Mở Hồ sơ lương' };
    case 'union-fund-off':
      return { to: configAt(monthKey, 'bao-hiem', 'tuy-chon.d03'), words: AT_CONFIG };
    case 'contract-commitment':
      return { to: configAt(monthKey, 'loai-hd'), words: AT_CONFIG };
    case 'year-open-month':
      return month ? { to: `/hr/luong?ky=${sameTaxYearKey(monthKey, month)}`, words: `Mở tháng ${month}` } : null;
    case 'previous-month-draft':
      return { to: `/hr/luong?ky=${previousKey(monthKey)}`, words: 'Mở tháng trước' };
    default:
      return null;
  }
}

/** The setting "Tính vào đơn giá làm thêm" of the component the warning names, on Cấu hình › Khoản lương. */
function overtimeBaseTarget(item: ReviewItem, context: ReviewContext): ReviewTarget {
  const name = /^(.+) không vào/.exec(item.message)?.[1];
  const component = context.components?.find((c) => c.name === name);
  const key = component ? `khoan.${component.id}.vao-lam-them` : undefined;
  return { to: configAt(context.monthKey, 'khoan-luong', key), words: AT_CONFIG };
}

/** Where a warning is fixed; null for a month-wide one with nothing to open. */
export function reviewTarget(item: ReviewItem, context: ReviewContext): ReviewTarget | null {
  const { employeeId, code } = item;
  if (!employeeId) return monthTarget(item, context);
  const person = encodeURIComponent(employeeId);
  if (code === 'missing-block') return { to: blockLink({ employeeId, block: context.block }), words: AT_TIMESHEET };
  if (code === 'unconfirmed-date' || code === 'missing-payslip-email') {
    return { to: `/hr/cham-cong/nhan-vien?nv=${person}`, words: AT_TIMESHEET };
  }
  if (SHEET_CODES.has(code)) return { to: `/hr/cham-cong?ky=${context.monthKey}&nv=${person}`, words: 'Xem Chấm công' };
  if (code === 'overtime-base') return overtimeBaseTarget(item, context);
  const part = PROFILE_PARTS[code];
  if (part) return { to: profileLink(context.search, employeeId, part), words: AT_PROFILE };
  if (RETRO_CODES.has(code)) return { to: rowLink(context.search, employeeId) + RETRO_HASH, words: AT_GRID };
  // The cell's drawer (`tinh=`) shows how the number came about and the settings behind it.
  if (isCellKey(item.cell)) return { to: cellLink(context.search, employeeId, item.cell), words: AT_GRID };
  return { to: rowLink(context.search, employeeId), words: AT_GRID };
}

/** Rà soát of this month again, as the address to come back to. */
export function reviewAddress(search: string): string {
  return gridSearch(search, (next) => next.set('rs', '1'));
}

/** The link with the way back to Rà soát (`quay-lai=`), kept before any "#part". */
export function withReturn(target: ReviewTarget, back: string): ReviewTarget {
  const [path = '', hash = ''] = target.to.split('#');
  const join = path.includes('?') ? '&' : '?';
  return { ...target, to: `${path}${join}${RETURN_PARAM}=${encodeURIComponent(back)}${hash ? `#${hash}` : ''}` };
}

/** A way back that stays on this site's Lương or Chấm công pages; anything else is ignored. */
export function safeReturn(value: string | null): string | null {
  if (
    !value ||
    !(value.startsWith('/hr/luong') || value.startsWith('/hr/cham-cong')) ||
    value.startsWith('//') ||
    value.includes('\\')
  )
    return null;
  return value;
}
