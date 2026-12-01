import type { ReviewItem } from '@careers/shared';
import { describe, expect, it } from 'vitest';
import { reviewSections, reviewTarget } from '../reviewModel';

/** Rà soát: "Thiếu email nhận phiếu lương" folds like the account warning and opens the person in Chấm công. */
const item = (employeeId: string): ReviewItem => ({
  level: 'yellow',
  code: 'missing-payslip-email',
  employeeId,
  cell: null,
  message: 'Thiếu email nhận phiếu lương',
});

describe('missing payslip email in Rà soát', () => {
  it('should open the person form in Chấm công › Nhân viên', () => {
    // Act
    const target = reviewTarget(item('e1'), { monthKey: '2026-11', search: '?ky=2026-11', block: null });

    // Assert
    expect(target).toEqual({ to: '/hr/cham-cong/nhan-vien?nv=e1', words: 'Sửa ở Chấm công' });
  });

  it('should fold several people into one card under "Nên kiểm tra", each name with its email form', () => {
    // Arrange
    const lines = [
      { employeeId: 'e1', fullName: 'Người Một', code: 'A1', block: 'BO' },
      { employeeId: 'e2', fullName: 'Người Hai', code: 'A2', block: 'BO' },
    ];

    // Act
    const { check } = reviewSections([item('e1'), item('e2')], { monthKey: '2026-11', search: 'ky=2026-11', lines });

    // Assert
    expect(check).toHaveLength(1);
    expect(check[0]).toMatchObject({
      kind: 'group',
      people: [{ edit: { kind: 'email' } }, { edit: { kind: 'email' } }],
      title: 'Chưa có email nhận phiếu lương (2 người)',
      target: {
        to: `/hr/cham-cong/nhan-vien?quay-lai=${encodeURIComponent('/hr/luong?ky=2026-11&rs=1')}`,
        words: 'Mở Chấm công',
      },
    });
  });
});
