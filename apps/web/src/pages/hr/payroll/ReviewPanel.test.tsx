import type { EmployeeDto, ReviewItem } from '@careers/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { spyOnApi } from '../../../test/apiSpy';
import { ME, month, open, person } from './payrollTestData';

/** Rà soát as HR's to-do list: dates confirmed and % KPI typed in place, the news folded away, a bar of what is left. */

const date = (employeeId: string, message: string): ReviewItem => ({
  level: 'red',
  code: 'unconfirmed-date',
  employeeId,
  cell: null,
  message,
});
const OFFICIAL = date('nv-a', 'Ngày chính thức 02/10/2026 chưa được HR xác nhận');
const JOINED = date('nv-j', 'Ngày vào 01/10/2026 chưa được HR xác nhận');
const KPI: ReviewItem = {
  level: 'red',
  code: 'kpi-missing',
  employeeId: 'nv-j',
  cell: 'kpiPercent',
  message: 'Chưa gõ % KPI',
};
const PROVISIONAL: ReviewItem = {
  level: 'yellow',
  code: 'insurance-provisional',
  employeeId: 'nv-a',
  cell: 'socialBase',
  message: 'BH tháng 10 tính tạm từ kỳ công chưa chốt',
};
const UNION: ReviewItem = {
  level: 'yellow',
  code: 'union-fund-off',
  employeeId: null,
  cell: null,
  message: 'KPCĐ đang tắt: Luật Công đoàn 2024 Đ.29 quy định doanh nghiệp đóng 2% quỹ lương đóng BHXH',
};
const BANK: ReviewItem = {
  level: 'yellow',
  code: 'missing-bank-account',
  employeeId: 'nv-j',
  cell: null,
  message: 'Thiếu số tài khoản',
};

const employee = (over: Partial<EmployeeDto>): EmployeeDto => ({
  id: 'nv-a',
  code: 'NV01',
  fullName: 'NV A',
  department: 'Hành chính',
  title: '',
  regionId: '5f0c1c8e-0000-4000-8000-000000000001',
  employment: 'official',
  staffKindId: null,
  joinedOn: '2026-01-05',
  officialOn: '2026-10-02',
  leftOn: null,
  openingLeave: 0,
  block: 'BO',
  email: null,
  joinedOnConfirmed: true,
  officialOnConfirmed: false,
  leftOnConfirmed: false,
  ...over,
});
const PEOPLE = [
  employee({}),
  employee({
    id: 'nv-j',
    code: 'NV10',
    fullName: 'NV J',
    joinedOn: '2026-10-01',
    officialOn: null,
    joinedOnConfirmed: false,
  }),
];

const panel = () => screen.findByRole('dialog', { name: 'Rà soát T10/2026' });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Rà soát: what is left before Duyệt', () => {
  it('should say how many tasks are left, with a bar, and never the old red/yellow words or the codes', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [OFFICIAL, JOINED, KPI, BANK, UNION] }));
    spyOnApi('hrEmployees').mockResolvedValue(PEOPLE);

    // Act
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Assert
    expect(within(dialog).getByText('Trước khi duyệt lương T10/2026: còn 3 việc')).toBeTruthy();
    expect(within(dialog).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
    expect(within(dialog).getByText('Xác nhận ngày (2 người)')).toBeTruthy();
    expect(within(dialog).getByText('Điền % KPI (1 người)')).toBeTruthy();
    expect(within(dialog).getByText('NV J chưa có số tài khoản')).toBeTruthy();
    expect(dialog.textContent).not.toMatch(/Đỏ|Vàng|NV01|NV10|Đã xem/);
  });

  it('should say all is done and open Duyệt from there when nothing is left to do', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [BANK] }));
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    expect(within(dialog).getByText('Xong hết, có thể Duyệt')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Duyệt' }));

    // Assert
    expect(await screen.findByRole('dialog', { name: 'Duyệt bảng lương T10/2026' })).toBeTruthy();
  });

  it('should keep the news folded under one line until HR opens it', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [PROVISIONAL, UNION] }));
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();
    const news = within(dialog).getByRole('region', { name: 'Thông tin, không cần làm gì' });
    const fold = news.querySelector('details');
    const wasOpen = fold?.open;

    // Act
    fireEvent.click(within(news).getByText('Xem 2 thông tin'));

    // Assert
    expect(wasOpen).toBe(false);
    expect(fold?.open).toBe(true);
    expect(
      within(news).getByText('Công ty đang không đóng kinh phí công đoàn (2%). Đổi trong Cấu hình nếu cần.'),
    ).toBeTruthy();
    expect(news.textContent).toContain('Bảo hiểm tháng 10 của NV A đang tính tạm, tự cập nhật khi chốt công tháng sau');
    expect(within(news).getByRole('button', { name: 'Căn cứ' }).getAttribute('title')).toBe(UNION.message);
  });
});

describe('Rà soát: confirming dates in place', () => {
  it('should confirm one date with "Đúng", keeping the person as they are, and drop it once the month is read again', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    const read = spyOnApi('hrPayrollMonth')
      .mockResolvedValueOnce(month({ review: [OFFICIAL, JOINED] }))
      .mockResolvedValue(month({ review: [JOINED] }));
    spyOnApi('hrEmployees').mockResolvedValue(PEOPLE);
    const save = spyOnApi('hrUpdateEmployee').mockResolvedValue(employee({ officialOnConfirmed: true }));
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();
    const yes = await within(dialog).findByRole('button', { name: 'Đúng: Chính thức của NV A là 02/10/2026' });
    await waitFor(() => expect((yes as HTMLButtonElement).disabled).toBe(false));

    // Act
    fireEvent.click(yes);

    // Assert
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith(
      'nv-a',
      expect.objectContaining({ code: 'NV01', fullName: 'NV A', officialOn: '2026-10-02', officialOnConfirmed: true }),
    );
    expect(save.mock.calls[0]?.[1]).not.toHaveProperty('joinedOnConfirmed');
    await waitFor(() => expect(within(dialog).queryByText('02/10/2026')).toBeNull());
    expect(read.mock.calls.length).toBeGreaterThan(1);
    expect(within(dialog).getByText('Xác nhận ngày (1 người)')).toBeTruthy();
  });

  it('should confirm every date with "Xác nhận tất cả", one save per person', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth')
      .mockResolvedValueOnce(month({ review: [OFFICIAL, JOINED] }))
      .mockResolvedValue(month({ review: [] }));
    spyOnApi('hrEmployees').mockResolvedValue(PEOPLE);
    const save = spyOnApi('hrUpdateEmployee').mockResolvedValue(employee({}));
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();
    await within(dialog).findByRole('button', { name: /Đúng: Vào làm của NV J/ });

    // Act
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận tất cả' }));

    // Assert
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save).toHaveBeenCalledWith('nv-a', expect.objectContaining({ officialOnConfirmed: true }));
    expect(save).toHaveBeenCalledWith('nv-j', expect.objectContaining({ joinedOnConfirmed: true }));
    expect(await within(dialog).findByText('Không có gì cần làm hay cần kiểm tra.')).toBeTruthy();
  });

  it('should not confirm a date that changed in Chấm công since, and say to look with Sửa', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [OFFICIAL] }));
    spyOnApi('hrEmployees').mockResolvedValue([employee({ officialOn: '2026-10-09' })]);
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    const reason = await within(dialog).findByText(/đã khác ngày này/);

    // Assert
    expect(reason).toBeTruthy();
    expect((within(dialog).getByRole('button', { name: /^Đúng:/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByRole('link', { name: 'Sửa' }).getAttribute('href')).toBe(
      `/hr/cham-cong/nhan-vien?nv=nv-a&quay-lai=${encodeURIComponent('/hr/luong?ky=2026-10&rs=1')}`,
    );
  });
});

describe('Rà soát: % KPI in place', () => {
  it('should save the % typed for the person and read the month again', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    const read = spyOnApi('hrPayrollMonth')
      .mockResolvedValueOnce(month({ review: [KPI] }))
      .mockResolvedValue(month({ review: [] }));
    const line = person({ employeeId: 'nv-j', fullName: 'NV J', code: 'NV10' });
    const save = spyOnApi('hrPayrollSaveInputs').mockResolvedValue({ inputs: line.inputs, line });
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.change(within(dialog).getByRole('textbox', { name: '% KPI của NV J' }), { target: { value: '80,5' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    // Assert
    await waitFor(() => expect(save).toHaveBeenCalledWith('2026-10', 'nv-j', { kpiPercent: 0.805 }));
    await waitFor(() => expect(read.mock.calls.length).toBeGreaterThan(1));
    expect(await within(dialog).findByText('Xong hết, có thể Duyệt')).toBeTruthy();
  });

  it('should ask for a number before saving an empty % KPI', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [KPI] }));
    const save = spyOnApi('hrPayrollSaveInputs');
    open('/hr/luong?ky=2026-10&rs=1');
    const dialog = await panel();

    // Act
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    // Assert
    expect(within(dialog).getByRole('alert').textContent).toBe('Nhập % KPI, ví dụ 80.');
    expect(save).not.toHaveBeenCalled();
  });
});
