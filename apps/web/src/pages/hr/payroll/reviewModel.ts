import type { ReviewItem } from '@careers/shared';
import { editOf, type ReviewEdit } from './reviewEdits';
import { kindWords, LAW } from './reviewKinds';
import { reviewAddress, reviewTarget, withReturn, type ReviewTarget } from './reviewTargets';

export { reviewTarget, type ReviewContext, type ReviewTarget } from './reviewTargets';

/** The three parts of Rà soát for the one HR person: what to do before Duyệt, what to look at, what is only news. */
export type ReviewSection = 'todo' | 'check' | 'info';

/** Red warnings must be dealt with before Duyệt; a yellow one is to look at, unless it is only news. */
export const sectionOf = (item: Pick<ReviewItem, 'level' | 'code'>): ReviewSection =>
  item.level === 'red' ? 'todo' : kindWords(item.code).section;

export interface ReviewPerson {
  employeeId: string;
  name: string;
  /** What is wrong for this person, in plain words. */
  text: string;
  target: ReviewTarget | null;
  /** The engine's words when they cite the law, for a small "?"; null otherwise. */
  law: string | null;
  /** The fix right here on a draft month; null: the link fixes it. */
  edit: ReviewEdit | null;
}

export type DateField = 'joinedOn' | 'officialOn' | 'leftOn';

/** One date HR has to confirm: the person, which date, the day as "dd/mm/yyyy" and as ISO. */
export interface DateTask extends ReviewPerson {
  field: DateField;
  label: string;
  day: string;
  iso: string;
}

export type ReviewTask =
  | { kind: 'dates'; key: string; title: string; rows: DateTask[] }
  | { kind: 'kpi'; key: string; title: string; people: ReviewPerson[] }
  | {
      kind: 'one';
      key: string;
      text: string;
      target: ReviewTarget | null;
      law: string | null;
      /** The one person the warning is about; null for the whole month. */
      person: ReviewPerson | null;
    }
  | {
      kind: 'group';
      key: string;
      title: string;
      people: ReviewPerson[];
      /** Where all of them are fixed at once; null: each person's own link. */
      target: ReviewTarget | null;
      /** The people's words differ, so each name shows its own. */
      showsText: boolean;
    };

export interface ReviewSections {
  todo: ReviewTask[];
  check: ReviewTask[];
  info: ReviewTask[];
  /** Warnings still to deal with before Duyệt: one per date, per % KPI, per other red warning. */
  openCount: number;
  checkCount: number;
}

export interface ReviewLine {
  employeeId: string;
  fullName: string;
  code: string;
  block: string | null;
}

export interface SectionsContext {
  monthKey: string;
  search: string;
  lines: readonly ReviewLine[];
  /** The month's pay components, for a warning that names one. */
  components?: readonly { id: string; name: string }[];
}

/** Names only; two people with the same name keep their code to tell them apart. */
export function namesOf(lines: readonly ReviewLine[]): Map<string, string> {
  const count = (name: string) => lines.filter((l) => l.fullName === name).length;
  return new Map(lines.map((l) => [l.employeeId, count(l.fullName) > 1 ? `${l.fullName} (${l.code})` : l.fullName]));
}

const DATE_LABELS: Readonly<Record<string, { field: DateField; label: string }>> = {
  'Ngày vào': { field: 'joinedOn', label: 'Vào làm' },
  'Ngày chính thức': { field: 'officialOn', label: 'Chính thức' },
  'Ngày nghỉ': { field: 'leftOn', label: 'Nghỉ việc' },
};

/** "Ngày vào 26/10/2026 chưa được HR xác nhận" → which date and the day; null for words it does not know. */
export function dateOf(message: string): Pick<DateTask, 'field' | 'label' | 'day' | 'iso'> | null {
  const found = /^(Ngày vào|Ngày chính thức|Ngày nghỉ) (\d{2})\/(\d{2})\/(\d{4})/.exec(message);
  const kind = found ? DATE_LABELS[found[1] ?? ''] : undefined;
  if (!found || !kind) return null;
  const [, , d, m, y] = found;
  return { ...kind, day: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}` };
}

/** The button that fixes every person of a group at once, with the way back to Rà soát. */
function groupTarget(code: string, context: SectionsContext): ReviewTarget | null {
  const back = reviewAddress(context.search);
  const ky = context.monthKey;
  if (code === 'missing-bank-account')
    return withReturn({ to: `/hr/luong/ho-so?ky=${ky}`, words: 'Mở Hồ sơ lương' }, back);
  if (code === 'missing-payslip-email')
    return withReturn({ to: '/hr/cham-cong/nhan-vien', words: 'Mở Chấm công' }, back);
  return null;
}

type Person = ReviewPerson & { item: ReviewItem };

/** Where a warning is fixed, under the words of its own button. */
function targetOf(item: ReviewItem, context: SectionsContext): ReviewTarget | null {
  const line = context.lines.find((l) => l.employeeId === item.employeeId);
  const found = reviewTarget(item, { ...context, block: line?.block ?? null });
  if (!found) return null;
  const words = kindWords(item.code).button;
  return withReturn(words ? { ...found, words } : found, reviewAddress(context.search));
}

const lawOf = (item: ReviewItem) => (LAW.test(item.message) ? item.message : null);

function personOf(item: ReviewItem, context: SectionsContext, names: Map<string, string>): Person {
  const employeeId = item.employeeId ?? '';
  const name = names.get(employeeId) ?? 'Không rõ tên';
  return {
    item,
    employeeId,
    name,
    text: kindWords(item.code).say(item.message, name, context.monthKey),
    target: targetOf(item, context),
    law: lawOf(item),
    edit: editOf(item),
  };
}

const bare = ({ item: _item, ...person }: Person): ReviewPerson => person;

/** Several people with the same warning: one card, the names under it. */
function groupOf(code: string, people: readonly Person[], context: SectionsContext): ReviewTask {
  const words = kindWords(code);
  const [first] = people;
  return {
    kind: 'group',
    key: code,
    title: words.title(first?.item.message ?? '', people.length),
    people: people.map(bare),
    target: groupTarget(code, context),
    showsText: new Set(people.map((p) => words.say(p.item.message, '', context.monthKey))).size > 1,
  };
}

/** One task per kind of warning: one sentence for one person or the whole month, a card for several people. */
function tasksOf(items: readonly ReviewItem[], context: SectionsContext, names: Map<string, string>): ReviewTask[] {
  const codes = [...new Set(items.map((i) => i.code))];
  return codes.flatMap<ReviewTask>((code) => {
    const same = items.filter((i) => i.code === code);
    const people = same.filter((i) => i.employeeId !== null).map((i) => personOf(i, context, names));
    const sentences = same
      .filter((i) => i.employeeId === null)
      .map<ReviewTask>((item, n) => ({
        kind: 'one',
        key: `${code}-${n}`,
        text: kindWords(code).say(item.message, '', context.monthKey),
        target: targetOf(item, context),
        law: lawOf(item),
        person: null,
      }));
    const [first] = people;
    if (!first) return sentences;
    if (people.length > 1) return [...sentences, groupOf(code, people, context)];
    const one: ReviewTask = {
      kind: 'one',
      key: code,
      text: first.text,
      target: first.target,
      law: first.law,
      person: bare(first),
    };
    return [...sentences, one];
  });
}

const distinctPeople = (rows: readonly ReviewPerson[]) => new Set(rows.map((r) => r.employeeId)).size;

/** The dates to confirm and the % KPI to type, each one table; the other red warnings after them. */
function todoTasks(items: readonly ReviewItem[], context: SectionsContext, names: Map<string, string>): ReviewTask[] {
  const dates = items.flatMap((item) => {
    const date = item.code === 'unconfirmed-date' && item.employeeId ? dateOf(item.message) : null;
    return date ? [{ ...bare(personOf(item, context, names)), ...date }] : [];
  });
  const isDate = (item: ReviewItem) => item.code === 'unconfirmed-date' && !!item.employeeId && !!dateOf(item.message);
  const kpi = items
    .filter((i) => i.code === 'kpi-missing' && i.employeeId)
    .map((i) => bare(personOf(i, context, names)));
  const rest = items.filter((i) => !isDate(i) && !(i.code === 'kpi-missing' && i.employeeId));
  return [
    ...(dates.length > 0
      ? [{ kind: 'dates' as const, key: 'dates', title: `Xác nhận ngày (${distinctPeople(dates)} người)`, rows: dates }]
      : []),
    ...(kpi.length > 0
      ? [{ kind: 'kpi' as const, key: 'kpi', title: `Điền % KPI (${kpi.length} người)`, people: kpi }]
      : []),
    ...tasksOf(rest, context, names),
  ];
}

/** Rà soát as a to-do list: every warning lands in exactly one of the three parts, in plain words. */
export function reviewSections(items: readonly ReviewItem[], context: SectionsContext): ReviewSections {
  const names = namesOf(context.lines);
  const of = (section: ReviewSection) => items.filter((i) => sectionOf(i) === section);
  const todo = of('todo');
  const check = of('check');
  return {
    todo: todoTasks(todo, context, names),
    check: tasksOf(check, context, names),
    info: tasksOf(of('info'), context, names),
    openCount: todo.length,
    checkCount: check.length,
  };
}

/** The counts on the Rà soát button: still to do before Duyệt, and to look at. */
export function reviewTally(items: readonly ReviewItem[]): { todo: number; check: number } {
  return {
    todo: items.filter((i) => sectionOf(i) === 'todo').length,
    check: items.filter((i) => sectionOf(i) === 'check').length,
  };
}

/** One line per task, for the list in Duyệt. */
export function taskLine(task: ReviewTask): string {
  return task.kind === 'one' ? task.text : task.title;
}
