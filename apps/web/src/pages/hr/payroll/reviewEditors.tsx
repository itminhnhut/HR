import { EMPLOYEE_BLOCKS } from '@careers/shared';
import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { PayrollMonthDto } from '../../../api';
import { errorMessage } from '../parts';
import { bankInputOf, hoursOf, useAddBank, useSaveEmployee, useSaveInput } from './reviewActions';
import type { ReviewEdit } from './reviewEdits';
import type { ReviewPerson } from './reviewModel';
import { BUTTON, PRIMARY_BUTTON } from './reviewParts';

/** The small forms of Rà soát, one per kind of fix in place; each save reads the month again (reviewActions). */

const FIELD = 'ts-field min-h-11 rounded-md border bg-white px-2 text-sm sm:min-h-9';

interface EditProps {
  person: ReviewPerson;
  month: PayrollMonthDto;
}

/** A row of fields with Lưu, and what went wrong under it. */
function InlineForm(p: {
  label: string;
  isBusy: boolean;
  error: string | null;
  onSave: () => void;
  children: ReactNode;
}) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    p.onSave();
  };
  return (
    <form onSubmit={submit} aria-label={p.label} className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-2">
        {p.children}
        <button type="submit" disabled={p.isBusy} className={PRIMARY_BUTTON}>
          {p.isBusy ? 'Đang lưu…' : 'Lưu'}
        </button>
      </div>
      {p.error && (
        <p role="alert" className="m-0 text-xs text-red-600">
          {p.error}
        </p>
      )}
    </form>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-0.5 text-xs text-slate-600 max-sm:w-full">
      {label}
      {children}
    </label>
  );
}

const saidError = (problem: string | null, error: unknown) => problem ?? (error ? errorMessage(error) : null);

/** (21) Giờ làm thêm ngày thường: the timesheet has weekday overtime days and no hours typed for them. */
function HoursForm({ person, month }: EditProps) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const save = useSaveInput(month);
  const onSave = () => {
    const parsed = hoursOf(text);
    if (!parsed.ok) return setProblem(parsed.error);
    setProblem(null);
    save.mutate(
      { employeeId: person.employeeId, input: { overtimeHours: parsed.value } },
      { onSuccess: () => toast.success(`Đã lưu giờ làm thêm của ${person.name}`) },
    );
  };
  return (
    <InlineForm
      label={`Giờ làm thêm của ${person.name}`}
      isBusy={save.isPending}
      error={saidError(problem, save.error)}
      onSave={onSave}
    >
      <Labelled label="Giờ làm thêm ngày thường">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          inputMode="decimal"
          placeholder="8"
          aria-label={`Giờ làm thêm ngày thường của ${person.name}`}
          className={`${FIELD} w-28 text-right max-sm:w-full`}
        />
      </Labelled>
    </InlineForm>
  );
}

/** Ngân hàng + Số tài khoản, added as Hồ sơ lương adds a first account. The number is only sent, never shown back. */
function BankForm({ person, month }: EditProps) {
  const [bank, setBank] = useState('');
  const [number, setNumber] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const save = useAddBank(month);
  const onSave = () => {
    const parsed = bankInputOf(bank, number);
    if (!parsed.ok) return setProblem(parsed.error);
    setProblem(null);
    save.mutate(
      { employeeId: person.employeeId, ...parsed.value },
      { onSuccess: () => toast.success(`Đã lưu số tài khoản của ${person.name}`) },
    );
  };
  return (
    <InlineForm
      label={`Số tài khoản của ${person.name}`}
      isBusy={save.isPending}
      error={saidError(problem, save.error)}
      onSave={onSave}
    >
      <Labelled label="Ngân hàng">
        <input
          value={bank}
          onChange={(e) => setBank(e.target.value)}
          placeholder="Vietcombank"
          aria-label={`Ngân hàng của ${person.name}`}
          className={`${FIELD} w-40 max-sm:w-full`}
        />
      </Labelled>
      <Labelled label="Số tài khoản">
        <input
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Số tài khoản của ${person.name}`}
          className={`${FIELD} w-44 max-sm:w-full`}
        />
      </Labelled>
    </InlineForm>
  );
}

/** Email nhận phiếu lương, saved on the person in Chấm công › Nhân viên. */
function EmailForm({ person, month }: EditProps) {
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const save = useSaveEmployee(month);
  const onSave = () => {
    if (!email.trim()) return setProblem('Nhập email, ví dụ ten@congty.vn.');
    setProblem(null);
    save.mutate(
      { employeeId: person.employeeId, change: { email: email.trim() } },
      { onSuccess: () => toast.success(`Đã lưu email của ${person.name}`) },
    );
  };
  return (
    <InlineForm
      label={`Email của ${person.name}`}
      isBusy={save.isPending}
      error={saidError(problem, save.error)}
      onSave={onSave}
    >
      <Labelled label="Email nhận phiếu lương">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ten@congty.vn"
          aria-label={`Email nhận phiếu lương của ${person.name}`}
          className={`${FIELD} w-64 max-sm:w-full`}
        />
      </Labelled>
    </InlineForm>
  );
}

const BLOCK_WORDS = { BO: 'BO (văn phòng)', KD: 'KD (kinh doanh)' } as const;

/** Khối BO or KD, saved on the person in Chấm công › Nhân viên. */
function BlockForm({ person, month }: EditProps) {
  const [block, setBlock] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const save = useSaveEmployee(month);
  const onSave = () => {
    const picked = EMPLOYEE_BLOCKS.find((b) => b === block);
    if (!picked) return setProblem('Chọn khối BO hoặc KD.');
    setProblem(null);
    save.mutate(
      { employeeId: person.employeeId, change: { block: picked } },
      { onSuccess: () => toast.success(`Đã lưu khối của ${person.name}`) },
    );
  };
  return (
    <InlineForm
      label={`Khối của ${person.name}`}
      isBusy={save.isPending}
      error={saidError(problem, save.error)}
      onSave={onSave}
    >
      <Labelled label="Khối">
        <select
          value={block}
          onChange={(e) => setBlock(e.target.value)}
          aria-label={`Khối của ${person.name}`}
          className={`${FIELD} w-44 max-sm:w-full`}
        >
          <option value="">Chọn khối</option>
          {EMPLOYEE_BLOCKS.map((b) => (
            <option key={b} value={b}>
              {BLOCK_WORDS[b]}
            </option>
          ))}
        </select>
      </Labelled>
    </InlineForm>
  );
}

/** One click: the typed number goes, the web's own is used again; or a typed Truy lĩnh / truy thu is taken off. */
function OneClick({ person, month, edit }: EditProps & { edit: Extract<ReviewEdit, { kind: 'reset' | 'dropRetro' }> }) {
  const save = useSaveInput(month);
  const line = month.lines.find((l) => l.employeeId === person.employeeId);
  const input =
    edit.kind === 'reset' ? edit.input : { retro: (line?.inputs.retro ?? []).filter((r) => r.origin !== edit.origin) };
  const onClick = () =>
    save.mutate(
      { employeeId: person.employeeId, input },
      { onSuccess: () => toast.success(`Đã sửa cho ${person.name}`) },
    );
  return (
    <span className="flex flex-col gap-1">
      <button type="button" disabled={save.isPending} onClick={onClick} className={BUTTON}>
        {save.isPending ? 'Đang lưu…' : edit.label}
      </button>
      {save.error && (
        <span role="alert" className="text-xs text-red-600">
          {errorMessage(save.error)}
        </span>
      )}
    </span>
  );
}

/** The fix in place for one person, or nothing when the warning is fixed elsewhere. */
export function EditFor({ person, month }: EditProps) {
  const { edit } = person;
  if (!edit) return null;
  if (edit.kind === 'hours') return <HoursForm person={person} month={month} />;
  if (edit.kind === 'bank') return <BankForm person={person} month={month} />;
  if (edit.kind === 'email') return <EmailForm person={person} month={month} />;
  if (edit.kind === 'block') return <BlockForm person={person} month={month} />;
  return <OneClick person={person} month={month} edit={edit} />;
}
