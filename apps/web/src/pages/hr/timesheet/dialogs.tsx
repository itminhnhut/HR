import type { TimesheetRowDto } from '@careers/shared';
import { Check, LockOpen, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../../../vendor/shadcn-grid/components/ui/dialog';
import { Input } from '../../../vendor/shadcn-grid/components/ui/input';
import { errorMessage } from '../parts';

const OUTLINE = 'ts-field rounded-md border bg-white px-4 text-sm font-medium hover:bg-slate-50';
const PRIMARY = 'ts-field inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-4 text-sm font-medium text-white disabled:opacity-50';

export function Field({ label, error, isRequired = false, children }: { label: string; error?: string; isRequired?: boolean; children: React.ReactNode }) {
  return (
    <label data-invalid={error ? '' : undefined} className="flex flex-col gap-1.5 text-sm font-medium">
      <span>{label}{isRequired && <span aria-hidden="true" className="text-red-600"> *</span>}</span>
      {children}
      {error && <span className="text-xs font-normal text-red-600">{error}</span>}
    </label>
  );
}

/** Asks before something is deleted. The safe answer holds the focus, so a stray Enter cancels. */
export function ConfirmDialog({ open, title, confirmLabel = 'Xoá', isBusy = false, onCancel, onConfirm }: { open: boolean; title: string; confirmLabel?: string; isBusy?: boolean; onCancel: () => void; onConfirm: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent initialFocus={cancel} className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <DialogFooter>
          <button ref={cancel} type="button" onClick={onCancel} className={OUTLINE}>Huỷ</button>
          <button type="button" disabled={isBusy} onClick={onConfirm} className="ts-field inline-flex items-center justify-center gap-2 rounded-md bg-red-600 px-4 text-sm font-medium text-white disabled:opacity-50"><Trash2 className="size-4" />{confirmLabel}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReopenDialog({ open, onClose, onReopen, isBusy, error }: { open: boolean; onClose: () => void; onReopen: (reason: string) => void; isBusy: boolean; error: unknown }) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Mở lại kỳ đã chốt</DialogTitle></DialogHeader>
        <Field label="Lý do mở lại">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="vd: Sửa sai công ngày 03/11" />
        </Field>
        {!!error && <p role="alert" className="m-0 text-sm text-red-600">{errorMessage(error)}</p>}
        <DialogFooter>
          <button type="button" onClick={onClose} className={OUTLINE}>Huỷ</button>
          <button type="button" disabled={!reason.trim() || isBusy} onClick={() => onReopen(reason.trim())} className={PRIMARY}>
            <LockOpen className="size-4" />
            Mở lại
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AdjustmentList({ row, isBusy, onRemove }: { row: TimesheetRowDto; isBusy: boolean; onRemove: (id: string) => void }) {
  const [askingId, setAskingId] = useState<string | null>(null);
  const asking = row.adjustments.find((a) => a.id === askingId);
  if (row.adjustments.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
      {row.adjustments.map((a) => (
        <li key={a.id} className="flex items-center gap-2 rounded-md bg-slate-50 px-2 py-1.5">
          <span className="font-semibold text-red-600 tabular-nums">{a.amount > 0 ? '+' : ''}{String(a.amount).replace('.', ',')}</span>
          <span className="min-w-0 flex-1">{a.reason} · {a.isRecurring ? 'Mỗi kỳ' : 'Chỉ kỳ này'} · {a.createdBy}</span>
          <button type="button" aria-label={`Bỏ điều chỉnh ${a.reason}`} disabled={isBusy} onClick={() => setAskingId(a.id)} className="rounded p-1 text-red-600 hover:bg-red-50"><Trash2 className="size-4" /></button>
        </li>
      ))}
      <ConfirmDialog
        open={!!asking}
        title="Bỏ điều chỉnh này?"
        confirmLabel="Bỏ điều chỉnh"
        isBusy={isBusy}
        onCancel={() => setAskingId(null)}
        onConfirm={() => {
          if (asking) onRemove(asking.id);
          setAskingId(null);
        }}
      />
    </ul>
  );
}

function RecurringChoice({ isRecurring, onChange }: { isRecurring: boolean; onChange: (next: boolean) => void }) {
  return (
    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0 text-sm font-medium">
      <legend className="mb-1.5 p-0">Áp dụng</legend>
      <div className="flex gap-1">
        {([[true, 'Mỗi kỳ'], [false, 'Chỉ kỳ này']] as const).map(([v, label]) => (
          <button key={label} type="button" aria-pressed={isRecurring === v} onClick={() => onChange(v)} className={`ts-field flex-1 rounded-md border px-2 text-sm font-medium whitespace-nowrap ${isRecurring === v ? 'border-blue-600 bg-blue-600 text-white' : 'bg-white hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>
    </fieldset>
  );
}

export function AdjustDialog({ row, onClose, onAdd, onRemove, isBusy, error }: {
  row: TimesheetRowDto | null;
  onClose: () => void;
  onAdd: (input: { amount: number; reason: string; isRecurring: boolean }) => void;
  onRemove: (adjustmentId: string) => void;
  isBusy: boolean;
  error: unknown;
}) {
  const amountBox = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [isRecurring, setIsRecurring] = useState(true);
  const value = Number(amount.replace(',', '.'));
  const isAmountOk = Number.isFinite(value) && value !== 0 && Number.isInteger(value * 2);
  const submit = () => {
    onAdd({ amount: value, reason: reason.trim(), isRecurring });
    setAmount('');
    setReason('');
  };
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent initialFocus={amountBox} className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Điều chỉnh công: {row?.fullName}</DialogTitle></DialogHeader>
        {row && <AdjustmentList row={row} isBusy={isBusy} onRemove={onRemove} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Số công (+ cộng, − trừ)" error={amount.trim() && !isAmountOk ? 'Nhập bội số của 0,5, như -0,5 hoặc 1' : undefined}>
            <Input ref={amountBox} aria-label="Số công" value={amount} placeholder="-0,5" onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <RecurringChoice isRecurring={isRecurring} onChange={setIsRecurring} />
        </div>
        <Field label="Lý do">
          <Input aria-label="Lý do" value={reason} placeholder="vd: Sáng thứ 6 vào lúc 9:30" onChange={(e) => setReason(e.target.value)} />
        </Field>
        {!!error && <p role="alert" className="m-0 text-sm text-red-600">{errorMessage(error)}</p>}
        <DialogFooter>
          <button type="button" onClick={onClose} className={OUTLINE}>Đóng</button>
          <button type="button" disabled={!isAmountOk || !reason.trim() || isBusy} onClick={submit} className={PRIMARY}>
            <Check className="size-4" />
            Lưu
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
