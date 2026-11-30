import { useDepartments } from '../../timesheet/queries';
import { NumberInput } from '../profiles/profileParts';

/**
 * "Ngưỡng tính hoa hồng KPI" (chốt 30/11/2026): the departments picked from Chấm công's list, plus any the setting
 * already names, and the KPI % from which (20) is paid. It hands back `{ departments, threshold }` as the API stores it.
 */

const PILL =
  'ts-field inline-flex cursor-pointer items-center gap-2 rounded-md border bg-white px-3 text-sm font-medium has-[:checked]:border-blue-500 has-[:checked]:bg-blue-50 has-[:checked]:text-blue-800';

interface Commission {
  departments: string[];
  threshold: number | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function commissionOf(value: unknown): Commission {
  const record = isRecord(value) ? value : {};
  const list: unknown = record.departments;
  const departments = Array.isArray(list) ? list.filter((d): d is string => typeof d === 'string') : [];
  return { departments, threshold: typeof record.threshold === 'number' ? record.threshold : null };
}

/** 0,6 → 60 and back, without float noise. */
const toPercent = (v: number | null) => (v === null ? null : Math.round(v * 1e6) / 1e4);
const fromPercent = (v: number | null) => (v === null ? null : Math.round(v * 1e4) / 1e6);

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi');

/** Chấm công's departments, then those the setting names that the list no longer has. */
function offered(known: readonly string[], chosen: readonly string[]): string[] {
  const missing = chosen.filter((c) => !known.some((k) => sameName(k, c)));
  return [...known, ...missing];
}

export function CommissionEditor(p: { value: unknown; onChange: (next: unknown) => void }) {
  const value = commissionOf(p.value);
  const known = useDepartments().data?.map((d) => d.name) ?? [];
  const isOn = (name: string) => value.departments.some((d) => sameName(d, name));
  const toggle = (name: string, on: boolean) => {
    const departments = on ? [...value.departments, name] : value.departments.filter((d) => !sameName(d, name));
    p.onChange({ ...value, departments });
  };
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Phòng ban áp dụng" className="flex max-h-64 flex-wrap gap-2 overflow-y-auto">
        {offered(known, value.departments).map((name) => (
          <label key={name} className={PILL}>
            <input
              type="checkbox"
              checked={isOn(name)}
              onChange={(e) => toggle(name, e.target.checked)}
              className="size-4 accent-blue-600"
            />
            <span>{name}</span>
          </label>
        ))}
      </div>
      <span className="flex items-center gap-1.5">
        <NumberInput
          label="Ngưỡng KPI (%)"
          value={toPercent(value.threshold)}
          step={1}
          onChange={(v) => p.onChange({ ...value, threshold: fromPercent(v) })}
        />
        <span className="text-sm text-slate-500">%</span>
      </span>
      <p className="m-0 text-xs text-slate-600">
        Người thuộc phòng đã chọn có % KPI dưới ngưỡng thì hoa hồng (20) = 0; từ ngưỡng trở lên trả đủ.
      </p>
    </div>
  );
}
