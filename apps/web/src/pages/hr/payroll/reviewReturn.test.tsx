import type { PayrollRetroItemDto } from '@careers/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spyOnApi } from '../../../test/apiSpy';
import { address, ME, month, open } from './payrollTestData';
import { answerReads } from './profiles/profileTestData';

/** The places Rà soát links to: each opens on the exact part, with "← Quay lại Rà soát lương" when the link says so. */

const BACK = `quay-lai=${encodeURIComponent('/hr/luong?ky=2026-10&rs=1')}`;
const RETURN = { name: 'Quay lại Rà soát lương' };

const scrolled = vi.fn<(this: Element) => void>();

beforeEach(() => {
  scrolled.mockClear();
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrolled.call(this);
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const scrolledIds = () => scrolled.mock.contexts.map((el) => (el instanceof Element ? el.id : ''));

describe('the way back to Rà soát', () => {
  it('should show the button only when the link carries the way back, and open Rà soát again on a click', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ review: [] }));
    open(`/hr/luong?ky=2026-10&nv=nv-a&${BACK}`);
    const back = await screen.findByRole('link', RETURN);

    // Act
    fireEvent.click(back);

    // Assert
    expect(back.getAttribute('href')).toBe('/hr/luong?ky=2026-10&rs=1');
    expect(await screen.findByRole('dialog', { name: 'Rà soát T10/2026' })).toBeTruthy();
    expect(address()).toBe('/hr/luong?ky=2026-10&rs=1');
  });

  it('should not show the button without the way back, nor for an address off the Lương pages', async () => {
    // Arrange
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month());

    // Act
    open(`/hr/luong?ky=2026-10&quay-lai=${encodeURIComponent('https://example.com/hr/luong')}`);
    await screen.findByText(/^Nháp · tính lúc/);

    // Assert
    expect(screen.queryByRole('link', RETURN)).toBeNull();
  });
});

describe('the exact place a link opens', () => {
  it("should open the person's Hồ sơ lương on Cam kết thuế, with the way back inside the drawer", async () => {
    // Arrange
    answerReads();

    // Act
    open(`/hr/luong?ky=2026-10&hs=nv-a&phan=cam-ket&${BACK}`);
    const drawer = await screen.findByRole('dialog');

    // Assert
    expect(await within(drawer).findByRole('link', RETURN)).toBeTruthy();
    await waitFor(() => expect(scrolledIds()).toContain('ho-so-cam-ket'));
  });

  it("should open the person's Hồ sơ lương on Mức lương for a level warning", async () => {
    // Arrange
    answerReads();

    // Act
    open(`/hr/luong?ky=2026-10&hs=nv-a&phan=muc&${BACK}`);
    const drawer = await screen.findByRole('dialog');

    // Assert
    expect(await within(drawer).findByText(/Mức lương/)).toBeTruthy();
    await waitFor(() => expect(scrolledIds()).toContain('ho-so-muc'));
    expect(within(drawer).getByRole('link', RETURN)).toBeTruthy();
  });

  it("should open the cell's own drawer for a number, with the way back inside it", async () => {
    // Arrange
    answerReads();

    // Act
    open(`/hr/luong?ky=2026-10&nv=nv-a&tinh=overtimePay&nguoi=nv-a&${BACK}`);
    const drawer = await screen.findByRole('dialog');

    // Assert
    expect(within(drawer).getByRole('heading', { name: /NV A/ })).toBeTruthy();
    expect(within(drawer).getByRole('link', RETURN)).toBeTruthy();
  });

  it('should land on the Truy lĩnh / truy thu list of the month', async () => {
    // Arrange
    const retro: PayrollRetroItemDto = {
      employeeId: 'nv-a',
      code: 'NV01',
      fullName: 'NV A',
      origin: '2026-09',
      originApproval: 1,
      cells: { income: 3_000_000, netPay: 2_760_000 },
      computed: 2_760_000,
      typed: null,
      reason: '',
      amount: 2_760_000,
      placed: true,
      causes: [],
    };
    spyOnApi('hrMe').mockResolvedValue(ME);
    spyOnApi('hrPayrollMonth').mockResolvedValue(month({ retro: [retro] }));

    // Act
    open(`/hr/luong?ky=2026-10&${BACK}#truy-linh`);

    // Assert
    expect(await screen.findByRole('region', { name: 'Truy lĩnh, truy thu' })).toBeTruthy();
    await waitFor(() => expect(scrolledIds()).toContain('truy-linh'));
    expect(screen.getByRole('link', RETURN)).toBeTruthy();
  });
});
