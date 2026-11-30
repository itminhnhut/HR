import type { DepartmentDto, PayrollSettingsMonthDto } from '@careers/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spyOnApi } from '../../../../test/apiSpy';
import { ME, month, open } from '../payrollTestData';
import { LIST } from '../profiles/profileTestData';

/**
 * Ngưỡng tính hoa hồng KPI in Cấu hình › Quy tắc (company rule, chốt 30/11/2026): HR picks the departments from the
 * department list of Chấm công and types the threshold as a %.
 */

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-26T03:00:00.000Z'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const KEY = 'quy-tac.nguong-hoa-hong';
const LABEL = 'Ngưỡng tính hoa hồng KPI';

const VIEW = (monthKey: string): PayrollSettingsMonthDto => ({
  month: monthKey,
  payDate: '2026-12-05',
  insuranceDate: `${monthKey}-01`,
  lines: [{ key: KEY, label: LABEL, area: 'quy-tac', readOn: monthKey, inForce: null, overrides: 0, rows: [] }],
});

const department = (id: string, name: string): DepartmentDto => ({ id, name, employees: 2 });

function answerReads() {
  spyOnApi('hrMe').mockResolvedValue(ME);
  spyOnApi('hrPayrollMonth').mockResolvedValue(month());
  spyOnApi('hrPayrollProfiles').mockResolvedValue(LIST);
  spyOnApi('hrRegions').mockResolvedValue([]);
  spyOnApi('hrDepartments').mockResolvedValue([
    department('d1', 'Sales Engineering'),
    department('d2', 'Marketing'),
    department('d3', 'Kế Toán'),
  ]);
  spyOnApi('hrPayrollSettingsMonth').mockImplementation(async (m) => VIEW(m));
}

describe('Ngưỡng tính hoa hồng KPI in Cấu hình', () => {
  it('should show the default departments and threshold', async () => {
    // Arrange
    answerReads();

    // Act
    open('/hr/luong/cau-hinh?muc=quy-tac');

    // Assert
    expect(await screen.findByText(LABEL)).toBeTruthy();
    expect(screen.getAllByText('Phòng Sales Engineering, Pre-Sale · Ngưỡng 60%').length).toBeGreaterThan(0);
  });

  it('should save the departments picked from the list and the threshold typed as a %', async () => {
    // Arrange
    answerReads();
    const add = spyOnApi('hrPayrollAddSetting').mockImplementation(async (input) => ({
      setting: {
        id: 'st-new',
        key: KEY,
        employeeId: null,
        from: '2026-11',
        value: input.value,
        stop: false,
        supersededBy: null,
        source: '',
        createdBy: 'HR',
        createdAt: '2026-11-26T03:00:00.000Z',
      },
      warnings: [],
      approvedMonthsTouched: [],
    }));
    open('/hr/luong/cau-hinh?muc=quy-tac');
    fireEvent.click(await screen.findByRole('button', { name: `Đổi ${LABEL}` }));
    const form = await screen.findByRole('form', { name: 'Đổi cho tất cả' });
    const list = await within(form).findByRole('group', { name: 'Phòng ban áp dụng' });

    // Act: Pre-Sale is not in Chấm công's list but still offered, as the setting names it
    expect(within(list).getByLabelText('Sales Engineering')).toHaveProperty('checked', true);
    expect(within(list).getByLabelText('Pre-Sale')).toHaveProperty('checked', true);
    expect(within(list).getByLabelText('Marketing')).toHaveProperty('checked', false);
    fireEvent.click(within(list).getByLabelText('Pre-Sale'));
    fireEvent.click(within(list).getByLabelText('Marketing'));
    fireEvent.change(within(form).getByLabelText('Ngưỡng KPI (%)'), { target: { value: '50' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Lưu' }));

    // Assert
    await waitFor(() =>
      expect(add).toHaveBeenCalledWith({
        key: KEY,
        employeeId: null,
        from: '2026-11',
        value: { departments: ['Sales Engineering', 'Marketing'], threshold: 0.5 },
        source: '',
      }),
    );
  });
});
