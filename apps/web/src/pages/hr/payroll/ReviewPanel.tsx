import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import type { PayrollMonthDto } from '../../../api';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../vendor/shadcn-grid/components/ui/dialog';
import { reviewSections, type ReviewSections, type ReviewTask } from './reviewModel';
import { EditFor } from './reviewEditors';
import { PRIMARY_BUTTON, SectionTitle, Task, type RenderEdit } from './reviewParts';
import { DateTable, KpiList } from './reviewTodoParts';

/**
 * Rà soát (spec 11.3) as a to-do list for the HR person: what is left before Duyệt, with a bar; what to look at; and,
 * folded away, what is only news. Dates and % KPI are dealt with right here; the rest opens the place that fixes it.
 */

const monthName = (m: PayrollMonthDto) => `T${m.month}/${m.year}`;

/** Coming back from another tab or window to an open Rà soát reads the month again. */
function useFreshOnFocus(month: PayrollMonthDto, isOpen: boolean) {
  const qc = useQueryClient();
  const { year, month: m } = month;
  useEffect(() => {
    if (!isOpen) return undefined;
    const fresh = () => void qc.invalidateQueries({ queryKey: ['hr', 'payroll', 'month', year, m] });
    window.addEventListener('focus', fresh);
    return () => window.removeEventListener('focus', fresh);
  }, [qc, year, m, isOpen]);
}

/** "còn N việc" and how far along: the bar starts from the most tasks seen since Rà soát was opened. */
function Progress({ month, open, onApprove }: { month: PayrollMonthDto; open: number; onApprove?: () => void }) {
  const [start, setStart] = useState(open);
  if (open > start) setStart(open);
  const done = start - open;
  if (open === 0) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2">
        <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-green-700" />
        <span className="flex-1 text-sm font-semibold text-green-900">Xong hết, có thể Duyệt</span>
        {onApprove && (
          <button type="button" onClick={onApprove} className={PRIMARY_BUTTON}>
            <ShieldCheck aria-hidden="true" className="size-4" />
            Duyệt
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-slate-800">
        {`Trước khi duyệt lương ${monthName(month)}: còn ${open} việc`}
      </span>
      <div
        role="progressbar"
        aria-label="Đã làm"
        aria-valuemin={0}
        aria-valuemax={start}
        aria-valuenow={done}
        className="h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div className="h-full rounded-full bg-green-600" style={{ width: `${start ? (done / start) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

interface TaskProps {
  month: PayrollMonthDto;
  canEdit: boolean;
  onClose: () => void;
}

/** The forms in place on a draft month; an approved month shows the links only. */
const editsOf = ({ canEdit, month }: TaskProps): RenderEdit | undefined =>
  canEdit ? (person) => <EditFor person={person} month={month} /> : undefined;

function TodoTask({ task, ...p }: TaskProps & { task: ReviewTask }) {
  if (task.kind === 'dates') return <DateTable task={task} {...p} />;
  if (task.kind === 'kpi') return <KpiList task={task} {...p} />;
  return <Task task={task} onClose={p.onClose} renderEdit={editsOf(p)} />;
}

const LIST = 'm-0 flex list-none flex-col gap-2 p-0';

function Sections({ sections, ...p }: TaskProps & { sections: ReviewSections }) {
  const { todo, check, info } = sections;
  return (
    <>
      {todo.length > 0 && (
        <section aria-label="Cần làm trước khi duyệt" className="flex flex-col gap-2">
          <SectionTitle tone="todo">Cần làm trước khi duyệt</SectionTitle>
          <ul className={LIST}>
            {todo.map((task) => (
              <TodoTask key={task.key} task={task} {...p} />
            ))}
          </ul>
        </section>
      )}
      {check.length > 0 && (
        <section aria-label="Nên kiểm tra" className="flex flex-col gap-2">
          <SectionTitle tone="check">Nên kiểm tra</SectionTitle>
          <ul className={LIST}>
            {check.map((task) => (
              <Task key={task.key} task={task} onClose={p.onClose} renderEdit={editsOf(p)} />
            ))}
          </ul>
        </section>
      )}
      {info.length > 0 && (
        <section aria-label="Thông tin, không cần làm gì" className="flex flex-col gap-2">
          <details className="group/info flex flex-col gap-2">
            <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2 sm:min-h-9">
              <SectionTitle tone="info">Thông tin, không cần làm gì</SectionTitle>
              <span className="text-sm text-blue-700 group-open/info:hidden">{`Xem ${info.length} thông tin`}</span>
              <span className="hidden text-sm text-blue-700 group-open/info:inline">Ẩn</span>
            </summary>
            <ul className={`${LIST} mt-2`}>
              {info.map((task) => (
                <Task key={task.key} task={task} onClose={p.onClose} renderEdit={editsOf(p)} />
              ))}
            </ul>
          </details>
        </section>
      )}
    </>
  );
}

interface ReviewPanelProps {
  open: boolean;
  month: PayrollMonthDto;
  search: string;
  onClose: () => void;
  /** Opens Duyệt; left out when the month cannot be approved now. */
  onApprove?: () => void;
}

export function ReviewPanel({ open, month, search, onClose, onApprove }: ReviewPanelProps) {
  const close = useRef<HTMLButtonElement>(null);
  const sections = reviewSections(month.review, {
    monthKey: month.monthKey,
    search,
    lines: month.lines,
    components: month.components,
  });
  useFreshOnFocus(month, open);
  const isDraft = month.status === 'draft';
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        initialFocus={close}
        className="top-0! right-0! left-auto! flex h-dvh max-h-dvh! w-full max-w-3xl! translate-x-0! translate-y-0! flex-col gap-0 rounded-none! p-0 sm:rounded-l-xl!"
      >
        <DialogHeader className="m-0! gap-3! border-b px-4! py-3! pr-14!">
          <DialogTitle>{`Rà soát ${monthName(month)}`}</DialogTitle>
          <DialogPrimitive.Description className="sr-only">
            Những việc cần làm trước khi duyệt lương
          </DialogPrimitive.Description>
          {isDraft && <Progress month={month} open={sections.openCount} onApprove={onApprove} />}
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto bg-slate-50 px-4 py-4">
          {month.review.length === 0 ? (
            <p className="m-0 flex items-center gap-2 text-sm text-green-700">
              <CheckCircle2 aria-hidden="true" className="size-4" />
              Không có gì cần làm hay cần kiểm tra.
            </p>
          ) : (
            <Sections sections={sections} month={month} canEdit={isDraft} onClose={onClose} />
          )}
        </div>
        <DialogFooter className="m-0! rounded-none! px-4! py-3!">
          <button
            ref={close}
            type="button"
            onClick={onClose}
            className="ts-field min-h-11 rounded-md border bg-white px-4 text-sm font-medium hover:bg-slate-50 sm:min-h-9"
          >
            Đóng
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
