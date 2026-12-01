import { EMPTY_MONTH_INPUTS, type EmployeeDto, type ReviewItem } from '@careers/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { spyOnApi } from '../../../test/apiSpy';
import { ME, month, open, person } from './payrollTestData';
import { profile } from './profiles/profileTestData';

/** Rà soát: the fixes made right where the warning is — each saves, reads the month again, and the warning goes. */

const warn = (code: string, employeeId: string, message: string, cell: ReviewItem['cell'] = null): ReviewItem => ({
  level: 'yellow',
  code,
  employeeId,
  cell,
  message,
});
const OT = warn('overtime-without-hours', 'nv-j', 'OT 1 ngày chưa có giờ làm thêm', 'overtimePay');
const bank = (id: string) => warn('missing-bank-account', id, 'Thiếu số tài khoản');
const EMAIL = warn('missing-payslip-email', 'nv-j', 'Thiếu email nhận phiếu lương');
const BLOCK: ReviewItem = { ...warn('missing-block', 'nv-j', 'Thiếu khối'), level: 'red' };
const KPI_TYPED = warn('override-differs', 'nv-j', '% KPI gõ 0% khác số tính 53,18%', 'kpiPercent');
const PAYOUT = warn(
  'leave-payout-typed',
  'nv-j',
  'Tiền phép chưa nghỉ gõ 500.000 thấp hơn số tính 1.050.000 (BLLĐ Đ.113 k3: trả đủ)',
  'otherIncome',
);
const STALE = warn(
  'retro-typed-stale',
  'nv-j',
  'Truy lĩnh / truy thu từ T09/2026: Khoản gõ đè không còn chênh lệch — đã bỏ qua',
  'netPay',
);

const NV_J: EmployeeDto = {
  id: 'nv-j',
  code: 'NV10',
  fullName: 'NV J',
  department: 'Kinh doanh',
  title: '',
  regionId: '5f0c1c8e-0000-4000-8000-000000000001',
  employment: 'official',
  staffKindId: null,
  joinedOn: '2026-01-05',
  officialOn: null,
  leftOn: null,
  openingLeave: 0,
  block: null,
  email: null,
  joinedOnConfirmed: true,
  officialOnConfirmed: false,
  leftOnConfirmed: false,
};

const panel = () => screen.findByRole('dialog', { name: 'Rà soát T10/2026' });
const saved = () => {
  const line = person({ employeeId: 'nv-j' });
  return spyOnApi('hrPayrollSaveInputs').mockResolvedValue({ inputs: line.inputs, line });
};

/** The month with the warnings first, then without them once it is read again. */
function months(first: readonly ReviewItem[], after: readonly ReviewItem[] = [], over = {}) {
  spyOnApi('hrMe').mockResolvedValue(ME);
  return spyOnApi('hrPayrollMonth')
    .mockResolvedValueOnce(month({ review: [...first], ...over }))
    .mockResolvedValue(month({ review: [...after], ...over }));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Rà soát: numbers typed in place', () => {
  it('should save the weekday overtime hours typed for the person and drop the warning', async () => {
    // Arrange
    months([OT]);
    const save = saved();
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();
    const row = within(dialog)
      .getByRole('link', { name: /Xem dòng lương/ })
      .getAttribute('href');

    // Act
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Giờ làm thêm ngày thường của NV J' }), {
      target: { value: '7,5' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    // Assert
    await waitFor(() => expect(save).toHaveBeenCalledWith('2026-10', 'nv-j', { overtimeHours: 7.5 }));
    await waitFor(() => expect(within(dialog).queryByText(/chưa nhập số giờ/)).toBeNull());
    expect(row).toContain('tinh=overtimePay&nguoi=nv-j');
  });

  it('should ask for the hours before saving nothing', async () => {
    // Arrange
    months([OT]);
    const save = saved();
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    // Assert
    expect(within(dialog).getByRole('alert').textContent).toBe('Nhập số giờ, ví dụ 8 hoặc 7,5.');
    expect(save).not.toHaveBeenCalled();
  });

  it('should give a typed % KPI back to the web with one click', async () => {
    // Arrange
    months([KPI_TYPED]);
    const save = saved();
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dùng số web tính (53,18%)' }));

    // Assert
    await waitFor(() => expect(save).toHaveBeenCalledWith('2026-10', 'nv-j', { kpiPercent: null }));
    await waitFor(() => expect(within(dialog).queryByText(/gõ tay 0%/)).toBeNull());
  });

  it('should give a typed leave payout back to the web with one click', async () => {
    // Arrange
    months([PAYOUT]);
    const save = saved();
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dùng số web tính (1.050.000đ)' }));

    // Assert
    await waitFor(() => expect(save).toHaveBeenCalledWith('2026-10', 'nv-j', { leavePayout: null }));
  });

  it('should take only the stale typed Truy lĩnh / truy thu off the person, keeping the others', async () => {
    // Arrange
    const kept = { origin: '2026-08', amount: 100_000, reason: 'Trả bù' };
    const stale = { origin: '2026-09', amount: 50_000, reason: 'Gõ đè' };
    const lines = [
      person({ employeeId: 'nv-j', fullName: 'NV J', inputs: { ...EMPTY_MONTH_INPUTS, retro: [kept, stale] } }),
    ];
    months([STALE], [], { lines });
    const save = saved();
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ khoản gõ tay' }));

    // Assert
    await waitFor(() => expect(save).toHaveBeenCalledWith('2026-10', 'nv-j', { retro: [kept] }));
  });
});

describe('Rà soát: the person fixed in place', () => {
  it('should add a bank account from the day the person joined, and drop the name from the count', async () => {
    // Arrange
    months([bank('nv-a'), bank('nv-j')], [bank('nv-j')]);
    const read = spyOnApi('hrPayrollProfile').mockResolvedValue({
      ...profile(),
      person: { ...profile().person, joinedOn: '2026-03-02' },
      bankAccounts: [],
    });
    const add = spyOnApi('hrPayrollAddBank').mockResolvedValue({
      id: 'b1',
      bank: 'VCB',
      last4: '6789',
      changedOn: '2026-03-02',
    });
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();
    fireEvent.click(within(dialog).getByText('Chưa có số tài khoản (2 người)'));
    const bulk = within(dialog)
      .getByRole('link', { name: /Mở Hồ sơ lương/ })
      .getAttribute('href');

    // Act
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Ngân hàng của NV A' }), { target: { value: 'VCB' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Số tài khoản của NV A' }), {
      target: { value: '0123 456 789' },
    });
    fireEvent.click(
      within(within(dialog).getByRole('form', { name: 'Số tài khoản của NV A' })).getByRole('button', { name: 'Lưu' }),
    );

    // Assert
    await waitFor(() =>
      expect(add).toHaveBeenCalledWith('nv-a', { bank: 'VCB', accountNumber: '0123456789', changedOn: '2026-03-02' }),
    );
    expect(read).toHaveBeenCalledWith('nv-a');
    expect(await within(dialog).findByText('NV J chưa có số tài khoản')).toBeTruthy();
    expect(bulk).toMatch(/^\/hr\/luong\/ho-so\?ky=2026-10&quay-lai=/);
  });

  it('should not send an account number that is not 6–19 digits', async () => {
    // Arrange
    months([bank('nv-j')]);
    const add = spyOnApi('hrPayrollAddBank');
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Ngân hàng của NV J' }), { target: { value: 'VCB' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Số tài khoản của NV J' }), {
      target: { value: '12ab' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    // Assert
    expect(within(dialog).getByRole('alert').textContent).toBe('Số tài khoản gồm 6–19 chữ số.');
    expect(add).not.toHaveBeenCalled();
  });

  it('should save the payslip email on the person, the other fields as they are', async () => {
    // Arrange
    months([EMAIL]);
    spyOnApi('hrEmployees').mockResolvedValue([NV_J]);
    const update = spyOnApi('hrUpdateEmployee').mockResolvedValue({ ...NV_J, email: 'nvj@congty.vn' });
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Email nhận phiếu lương của NV J' }), {
      target: { value: 'nvj@congty.vn' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    // Assert
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        'nv-j',
        expect.objectContaining({ code: 'NV10', fullName: 'NV J', joinedOn: '2026-01-05', email: 'nvj@congty.vn' }),
      ),
    );
    await waitFor(() => expect(within(dialog).queryByText(/chưa có email/)).toBeNull());
  });

  it('should save the block picked for the person and drop the task', async () => {
    // Arrange
    months([BLOCK]);
    spyOnApi('hrEmployees').mockResolvedValue([NV_J]);
    const update = spyOnApi('hrUpdateEmployee').mockResolvedValue({ ...NV_J, block: 'KD' });
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Khối của NV J' }), { target: { value: 'KD' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    // Assert
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith('nv-j', expect.objectContaining({ code: 'NV10', block: 'KD' })),
    );
    expect(await within(dialog).findByText('Xong hết, có thể Duyệt')).toBeTruthy();
  });
});

describe('Rà soát on an approved month', () => {
  it('should show the links only, never a form or a one-click fix', async () => {
    // Arrange
    const approved = { status: 'approved' as const, approval: { no: 1, at: '2026-11-05T09:20:00.000Z', by: 'HR' } };
    months([OT, bank('nv-j'), EMAIL, KPI_TYPED, PAYOUT], [OT, bank('nv-j'), EMAIL, KPI_TYPED, PAYOUT], approved);
    open('/hr/luong?ky=2026-10&rs=1');

    // Act
    const dialog = await panel();

    // Assert
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /Lưu|Dùng số web tính|Đúng/ })).toBeNull();
    expect(within(dialog).getAllByRole('link', { name: /Xem dòng lương/ }).length).toBeGreaterThan(0);
  });
});
