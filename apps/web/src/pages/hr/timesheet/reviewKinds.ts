import {
  CalendarDays,
  FileWarning,
  Flag,
  Hourglass,
  Plane,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import { RETURN_PARAM } from '../payroll/reviewTargets';
import { papersLink } from './AbsencePapers';
import type { TimesheetProblem } from './timesheetModel';

/** Rà soát chấm công without React: each kind's title, its section, and the one button that leads to the fix. */

type ProblemKind = TimesheetProblem['kind'];

/** A cell of the sheet, the person's Điều chỉnh công, the company holidays, or the absence's papers. */
export type ReviewPlace = 'cell' | 'adjust' | 'holidays' | 'papers';

export interface ReviewKind {
  label: string;
  icon: LucideIcon;
  tone: string;
  section: 'todo' | 'check';
  place: ReviewPlace;
  words: (p: TimesheetProblem) => string;
}

const cellWords = (p: TimesheetProblem) => (p.day ? `Mở ô ${p.day}` : 'Mở ô');

/** Every kind findProblems can give, in the order shown: TypeScript refuses a kind left out. */
export const REVIEW_KINDS: Readonly<Record<ProblemKind, ReviewKind>> = {
  missingHoliday: {
    label: 'Chưa nhập ngày lễ',
    icon: Flag,
    tone: 'text-red-600',
    section: 'todo',
    place: 'holidays',
    words: () => 'Thêm ngày lễ',
  },
  saturday: {
    label: 'Chưa đủ thứ Bảy',
    icon: CalendarDays,
    tone: 'text-amber-600',
    section: 'todo',
    place: 'cell',
    words: () => 'Mở ô thứ Bảy',
  },
  leave: {
    label: 'Nghỉ quá số ngày phép',
    icon: Plane,
    tone: 'text-sky-600',
    section: 'todo',
    place: 'cell',
    words: () => 'Xem ngày nghỉ',
  },
  left: {
    label: 'Nghỉ việc, còn phép chưa thanh toán',
    icon: UserX,
    tone: 'text-orange-600',
    section: 'todo',
    place: 'cell',
    words: () => 'Xem phép',
  },
  adjustment: {
    label: 'Có điều chỉnh công',
    icon: SlidersHorizontal,
    tone: 'text-red-600',
    section: 'check',
    place: 'adjust',
    words: () => 'Xem điều chỉnh',
  },
  holidayWork: {
    label: 'Đi làm ngày lễ',
    icon: Flag,
    tone: 'text-teal-600',
    section: 'check',
    place: 'cell',
    words: cellWords,
  },
  holidayOvertime: {
    label: 'Ngày lễ có thể bị tính là làm thêm',
    icon: Flag,
    tone: 'text-blue-600',
    section: 'check',
    place: 'cell',
    words: cellWords,
  },
  sundayWork: {
    label: 'Đi làm Chủ nhật',
    icon: Sun,
    tone: 'text-amber-600',
    section: 'check',
    place: 'cell',
    words: (p) => (p.day ? `Mở ô ${p.day}` : 'Xem ngày Chủ nhật'),
  },
  probationLeave: {
    label: 'Được cộng phép thời gian thử việc',
    icon: Hourglass,
    tone: 'text-amber-600',
    section: 'check',
    place: 'cell',
    words: () => 'Xem phép',
  },
  becameOfficial: {
    label: 'Lên chính thức trong kỳ',
    icon: ShieldCheck,
    tone: 'text-green-600',
    section: 'check',
    place: 'cell',
    words: () => 'Xem loại nhân viên',
  },
  paper: {
    label: 'Đơn nghỉ chưa có giấy tờ',
    icon: FileWarning,
    tone: 'text-orange-600',
    section: 'check',
    place: 'papers',
    words: () => 'Thêm giấy tờ',
  },
};

export const KIND_ORDER = Object.keys(REVIEW_KINDS) as ProblemKind[];

export const HOLIDAYS_LINK = '/hr/cham-cong/cau-hinh?muc=ngay-le';

/** The link back to this period's Rà soát, from a place on another tab. */
export const reviewReturn = (year: number, month: number) =>
  `/hr/cham-cong?ky=${year}-${String(month).padStart(2, '0')}&ra-soat=1`;

export interface ReviewAction {
  words: string;
  place: ReviewPlace;
  /** Another page to open; left out when the place is on the sheet itself. */
  to?: string;
}

/** Where the button of one line takes HR; a page on another tab carries the way back. */
export function reviewAction(p: TimesheetProblem, back: string): ReviewAction {
  const kind = REVIEW_KINDS[p.kind];
  const words = kind.words(p);
  const withBack = (link: string) => `${link}&${RETURN_PARAM}=${encodeURIComponent(back)}`;
  if (kind.place === 'holidays') return { words, place: kind.place, to: withBack(HOLIDAYS_LINK) };
  if (kind.place === 'papers' && p.absence) return { words, place: kind.place, to: withBack(papersLink(p.absence)) };
  return { words, place: kind.place === 'papers' ? 'cell' : kind.place };
}

/** "Cần làm trước khi chốt": what HR is asked to do before closing. */
export const isTodo = (p: TimesheetProblem) => REVIEW_KINDS[p.kind].section === 'todo';
