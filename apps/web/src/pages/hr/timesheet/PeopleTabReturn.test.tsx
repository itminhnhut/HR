import type { DepartmentDto, EmployeeDto, StaffKindDto, TimesheetRegionDto } from '@careers/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../api';
import { TooltipProvider } from '../../../vendor/shadcn-grid/components/ui/tooltip';
import { PeopleTab } from './PeopleTab';

/** Chấm công › Nhân viên opened from Rà soát lương: the form and the page offer the way back. */

const BACK = `quay-lai=${encodeURIComponent('/hr/luong?ky=2026-11&rs=1')}`;
const region: TimesheetRegionDto = { id: 'r1', name: 'HCM', saturdays: 2, tone: 'blue', employees: 1, hidden: false, saturdayChanges: [] };
const person = { id: 'B', code: 'B', fullName: 'Người B', department: 'Sales', title: '', regionId: 'r1', employment: 'official', staffKindId: null, joinedOn: '2020-01-01', officialOn: null, leftOn: null, openingLeave: 0, block: null } as EmployeeDto;

function Address() {
  const { search } = useLocation();
  return <output aria-label="địa chỉ">{search}</output>;
}

function open(start: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[start]}><TooltipProvider><PeopleTab /></TooltipProvider><Address /></MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.spyOn(api, 'hrEmployees').mockResolvedValue([person]);
  vi.spyOn(api, 'hrRegions').mockResolvedValue([region]);
  vi.spyOn(api, 'hrDepartments').mockResolvedValue([] as DepartmentDto[]);
  vi.spyOn(api, 'hrStaffKinds').mockResolvedValue([] as StaffKindDto[]);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Chấm công › Nhân viên opened from Rà soát lương', () => {
  it('should offer "Quay lại Rà soát lương" in the form, and keep the way back once the form is closed', async () => {
    // Arrange
    open(`/hr/cham-cong/nhan-vien?nv=B&${BACK}`);
    const dialog = await screen.findByRole('dialog', { name: 'Sửa Người B' });
    const back = within(dialog).getByRole('link', { name: 'Quay lại Rà soát lương' });

    // Act
    fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' }));

    // Assert
    expect(back.getAttribute('href')).toBe('/hr/luong?ky=2026-11&rs=1');
    await waitFor(() => expect(screen.getByLabelText('địa chỉ').textContent).toBe(`?${BACK}`));
  });

  it('should not offer it when the form was not opened from Rà soát', async () => {
    // Act
    open('/hr/cham-cong/nhan-vien?nv=B');
    const dialog = await screen.findByRole('dialog', { name: 'Sửa Người B' });

    // Assert
    expect(within(dialog).queryByRole('link', { name: 'Quay lại Rà soát lương' })).toBeNull();
  });
});
