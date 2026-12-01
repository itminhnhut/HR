import { Check } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { PayrollMonthDto } from '../../../api';
import { errorMessage } from '../parts';
import { useEmployees } from '../timesheet/queries';
import { confirmBlockedReason, kpiPatch, useConfirmDates, useSaveInput, type ConfirmResult } from './reviewActions';
import type { DateTask, ReviewPerson, ReviewTask } from './reviewModel';
import { BUTTON, CARD, GoTo, PRIMARY_BUTTON } from './reviewParts';

/** The two red tasks HR finishes inside Rà soát: dates to confirm and % KPI to type. */

function sayResult({ done, failed }: ConfirmResult) {
  if (failed.length > 0) toast.error(`Chưa xác nhận được: ${failed.join('; ')}`);
  else if (done > 0) toast.success(done === 1 ? 'Đã xác nhận' : `Đã xác nhận ${done} người`);
}

interface DateRowProps {
  row: DateTask;
  /** Why "Đúng" cannot be used for this date; null when it can. */
  blocked: string | null;
  canEdit: boolean;
  isBusy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

function DateRow({ row, blocked, canEdit, isBusy, onConfirm, onClose }: DateRowProps) {
  const cell = 'py-1.5 pr-3 align-middle max-sm:p-0';
  return (
    <tr className="border-t first:border-t-0 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-2 max-sm:gap-y-1 max-sm:py-2">
      <td className={`${cell} font-medium text-slate-800 max-sm:w-full`}>
        {row.name}
        <span className="block text-xs font-normal text-slate-600 sm:hidden">{`${row.label} · ${row.day}`}</span>
      </td>
      <td className={`${cell} text-slate-700 max-sm:hidden`}>{row.label}</td>
      <td className={`${cell} text-slate-700 tabular-nums max-sm:hidden`}>{row.day}</td>
      <td className="py-1.5 align-middle max-sm:w-full max-sm:p-0">
        <span className="flex flex-wrap justify-end gap-2 max-sm:justify-start">
          {canEdit && (
            <button
              type="button"
              disabled={isBusy || blocked !== null}
              title={blocked ?? undefined}
              aria-label={`Đúng: ${row.label} của ${row.name} là ${row.day}`}
              onClick={onConfirm}
              className={`${BUTTON} max-sm:flex-1`}
            >
              <Check aria-hidden="true" className="size-4" />
              Đúng
            </button>
          )}
          {row.target && <GoTo target={{ ...row.target, words: 'Sửa' }} onClose={onClose} />}
        </span>
        {blocked && <span className="block text-xs text-amber-800">{blocked}</span>}
      </td>
    </tr>
  );
}

const HEAD = (
  <thead className="max-sm:hidden">
    <tr className="text-left text-xs text-slate-500">
      <th className="pr-3 pb-1 font-medium">Họ tên</th>
      <th className="pr-3 pb-1 font-medium">Loại ngày</th>
      <th className="pr-3 pb-1 font-medium">Ngày</th>
      <th className="pb-1">
        <span className="sr-only">Việc</span>
      </th>
    </tr>
  </thead>
);

interface DateTableProps {
  task: Extract<ReviewTask, { kind: 'dates' }>;
  month: PayrollMonthDto;
  canEdit: boolean;
  onClose: () => void;
}

/** "Xác nhận ngày (n người)": who, which date, the day; "Đúng" confirms it here, "Sửa" opens the person. */
export function DateTable({ task, month, canEdit, onClose }: DateTableProps) {
  const people = useEmployees();
  const confirm = useConfirmDates(month);
  const list = people.data ?? [];
  const isBusy = confirm.isPending || people.isPending;
  const run = (rows: readonly DateTask[]) => confirm.mutate({ rows, people: list }, { onSuccess: sayResult });
  const blockedOf = (row: DateTask) =>
    canEdit && people.data
      ? confirmBlockedReason(
          row,
          list.find((e) => e.id === row.employeeId),
        )
      : null;
  return (
    <li className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-800">{task.title}</span>
        {canEdit && (
          <button type="button" disabled={isBusy} onClick={() => run(task.rows)} className={PRIMARY_BUTTON}>
            <Check aria-hidden="true" className="size-4" />
            Xác nhận tất cả
          </button>
        )}
      </div>
      <p className="m-0 text-xs text-slate-600">Ngày đúng thì bấm Đúng. Ngày sai thì bấm Sửa để đổi ở Chấm công.</p>
      {people.isError && (
        <p role="alert" className="m-0 text-sm text-red-600">
          {errorMessage(people.error)}
        </p>
      )}
      <table className="w-full border-collapse text-sm max-sm:block">
        {HEAD}
        <tbody className="max-sm:block">
          {task.rows.map((row) => (
            <DateRow
              key={`${row.employeeId}-${row.field}`}
              {...{ row, canEdit, isBusy, onClose }}
              blocked={blockedOf(row)}
              onConfirm={() => run([row])}
            />
          ))}
        </tbody>
      </table>
    </li>
  );
}

function KpiRow({ person, month, onClose }: { person: ReviewPerson; month: PayrollMonthDto; onClose: () => void }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const save = useSaveInput(month);
  const submit = () => {
    const parsed = kpiPatch(text);
    if (!parsed.ok) return setProblem(parsed.error);
    setProblem(null);
    save.mutate(
      { employeeId: person.employeeId, input: { kpiPercent: parsed.kpiPercent } },
      { onSuccess: () => toast.success(`Đã lưu % KPI của ${person.name}`) },
    );
  };
  const error = problem ?? (save.error ? errorMessage(save.error) : null);
  return (
    <li className="border-t py-1.5 first:border-t-0">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <span className="min-w-0 flex-1 text-sm font-medium text-slate-800 max-sm:basis-full">{person.name}</span>
        <label className="flex items-center gap-1 text-sm text-slate-700">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            inputMode="decimal"
            placeholder="80"
            aria-label={`% KPI của ${person.name}`}
            className="ts-field min-h-11 w-20 rounded-md border px-2 text-right text-sm sm:min-h-9"
          />
          %
        </label>
        <button type="submit" disabled={save.isPending} className={PRIMARY_BUTTON}>
          {save.isPending ? 'Đang lưu…' : 'Lưu'}
        </button>
        {person.target && <GoTo target={person.target} onClose={onClose} />}
      </form>
      {error && (
        <p role="alert" className="m-0 text-xs text-red-600">
          {error}
        </p>
      )}
    </li>
  );
}

/** "Điền % KPI (n người)": the % typed and saved here, as on the grid. */
export function KpiList(p: {
  task: Extract<ReviewTask, { kind: 'kpi' }>;
  month: PayrollMonthDto;
  canEdit: boolean;
  onClose: () => void;
}) {
  return (
    <li className={CARD}>
      <span className="text-sm font-medium text-slate-800">{p.task.title}</span>
      <ul className="m-0 flex list-none flex-col p-0">
        {p.task.people.map((person) =>
          p.canEdit ? (
            <KpiRow key={person.employeeId} person={person} month={p.month} onClose={p.onClose} />
          ) : (
            <li key={person.employeeId} className="flex items-center gap-2 border-t py-1.5 first:border-t-0">
              <span className="flex-1 text-sm font-medium">{person.name}</span>
              {person.target && <GoTo target={person.target} onClose={p.onClose} />}
            </li>
          ),
        )}
      </ul>
    </li>
  );
}
