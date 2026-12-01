import { ChevronRight, CircleHelp } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { ReviewPerson, ReviewTarget, ReviewTask } from './reviewModel';

/** The pieces of Rà soát: a task in one sentence, a card of several people, the button that fixes it, the "?". */

export const BUTTON =
  'inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-md border bg-white px-3 text-sm font-medium whitespace-nowrap text-blue-700 no-underline hover:bg-blue-50 disabled:pointer-events-none disabled:opacity-50 sm:min-h-9';
export const PRIMARY_BUTTON =
  'inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-md bg-blue-600 px-3 text-sm font-medium whitespace-nowrap text-white hover:bg-blue-700 disabled:pointer-events-none disabled:opacity-50 sm:min-h-9';
export const CARD = 'flex flex-col gap-2 rounded-lg border bg-white px-3 py-2';

/** The place that fixes a task, as a button; leaving Rà soát closes it. */
export function GoTo({ target, onClose }: { target: ReviewTarget; onClose: () => void }) {
  return (
    <Link to={target.to} onClick={onClose} className={BUTTON}>
      {target.words}
      <ChevronRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

/** The engine's words with the law they cite, only on a click of a small "?". */
export function Law({ text }: { text: string | null }) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  if (!text) return null;
  return (
    <>
      <button
        type="button"
        title={text}
        aria-label="Căn cứ"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0 align-middle text-slate-400 hover:text-slate-700 max-sm:size-11"
      >
        <CircleHelp aria-hidden="true" className="size-4" />
      </button>
      {isOpen && (
        <span id={id} className="block basis-full text-xs text-slate-500">
          {text}
        </span>
      )}
    </>
  );
}

const ROW = 'flex flex-wrap items-center gap-x-3 gap-y-1 max-sm:flex-col max-sm:items-stretch';

/** A sentence, then its "?" and its button. */
function Sentence({ text, law, end }: { text: ReactNode; law: string | null; end: ReactNode }) {
  return (
    <div className={ROW}>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 text-sm text-slate-800">
        <span>{text}</span>
        <Law text={law} />
      </span>
      {end}
    </div>
  );
}

/** The fix in place for one person on a draft month; left out on a month that is approved. */
export type RenderEdit = (person: ReviewPerson) => ReactNode;

interface RowProps {
  onClose: () => void;
  renderEdit?: RenderEdit;
}

/** One name of a card: a fix in place takes the place of the person's own link (the card keeps its button). */
function PersonRow({
  person,
  showsText,
  onClose,
  renderEdit,
}: RowProps & { person: ReviewPerson; showsText: boolean }) {
  const edit = person.edit && renderEdit ? renderEdit(person) : null;
  return (
    <li className="flex flex-col gap-1 border-t py-1.5 first:border-t-0">
      <Sentence
        text={showsText ? person.text : <span className="font-medium">{person.name}</span>}
        law={person.law}
        end={!edit && person.target && <GoTo target={person.target} onClose={onClose} />}
      />
      {edit}
    </li>
  );
}

/** Several people with the same warning: the title and the count, the names on a click. */
function Group({ task, ...row }: RowProps & { task: Extract<ReviewTask, { kind: 'group' }> }) {
  return (
    <li className={CARD}>
      <div className={ROW}>
        <details className="group/names min-w-0 flex-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-slate-800 sm:min-h-9">
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-500 group-open/names:rotate-90" />
            {task.title}
            <span className="text-xs font-normal text-slate-500 group-open/names:hidden">Xem tên</span>
          </summary>
          <ul className="m-0 mt-1 flex list-none flex-col p-0 pl-6 max-sm:pl-0">
            {task.people.map((person) => (
              <PersonRow
                key={`${person.employeeId}-${person.text}`}
                person={person}
                showsText={task.showsText}
                {...row}
              />
            ))}
          </ul>
        </details>
        {task.target && <GoTo target={task.target} onClose={row.onClose} />}
      </div>
    </li>
  );
}

/** A task of "Nên kiểm tra" or "Thông tin", or one red warning that is neither a date nor a % KPI. */
export function Task({ task, ...row }: RowProps & { task: ReviewTask }) {
  if (task.kind === 'group') return <Group task={task} {...row} />;
  if (task.kind !== 'one') return null;
  const edit = task.person?.edit && row.renderEdit ? row.renderEdit(task.person) : null;
  return (
    <li className={CARD}>
      <Sentence
        text={task.text}
        law={task.law}
        end={task.target && <GoTo target={task.target} onClose={row.onClose} />}
      />
      {edit}
    </li>
  );
}

const DOTS = { todo: 'bg-red-500', check: 'bg-amber-500', info: 'bg-slate-400' } as const;

export function SectionTitle({ tone, children }: { tone: keyof typeof DOTS; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${DOTS[tone]}`} />
      {children}
    </span>
  );
}
