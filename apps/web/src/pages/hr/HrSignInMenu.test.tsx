import type { HrMe } from '@careers/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { spyOnApi } from '../../test/apiSpy';
import { HrLayout } from './HrLayout';
import { HrLoginPage } from './HrLoginPage';

/** Signing in shows "Lương" straight away, without reloading the page (docs/test-cases-luong.md, L-H01). */

const ME: HrMe = {
  id: 'u1',
  email: 'nhansu@congty.vn',
  name: 'NV A',
  phone: null,
  contactEmail: null,
  jobTitle: null,
  alias: null,
};

function openSignIn() {
  spyOnApi('hrJobs').mockResolvedValue({ jobs: [], newApplications: 0 });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/hr/dang-nhap', element: <HrLoginPage /> },
      { path: '/hr', element: <HrLayout />, children: [{ index: true, element: <p>Trang tổng quan</p> }] },
    ],
    { initialEntries: ['/hr/dang-nhap'] },
  );
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function signIn() {
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: ME.email } });
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'mat-khau-thu' } });
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the Lương menu right after signing in', () => {
  it('L-H01: should show Lương after signing in when the sign-in answer carries the payroll right', async () => {
    // Arrange: /hr/me is read again after signing in but never answers, so only the sign-in answer counts.
    spyOnApi('hrMe')
      .mockResolvedValueOnce(null)
      .mockReturnValue(new Promise<HrMe | null>(() => undefined));
    spyOnApi('hrSignIn').mockResolvedValue({ ...ME, canPayroll: true, canApprovePayroll: false });
    openSignIn();

    // Act
    await signIn();

    // Assert
    expect(await screen.findByText('Trang tổng quan')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Lương/ })[0]?.getAttribute('href')).toBe('/hr/luong');
  });

  it('L-H01: should read the account again after signing in, so Lương shows even if the sign-in answer lacks the right', async () => {
    // Arrange
    spyOnApi('hrMe')
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ ...ME, canPayroll: true });
    spyOnApi('hrSignIn').mockResolvedValue(ME);
    openSignIn();

    // Act
    await signIn();

    // Assert
    expect(await screen.findByText('Trang tổng quan')).toBeTruthy();
    expect((await screen.findAllByRole('link', { name: /Lương/ }))[0]?.getAttribute('href')).toBe('/hr/luong');
  });
});
