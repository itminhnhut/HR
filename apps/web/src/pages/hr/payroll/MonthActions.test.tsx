import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type PayrollMonthDto } from '../../../api';
import { spyOnApi } from '../../../test/apiSpy';
import { address, ME, month, open, person } from './payrollTestData';

/** Month status, Duyệt, Mở lại, Đã chuyển khoản and Rà soát (spec 11.2–11.4). Cases: L-E01–L-E09, L-L19, L-M01–L-M05. */

const RED = {
  level: 'red',
  code: 'closing-unconfirmed',
  employeeId: null,
  cell: null,
  message: 'Tháng đầu trên web: xác nhận lại lần chốt kỳ công',
} as const;
const YELLOW = {
  level: 'yellow',
  code: 'override-differs',
  employeeId: 'nv-j',
  cell: 'kpiPercent',
  message: '% KPI gõ 0% khác số tính 53,18%',
} as const;
const APPROVED: Partial<PayrollMonthDto> = {
  status: 'approved',
  approval: { no: 1, at: '2026-11-05T09:20:00.000Z', by: 'Phòng Nhân sự' },
};

const BACK = `quay-lai=${encodeURIComponent('/hr/luong?ky=2026-10&rs=1')}`;
const header = () => screen.getByRole('region', { name: 'Trạng thái tháng' });
const button = (name: RegExp | string) => within(header()).queryByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-08T03:00:00.000Z'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the month status and its buttons', () => {
  it('L-E01: should show Nháp with only Duyệt on a draft', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month());

    // Act
    open('/hr/luong?ky=2026-10');

    // Assert
    expect(await screen.findByText(/^Nháp · tính lúc/)).toBeTruthy();
    expect(screen.getByText('Chi trả 05/11/2026')).toBeTruthy();
    expect((button('Duyệt') as HTMLButtonElement).disabled).toBe(false);
    expect(button('Mở lại')).toBeNull();
    expect(button('Đã chuyển khoản')).toBeNull();
  });

  it('L-M03, L-M05: should show Đã duyệt lần N with Mở lại and Đã chuyển khoản on an approved month', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month(APPROVED));

    // Act
    open('/hr/luong?ky=2026-10');

    // Assert
    expect(await screen.findByText('Đã duyệt lần 1 · 16:20 05/11 · bởi Phòng Nhân sự')).toBeTruthy();
    expect(button('Duyệt')).toBeNull();
    expect(button('Mở lại')).toBeTruthy();
    expect(button('Đã chuyển khoản')).toBeTruthy();
  });

  it('L-E08: should show Đã chuyển khoản dd/mm and no action on a paid month', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ ...APPROVED, status: 'paid', paidOn: '2026-11-06' }));

    // Act
    open('/hr/luong?ky=2026-10');

    // Assert
    expect(await screen.findByText('Đã chuyển khoản 06/11')).toBeTruthy();
    expect(button('Duyệt')).toBeNull();
    expect(button('Mở lại')).toBeNull();
    expect(button('Đã chuyển khoản')).toBeNull();
  });

  it('L-E02: should disable Duyệt with a hint for an HR without the approve right', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue({ ...ME, canApprovePayroll: false });
    spyOnApi('hrPayrollMonth').mockResolvedValue(month());

    // Act
    open('/hr/luong?ky=2026-10');

    // Assert
    const approve = (await within(await screen.findByRole('region', { name: 'Trạng thái tháng' })).findByRole(
      'button',
      { name: 'Duyệt' },
    )) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    expect(screen.getByText('Cần quyền Duyệt lương')).toBeTruthy();
  });

  it('L-E02: should disable Mở lại for an HR without the approve right, and still allow Đã chuyển khoản', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue({ ...ME, canApprovePayroll: false });
    spyOnApi('hrPayrollMonth').mockResolvedValue(month(APPROVED));

    // Act
    open('/hr/luong?ky=2026-10');

    // Assert
    await screen.findByText(/^Đã duyệt lần 1 ·/);
    expect((button('Mở lại') as HTMLButtonElement).disabled).toBe(true);
    expect((button('Đã chuyển khoản') as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('Duyệt', () => {
  it('L-M01: should keep "Duyệt" in the dialog off until HR says they saw the tasks left, then approve', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [RED, YELLOW] }));
    const approve = spyOnApi('hrPayrollApprove').mockResolvedValue(month({ ...APPROVED, review: [RED, YELLOW] }));
    open('/hr/luong?ky=2026-10');

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Duyệt tháng' }) as HTMLButtonElement;
    const wasDisabled = confirm.disabled;
    // F21: plain words, the pay date leads to where it is changed, Rà soát opens from the tick's row.
    expect(within(dialog).getByText(/số của tháng này được khoá lại và không tự đổi nữa/)).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'Đổi ›' }).getAttribute('href')).toBe(
      '/hr/luong/cau-hinh?ky=2026-10&muc=quy-tac&khoa=quy-tac.ngay-chi-tra',
    );
    expect(within(dialog).getByRole('button', { name: 'Mở Rà soát ›' })).toBeTruthy();
    expect(within(dialog).getByText('Còn 1 việc chưa làm')).toBeTruthy();
    expect(within(dialog).getByText('Tháng đầu dùng web: kiểm tra lại bảng chấm công đã chốt')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Tôi đã xem, vẫn duyệt' }));
    fireEvent.click(confirm);

    // Assert
    expect(wasDisabled).toBe(true);
    expect(dialog.textContent).not.toMatch(/đỏ|vàng/);
    await waitFor(() => expect(approve).toHaveBeenCalledWith(2026, 10, { acknowledgedRed: true }));
    expect(await screen.findByText('Đã duyệt lần 1 · 16:20 05/11 · bởi Phòng Nhân sự')).toBeTruthy();
  });

  it('L-L19: should approve straight away when only yellow warnings are left', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [YELLOW] }));
    open('/hr/luong?ky=2026-10');

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt' }));
    const dialog = await screen.findByRole('dialog');

    // Assert
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    expect((within(dialog).getByRole('button', { name: 'Duyệt tháng' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('should say why Duyệt failed and keep the dialog open', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month());
    spyOnApi('hrPayrollApprove').mockRejectedValue(new ApiError(409, 'T10/2026 đã duyệt, không duyệt lại được.'));
    open('/hr/luong?ky=2026-10');

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Duyệt tháng' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'T10/2026 đã duyệt, không duyệt lại được.');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('Mở lại', () => {
  it('L-E09, L-M03: should ask a reason before Mở lại and send it', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month(APPROVED));
    const reopen = spyOnApi('hrPayrollReopen').mockResolvedValue(month());
    open('/hr/luong?ky=2026-10');

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Mở lại' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Mở lại tháng' }) as HTMLButtonElement;
    const wasDisabled = confirm.disabled;
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Lý do mở lại/ }), {
      target: { value: ' Sửa KPI NV J ' },
    });
    fireEvent.click(confirm);

    // Assert
    expect(wasDisabled).toBe(true);
    expect(within(dialog).getByText(/Bản duyệt lần 1 · 16:20 05\/11 · bởi Phòng Nhân sự/)).toBeTruthy();
    await waitFor(() => expect(reopen).toHaveBeenCalledWith(2026, 10, { reason: 'Sửa KPI NV J' }));
    expect(await screen.findByText(/^Nháp · tính lúc/)).toBeTruthy();
  });
});

describe('Đã chuyển khoản', () => {
  it('L-M05: should start the transfer day on the pay date and mark the month paid', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month(APPROVED));
    const markPaid = spyOnApi('hrPayrollMarkPaid').mockResolvedValue(
      month({ ...APPROVED, status: 'paid', paidOn: '2026-11-05' }),
    );
    open('/hr/luong?ky=2026-10');

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Đã chuyển khoản' }));
    const dialog = await screen.findByRole('dialog');
    const startDay = within(dialog).getByRole('button', { name: 'Ngày chuyển khoản' }).textContent;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đánh dấu đã chuyển khoản' }));

    // Assert
    expect(startDay).toContain('05/11/2026');
    await waitFor(() => expect(markPaid).toHaveBeenCalledWith(2026, 10, { paidOn: '2026-11-05' }));
    expect(await screen.findByText('Đã chuyển khoản 05/11')).toBeTruthy();
  });
});

describe('Rà soát', () => {
  it('L-L19: should list what is left to do first, then what to look at, each opening the place that fixes it', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [RED, YELLOW] }));
    open('/hr/luong?ky=2026-10');
    // F06: what to do and what to look at are counted apart on the button.
    const chips = await within(await screen.findByRole('region', { name: 'Trạng thái tháng' })).findByRole('button', {
      name: /Rà soát/,
    });

    // Act
    fireEvent.click(chips);
    const dialog = await screen.findByRole('dialog');
    const todo = within(dialog).getByRole('region', { name: 'Cần làm trước khi duyệt' });
    const check = within(dialog).getByRole('region', { name: 'Nên kiểm tra' });
    fireEvent.click(within(check).getByRole('link', { name: /Xem dòng lương/ }));

    // Assert
    expect(within(chips).getByTitle('1 việc cần làm trước khi duyệt').textContent).toBe('1');
    expect(within(chips).getByTitle('1 mục nên kiểm tra').textContent).toBe('1');
    expect(todo.textContent).toContain('Tháng đầu dùng web: kiểm tra lại bảng chấm công đã chốt');
    expect(check.textContent).toContain('NV J: % KPI gõ tay 0% khác số web tính 53,18%');
    await waitFor(() => expect(address()).toBe(`/hr/luong?ky=2026-10&nv=nv-j&tinh=kpiPercent&nguoi=nv-j&${BACK}`));
  });

  it("should link a Khối warning to the person's form in Chấm công → Nhân viên", async () => {
    // Arrange
    const missing = {
      level: 'red',
      code: 'missing-block',
      employeeId: 'nv-j',
      cell: null,
      message: 'Thiếu khối',
    } as const;
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(
      month({
        lines: [person({ employeeId: 'nv-j', fullName: 'NV J', code: 'NV10', block: null })],
        review: [missing],
      }),
    );
    open('/hr/luong?ky=2026-10');

    // Act
    fireEvent.click(await screen.findByRole('button', { name: /Rà soát/ }));
    const dialog = await screen.findByRole('dialog');
    const link = within(dialog).getByRole('link', { name: /Chọn khối/ });

    // Assert
    expect(within(dialog).getByText('NV J chưa có khối (BO hay KD)')).toBeTruthy();
    expect(link.getAttribute('href')).toBe(`/hr/cham-cong/nhan-vien?nv=nv-j&khoi=none&${BACK}`);
  });

  it('should say an open month of the tax year and a typed leave payout in plain words', async () => {
    // Arrange
    const openMonth = {
      level: 'yellow',
      code: 'year-open-month',
      employeeId: null,
      cell: null,
      message: 'Tháng 9 chưa duyệt — số cộng dồn năm đang lấy bản nháp',
    } as const;
    const typed = {
      level: 'yellow',
      code: 'leave-payout-typed',
      employeeId: 'nv-j',
      cell: 'otherIncome',
      message:
        'Tiền phép chưa nghỉ gõ 500.000 thấp hơn số tính 1.050.000 (BLLĐ Đ.113 k3: trả đủ tiền lương cho những ngày chưa nghỉ)',
    } as const;
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [openMonth, typed] }));
    open('/hr/luong?ky=2026-10');

    // Act
    fireEvent.click(await screen.findByRole('button', { name: /Rà soát/ }));
    const dialog = await screen.findByRole('dialog');

    // Assert
    expect(within(dialog).getByText('Tháng 9 chưa duyệt')).toBeTruthy();
    expect(
      within(dialog)
        .getByRole('link', { name: /Mở tháng 9/ })
        .getAttribute('href'),
    ).toBe(`/hr/luong?ky=2026-09&${BACK}`);
    expect(
      within(dialog).getByText('Tiền phép chưa nghỉ của NV J đang gõ tay 500.000đ (web tính 1.050.000đ)'),
    ).toBeTruthy();
    const link = within(dialog).getByRole('link', { name: /Xem tiền phép/ });
    expect(link.getAttribute('href')).toBe(`/hr/luong?ky=2026-10&nv=nv-j&${BACK}`);
    expect(within(dialog).getByRole('button', { name: 'Căn cứ' }).getAttribute('title')).toContain('BLLĐ Đ.113 k3');
    expect(dialog.textContent).not.toMatch(/year-open-month|leave-payout-typed|BLLĐ/);
  });

  it('should say there is nothing to review on a clean month', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month());
    open('/hr/luong?ky=2026-10');

    // Act
    fireEvent.click(await screen.findByRole('button', { name: /Rà soát/ }));

    // Assert
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Không có gì cần làm hay cần kiểm tra.')).toBeTruthy();
    expect(within(dialog).getByText('Xong hết, có thể Duyệt')).toBeTruthy();
  });
});
