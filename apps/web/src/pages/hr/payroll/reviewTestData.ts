import type { ReviewItem } from '@careers/shared';

/** Rà soát test data: one engine message per code as the engine writes it, three people of a month. */

/** One engine message per code, as the engine writes it. */
export const SAMPLES: Record<
  string,
  { level: ReviewItem['level']; message: string; isMonth?: boolean; cell?: ReviewItem['cell'] }
> = {
  'missing-profile': { cell: 'income', level: 'red', message: 'NV A có công, chưa có hồ sơ, dòng 0 đồng' },
  'profile-gap': { cell: 'paidDays', level: 'red', message: '01/11–10/11 có công nhưng chưa có mức' },
  'missing-contract': { level: 'red', message: 'Thiếu loại HĐ' },
  'unknown-contract': { level: 'red', message: 'Loại HĐ của mức lương không còn trong cấu hình: hd-cu' },
  'default-official-contract': {
    level: 'yellow',
    message: 'Chưa chọn loại HĐ chính thức — đang dùng mặc định HĐLĐ không thời hạn',
  },
  'missing-block': { level: 'red', message: 'Thiếu khối' },
  'unconfirmed-date': { level: 'red', message: 'Ngày vào 26/10/2026 chưa được HR xác nhận' },
  'probation-too-long': { level: 'red', message: 'Thử việc 70 ngày, vượt 60 ngày (BLLĐ Đ.25)' },
  'negative-net': { cell: 'netPay', level: 'red', message: 'Thực nhận âm: -250.000' },
  'below-zone-minimum': {
    cell: 'socialBase',
    level: 'red',
    message: 'Lương thời gian 3.000.000 dưới lương tối thiểu vùng 4.960.000',
  },
  'insurance-floor': {
    cell: 'socialBase',
    level: 'yellow',
    message: 'Σ khoản tính BH 3.000.000 dưới sàn, đóng trên 4.960.000',
  },
  'insurance-provisional': {
    cell: 'socialBase',
    level: 'yellow',
    message: 'BH tháng 11 tính tạm từ kỳ công chưa chốt',
  },
  'paid-days-over-norm': { cell: 'paidDays', level: 'yellow', message: 'Ngày công 23 lớn hơn chuẩn 22' },
  'paid-days-override': { cell: 'paidDays', level: 'yellow', message: 'Ngày công gõ 20 khác Chấm công 21' },
  'sunday-makeup': { cell: 'overtimePay', level: 'yellow', message: 'CN bù ngày thường' },
  'override-differs': { cell: 'kpiPercent', level: 'yellow', message: '% KPI gõ 0% khác số tính 53,18%' },
  'overtime-without-hours': { cell: 'overtimePay', level: 'yellow', message: 'OT 1 ngày chưa có giờ làm thêm' },
  'kpi-missing': { cell: 'kpiPercent', level: 'red', message: 'Chưa gõ % KPI' },
  'overtime-limit': { cell: 'overtimePay', level: 'yellow', message: 'Làm thêm 45 giờ, vượt 40 giờ/tháng' },
  'probation-no-commitment': {
    cell: 'tax',
    level: 'yellow',
    message: 'Chưa có cam kết thuế — đang khấu trừ 10% (HĐ dưới 3 tháng, chi từ 2.000.000: NĐ 253/2026 Đ.50 k2)',
  },
  'commitment-expired': { cell: 'tax', level: 'yellow', message: 'Cần ký lại cam kết thuế năm 2027' },
  'commitment-exceeds': {
    cell: 'tax',
    level: 'yellow',
    message: 'Thu nhập ước tính cả năm vượt mức được cam kết — nên khấu trừ 10% (ước tính 1 > 2; NĐ 253/2026 Đ.50 k2)',
  },
  'clothing-cap': { cell: 'exempt', level: 'yellow', message: 'Trang phục chạm trần năm 5.000.000' },
  'insurance-paid-untaxed': {
    cell: 'cash',
    level: 'yellow',
    message: 'Công ty trả thay BH cho NLĐ nhưng chưa tính thuế — theo NĐ 253/2026 Đ.8 khoản lợi ích',
  },
  'leave-left': {
    cell: 'otherIncome',
    level: 'yellow',
    message: 'Còn 3 ngày phép khi nghỉ việc, trả trước 20/11/2026',
  },
  'leave-overdrawn': { cell: 'paidDays', level: 'yellow', message: 'Nghỉ quá phép 2 ngày, Chấm công đã không trả' },
  'leave-payout-typed': {
    cell: 'otherIncome',
    level: 'yellow',
    message: 'Tiền phép chưa nghỉ gõ 500.000 thấp hơn số tính 1.050.000 (BLLĐ Đ.113 k3: trả đủ)',
  },
  'retro-typed': {
    cell: 'netPay',
    level: 'yellow',
    message: 'Truy lĩnh / truy thu từ T10/2026: HR gõ 100.000, số tính 200.000',
  },
  'retro-typed-stale': {
    cell: 'netPay',
    level: 'yellow',
    message: 'Truy lĩnh / truy thu từ T10/2026: Khoản gõ đè không còn chênh lệch — đã bỏ qua',
  },
  'change-over-10': { cell: 'netPay', level: 'yellow', message: 'Thực nhận lệch +15% so với tháng trước · Tăng lương' },
  'missing-bank-account': { level: 'yellow', message: 'Thiếu số tài khoản' },
  'missing-payslip-email': { level: 'yellow', message: 'Thiếu email nhận phiếu lương' },
  'unlawful-override': { cell: 'socialBase', level: 'yellow', message: 'Ghi đè riêng tắt đóng BH của HĐLĐ 12 tháng' },
  'overtime-base': { cell: 'overtimePay', level: 'red', message: 'Lương thời gian không vào lương làm thêm' },
  'union-fund-off': {
    level: 'yellow',
    message: 'KPCĐ đang tắt: Luật Công đoàn 2024 Đ.29 quy định doanh nghiệp đóng 2% quỹ lương đóng BHXH',
    isMonth: true,
  },
  'contract-commitment': {
    level: 'yellow',
    message: '4 người không bị khấu trừ 10% nhờ cam kết thuế kèm hợp đồng — ... (NĐ 253/2026 Đ.50 k2)',
    isMonth: true,
  },
  'closing-unconfirmed': { level: 'red', message: 'Tháng đầu trên web: xác nhận lại lần chốt kỳ công', isMonth: true },
  'checklist-pending': {
    level: 'red',
    message: 'Danh sách kiểm trước tháng lương đầu còn 3 mục chưa xác nhận',
    isMonth: true,
  },
  'block-from-person': {
    level: 'yellow',
    message: 'Lần chốt công này chưa ghi khối: đang dùng khối hiện tại ở Chấm công › Nhân viên.',
    isMonth: true,
  },
  'previous-month-draft': {
    level: 'yellow',
    message: 'Tháng trước còn nháp; số cộng dồn năm dùng nháp',
    isMonth: true,
  },
  'year-open-month': {
    level: 'yellow',
    message: 'Tháng 10 chưa duyệt — số cộng dồn năm đang lấy bản nháp',
    isMonth: true,
  },
  'retro-carried': { level: 'yellow', message: 'Có truy lĩnh/truy thu từ tháng 10', isMonth: true },
  'retro-pending': { level: 'yellow', message: 'Có 2 hồi tố chưa chọn cách', isMonth: true },
};

export const LINES = [
  { employeeId: 'nv-a', fullName: 'Trần Văn An', code: 'X01', block: 'BO' },
  { employeeId: 'nv-b', fullName: 'Lý Thị Bình', code: 'X02', block: 'KD' },
  { employeeId: 'nv-c', fullName: 'Hồ Văn Cường', code: 'X03', block: null },
];
export const CONTEXT = {
  monthKey: '2026-11',
  search: 'ky=2026-11&rs=1',
  lines: LINES,
  components: [{ id: 'luong', name: 'Lương thời gian' }],
};

/** The way back to Rà soát T11/2026 every link carries. */
export const BACK = `quay-lai=${encodeURIComponent('/hr/luong?ky=2026-11&rs=1')}`;

export const sample = (code: string, employeeId: string | null = 'nv-a'): ReviewItem => {
  const s = SAMPLES[code];
  if (!s) throw new Error(`No sample for ${code}`);
  return { level: s.level, code, employeeId: s.isMonth ? null : employeeId, cell: s.cell ?? null, message: s.message };
};
