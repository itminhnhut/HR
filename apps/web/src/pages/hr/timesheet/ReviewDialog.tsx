import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, ChevronRight, Lock } from 'lucide-react';
import { useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../vendor/shadcn-grid/components/ui/dialog';
import { BUTTON, CARD, SectionTitle } from '../payroll/reviewParts';
import { errorMessage } from '../parts';
import { isTodo, KIND_ORDER, REVIEW_KINDS, reviewAction } from './reviewKinds';
import type { TimesheetProblem } from './timesheetModel';

/** Rà soát chấm công as HR's to-do list: what is left before closing, with a bar, then what is worth a look. */

type OnJump = (p: TimesheetProblem) => void;

const OUTLINE = 'ts-field min-h-11 rounded-md border bg-white px-4 text-sm font-medium hover:bg-slate-50 sm:min-h-9';
const LOCK =
  'ts-field inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-red-600 px-4 text-sm font-medium text-white disabled:opacity-50 sm:min-h-9';

function Line({ problem, onJump }: { problem: TimesheetProblem; onJump: OnJump }) {
  // The way back is only needed by a link to another tab, which GridTab builds itself.
  const action = reviewAction(problem, '');
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t py-1.5 first:border-t-0 max-sm:flex-col max-sm:items-stretch">
      <span className="min-w-0 flex-1 text-sm text-slate-800">{problem.text}</span>
      <button type="button" onClick={() => onJump(problem)} className={BUTTON}>
        {action.words}
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}

function KindGroup({
  kind,
  items,
  onJump,
}: {
  kind: TimesheetProblem['kind'];
  items: readonly TimesheetProblem[];
  onJump: OnJump;
}) {
  const { label, icon: Mark, tone } = REVIEW_KINDS[kind];
  return (
    <li className={CARD}>
      <section aria-label={label} className="flex flex-col gap-1">
        <h3 className="m-0 flex items-center gap-1.5 text-sm font-medium text-slate-800">
          <Mark aria-hidden="true" className={`size-4 shrink-0 ${tone}`} />
          {`${label} (${items.length})`}
        </h3>
        <ul className="m-0 flex list-none flex-col p-0">
          {items.map((p) => (
            <Line key={p.id} problem={p} onJump={onJump} />
          ))}
        </ul>
      </section>
    </li>
  );
}

function Section({
  title,
  tone,
  problems,
  onJump,
}: {
  title: string;
  tone: 'todo' | 'check';
  problems: readonly TimesheetProblem[];
  onJump: OnJump;
}) {
  if (problems.length === 0) return null;
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <SectionTitle tone={tone}>{title}</SectionTitle>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {KIND_ORDER.map((kind) => {
          const items = problems.filter((p) => p.kind === kind);
          return items.length > 0 ? <KindGroup key={kind} kind={kind} items={items} onJump={onJump} /> : null;
        })}
      </ul>
    </section>
  );
}

/** "còn N việc" and how far along: the bar starts from the most to-dos seen since the sheet was opened. */
function Progress({ periodName, open, peak }: { periodName: string; open: number; peak: number }) {
  if (open === 0) {
    return (
      <p className="m-0 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-semibold text-green-900">
        <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-green-700" />
        {`Kỳ ${periodName}: không còn việc phải làm trước khi chốt`}
      </p>
    );
  }
  const start = Math.max(peak, open);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-slate-800">{`Trước khi chốt kỳ ${periodName}: còn ${open} việc`}</span>
      <div
        role="progressbar"
        aria-label="Đã làm"
        aria-valuemin={0}
        aria-valuemax={start}
        aria-valuenow={start - open}
        className="h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div className="h-full rounded-full bg-green-600" style={{ width: `${((start - open) / start) * 100}%` }} />
      </div>
    </div>
  );
}

function ClosedTop({ periodName, found }: { periodName: string; found: number }) {
  return (
    <p className="m-0 flex items-start gap-2 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">
      <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>
        <strong className="text-slate-900">{`Kỳ ${periodName} đã chốt`}</strong>
        {found > 0
          ? `. Tìm thấy ${found} điều dưới đây, chỉ để xem. Muốn sửa thì Mở lại kỳ.`
          : '. Không có gì cần xem.'}
      </span>
    </p>
  );
}

function OpenNote({ closableFrom }: { closableFrom: string | null }) {
  if (closableFrom) {
    return (
      <p
        data-testid="close-wait"
        className="m-0 flex items-start gap-2 rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-900"
      >
        <CalendarDays aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {`Kỳ chưa hết. Chốt được từ ${closableFrom}.`}
      </p>
    );
  }
  return (
    <p className="m-0 flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      Máy tự chấm công thứ Hai đến thứ Sáu. Nhớ nhập hết người nghỉ trước khi chốt.
    </p>
  );
}

export interface ReviewDialogProps {
  open: boolean;
  /** A closed period: read what it found, nothing left to close. */
  isClosed?: boolean;
  /** "T12/2026". */
  periodName: string;
  /** The most to-dos seen since the sheet was opened, for the bar. */
  peak?: number;
  /** The period's last day while it is still running: days after today have no attendance yet. */
  closableFrom: string | null;
  onClose: () => void;
  problems: readonly TimesheetProblem[];
  onJump: OnJump;
  onLock: () => void;
  isBusy: boolean;
  error: unknown;
}

function Footer({
  isClosed,
  open,
  closableFrom,
  isBusy,
  onClose,
  onLock,
  closeRef,
}: Pick<ReviewDialogProps, 'isClosed' | 'closableFrom' | 'isBusy' | 'onClose' | 'onLock'> & {
  open: number;
  closeRef: React.Ref<HTMLButtonElement>;
}) {
  return (
    <DialogFooter className="m-0! flex-wrap items-center rounded-none! px-4! py-3!">
      {!isClosed && open > 0 && (
        <span className="text-center text-sm font-medium text-amber-800 max-sm:order-last sm:mr-auto">{`Còn ${open} việc chưa làm`}</span>
      )}
      <button ref={closeRef} type="button" onClick={onClose} className={OUTLINE}>
        Đóng
      </button>
      {!isClosed && (
        <button type="button" disabled={isBusy || !!closableFrom} onClick={onLock} className={LOCK}>
          <Lock aria-hidden="true" className="size-4" />
          {isBusy ? 'Đang chốt…' : 'Chốt kỳ'}
        </button>
      )}
    </DialogFooter>
  );
}

/** The same right-side, full-height drawer as Rà soát lương; full width on a phone. */
const DRAWER =
  'top-0! right-0! left-auto! flex h-dvh max-h-dvh! w-full max-w-3xl! translate-x-0! translate-y-0! flex-col gap-0 rounded-none! p-0 sm:rounded-l-xl!';

export function ReviewDialog(props: ReviewDialogProps) {
  const { open, onClose, problems, onJump, error, closableFrom, isClosed = false, periodName, peak = 0 } = props;
  const closeRef = useRef<HTMLButtonElement>(null);
  const todo = problems.filter(isTodo);
  const check = problems.filter((p) => !isTodo(p));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent initialFocus={closeRef} className={DRAWER}>
        <DialogHeader className="m-0! gap-3! border-b px-4! py-3! pr-14!">
          <DialogTitle>{isClosed ? 'Rà soát kỳ đã chốt' : 'Rà soát trước khi chốt kỳ'}</DialogTitle>
          <DialogPrimitive.Description className="sr-only">
            Những việc cần làm trước khi chốt kỳ chấm công
          </DialogPrimitive.Description>
          {isClosed ? (
            <ClosedTop periodName={periodName} found={problems.length} />
          ) : (
            <Progress periodName={periodName} open={todo.length} peak={peak} />
          )}
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto bg-slate-50 px-4 py-4">
          <Section
            title={isClosed ? 'Đáng chú ý' : 'Cần làm trước khi chốt'}
            tone="todo"
            problems={todo}
            onJump={onJump}
          />
          <Section title="Nên xem" tone="check" problems={check} onJump={onJump} />
          {!isClosed && <OpenNote closableFrom={closableFrom} />}
        </div>
        {!!error && (
          <p role="alert" className="m-0 px-4 py-2 text-sm text-red-600">
            {errorMessage(error)}
          </p>
        )}
        <Footer {...props} isClosed={isClosed} open={todo.length} closeRef={closeRef} />
      </DialogContent>
    </Dialog>
  );
}

/** "← Quay lại Rà soát (còn N)": floats over the sheet after a line's button, so the list is one click away. */
export function ReturnChip({ open, onReturn }: { open: number; onReturn: () => void }) {
  return (
    <button
      type="button"
      onClick={onReturn}
      className="fixed bottom-4 left-1/2 z-40 inline-flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-600 px-4 text-sm font-semibold whitespace-nowrap text-white shadow-lg hover:bg-blue-700"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {open > 0 ? `Quay lại Rà soát (còn ${open})` : 'Quay lại Rà soát'}
    </button>
  );
}
