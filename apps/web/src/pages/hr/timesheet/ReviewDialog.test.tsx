import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewDialog } from './ReviewDialog';
import type { TimesheetProblem } from './timesheetModel';

/** Rà soát chấm công as a to-do list; papers missing stay a reminder, never a block on closing (spec-giay-to-nghi.md). */

const missing: TimesheetProblem = {
  id: 'ga1',
  group: 'Cần xem',
  kind: 'paper',
  employeeId: 'e1',
  columnId: 'd1',
  text: 'Người A nghỉ Ốm có giấy BHXH 03/11–04/11, chưa có giấy tờ',
  absence: { absenceId: 'a1', year: 2026 },
};
const saturday: TimesheetProblem = {
  id: 'te2',
  group: 'Cần xử lý',
  kind: 'saturday',
  employeeId: 'e2',
  columnId: 'd5',
  day: '21/11',
  text: 'Người Thử A mới đi 0/2 thứ Bảy, chưa đủ định mức',
};
const overtime: TimesheetProblem = {
  id: 've3',
  group: 'Cần xem',
  kind: 'holidayOvertime',
  employeeId: 'e3',
  columnId: 'd9',
  day: '24/11',
  text: 'Phạm Vy: ngày 24/11 là ngày lễ nên có thể bị tính là làm thêm. Không đi làm thì sửa ô này.',
};

afterEach(cleanup);

function open(problems: TimesheetProblem[], over: { closableFrom?: string | null; peak?: number } = {}) {
  const onJump = vi.fn();
  const onLock = vi.fn();
  render(
    <ReviewDialog
      open
      periodName="T12/2026"
      problems={problems}
      onJump={onJump}
      onLock={onLock}
      onClose={() => undefined}
      isBusy={false}
      error={null}
      closableFrom={over.closableFrom ?? null}
      peak={over.peak}
    />,
  );
  return { onJump, onLock };
}

describe('the period review as a to-do list', () => {
  it('should say how many things are left before closing, with a bar', () => {
    // Act
    open([saturday, overtime], { peak: 3 });

    // Assert
    expect(screen.getByText('Trước khi chốt kỳ T12/2026: còn 1 việc')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('2');
    expect(screen.getByText('Còn 1 việc chưa làm')).toBeTruthy();
  });

  it('should put what must be done first and what is worth a look after, without jargon', () => {
    // Act
    open([overtime, saturday]);
    const todo = screen.getByRole('region', { name: 'Cần làm trước khi chốt' });
    const check = screen.getByRole('region', { name: 'Nên xem' });

    // Assert
    expect(todo.textContent).toContain('Người Thử A mới đi 0/2 thứ Bảy, chưa đủ định mức');
    expect(check.textContent).toContain('ngày 24/11 là ngày lễ');
    expect(document.body.textContent).not.toMatch(/Cần xử lý|Cần xem|OT /);
  });

  it('should take HR to the exact place with one clear button per line', async () => {
    // Arrange
    const { onJump } = open([saturday, overtime]);

    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Mở ô thứ Bảy' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mở ô 24/11' }));

    // Assert
    expect(onJump.mock.calls).toEqual([[saturday], [overtime]]);
  });

  it('should keep saying when the period can be closed while it is still running', () => {
    // Act
    open([saturday], { closableFrom: '25/12' });

    // Assert
    expect(screen.getByTestId('close-wait').textContent).toBe('Kỳ chưa hết. Chốt được từ 25/12.');
    expect((screen.getByRole('button', { name: 'Chốt kỳ' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('TC-GT-64: should list the absence missing papers and open its papers', async () => {
    // Arrange
    const { onJump } = open([missing]);
    const group = screen.getByRole('region', { name: 'Đơn nghỉ chưa có giấy tờ' });

    // Act
    await userEvent.click(within(group).getByRole('button', { name: 'Thêm giấy tờ' }));

    // Assert
    expect(group.textContent).toContain('Người A nghỉ Ốm có giấy BHXH 03/11–04/11, chưa có giấy tờ');
    expect(onJump).toHaveBeenCalledWith(missing);
  });

  it('TC-GT-65: should still let HR close the period with things left', async () => {
    // Arrange
    const { onLock } = open([missing, saturday]);

    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Chốt kỳ' }));

    // Assert
    expect(onLock).toHaveBeenCalledOnce();
  });
});
