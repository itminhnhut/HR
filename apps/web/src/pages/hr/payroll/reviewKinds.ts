/**
 * Rà soát in HR's words: for every kind of warning the engine gives (packages/shared/src/payroll/review-checks.ts and
 * review.ts), where it goes, a plain title, one plain sentence built from the warning's own text, and the words of
 * its button. The engine's text stays as it is (it is also kept with an approval and shown on Phiếu lương); only this
 * screen says it more simply.
 */

export interface KindWords {
  /** Where a yellow warning goes; a red one is always "Cần làm trước khi duyệt" (the server asks for it). */
  section: 'check' | 'info';
  /** The title of several people with this warning, count included. */
  title: (message: string, count: number) => string;
  /** One sentence: the person's name in it (empty for a month-wide warning); `monthKey` is "YYYY-MM". */
  say: (message: string, name: string, monthKey: string) => string;
  /** The words of the button that fixes it; null keeps the place's own words. */
  button: string | null;
}

/** A legal reference in the engine's text: kept behind a small "?" only. */
export const LAW = /\b(?:NĐ|BLLĐ|Luật)\b|Đ\.\s?\d/;

/** The parts of a warning matched by `pattern`, or empty strings when the text is not the expected one. */
const parts = (message: string, pattern: RegExp, count: number): string[] => {
  const found = pattern.exec(message);
  return Array.from({ length: count }, (_, i) => found?.[i + 1] ?? '');
};
const part = (message: string, pattern: RegExp) => parts(message, pattern, 1)[0] ?? '';
const counted = (title: string) => (_message: string, count: number) => `${title} (${count} người)`;

type Say = KindWords['say'];
const kind = (section: KindWords['section'], title: string, say: Say, button: string | null): KindWords => ({
  section,
  title: counted(title),
  say,
  button,
});
const check = (title: string, say: Say, button: string | null) => kind('check', title, say, button);
const info = (title: string, say: Say) => kind('info', title, say, null);
/** A month-wide warning: one sentence, which is also its title. */
const month = (
  section: KindWords['section'],
  say: (message: string, monthKey: string) => string,
  button: string | null,
) => ({
  section,
  title: (message: string) => say(message, ''),
  say: (message: string, _name: string, monthKey: string) => say(message, monthKey),
  button,
});

const previousMonth = (monthKey: string) => ((Number(monthKey.slice(5, 7)) + 10) % 12) + 1;

function yearOpen(message: string): string {
  const m = part(message, /^Tháng (\d+)/);
  if (message.includes('chưa có bảng lương')) return `Tháng ${m} chưa có bảng lương`;
  if (message.includes('duyệt trước khi')) return `Tháng ${m} duyệt trước khi web cộng dồn năm, nên xem lại`;
  return `Tháng ${m} chưa duyệt`;
}

function overrideDiffers(message: string, name: string): string {
  const [what, typed, computed] = parts(message, /^(.+) gõ (\S+) khác số tính (\S+)$/, 3);
  const words = what.startsWith('%') ? what : what.charAt(0).toLowerCase() + what.slice(1);
  return `${name}: ${words} gõ tay ${typed} khác số web tính ${computed}`;
}

/** Red: "Cần làm trước khi duyệt". Only the words; the section is fixed by the level. */
const TODO: Record<string, KindWords> = {
  'unconfirmed-date': check('Xác nhận ngày', (_m, n) => `${n}: ngày chưa được xác nhận`, 'Sửa'),
  'kpi-missing': check('Điền % KPI', (_m, n) => `${n} chưa có % KPI`, 'Xem dòng lương'),
  'missing-profile': check(
    'Có ngày công nhưng chưa có hồ sơ lương',
    (_m, n) => `${n} có ngày công nhưng chưa có hồ sơ lương (lương đang 0đ)`,
    'Tạo hồ sơ lương',
  ),
  'profile-gap': check(
    'Có đi làm nhưng chưa có mức lương',
    (m, n) => {
      const [from, to] = parts(m, /^(\d{2}\/\d{2})–(\d{2}\/\d{2})/, 2);
      return `${n}: từ ${from} đến ${to} có đi làm nhưng chưa có mức lương`;
    },
    'Thêm mức lương',
  ),
  'missing-contract': check('Chưa chọn loại hợp đồng', (_m, n) => `${n} chưa chọn loại hợp đồng`, 'Chọn loại HĐ'),
  'unknown-contract': check(
    'Loại hợp đồng không còn trong Cấu hình',
    (m, n) => `${n}: loại hợp đồng "${part(m, /: (.+)$/)}" không còn trong Cấu hình`,
    'Chọn lại loại HĐ',
  ),
  'missing-block': check('Chưa có khối (BO hay KD)', (_m, n) => `${n} chưa có khối (BO hay KD)`, 'Chọn khối'),
  'negative-net': check(
    'Thực nhận bị âm',
    (m, n) => `${n}: thực nhận bị âm ${part(m, /: (.+)$/)}đ (khoản trừ lớn hơn lương)`,
    'Xem dòng lương',
  ),
  'overtime-base': {
    section: 'check',
    title: (m) => `Khoản ${part(m, /^(.+) không vào/)} đang không tính vào lương làm thêm`,
    say: (m, n) => `${n}: khoản ${part(m, /^(.+) không vào/)} đang không tính vào lương làm thêm`,
    button: 'Xem Cấu hình',
  },
  'below-zone-minimum': check(
    'Lương thấp hơn lương tối thiểu vùng',
    (_m, n) => `${n}: lương thấp hơn lương tối thiểu vùng`,
    'Xem hồ sơ lương',
  ),
  'probation-too-long': check(
    'Thử việc quá số ngày luật cho phép',
    (m, n) => `${n}: thử việc quá số ngày luật cho phép (${part(m, /Thử việc (\d+) ngày/)} ngày)`,
    'Xem hồ sơ lương',
  ),
  'closing-unconfirmed': month(
    'check',
    () => 'Tháng đầu dùng web: kiểm tra lại bảng chấm công đã chốt',
    'Mở Chấm công',
  ),
  'checklist-pending': month(
    'check',
    (m) => `Danh sách kiểm tra tháng đầu còn ${part(m, /còn (\d+) mục/)} mục`,
    'Mở danh sách',
  ),
};

/** Yellow with something to do: "Nên kiểm tra". */
const CHECK: Record<string, KindWords> = {
  'missing-bank-account': check('Chưa có số tài khoản', (_m, n) => `${n} chưa có số tài khoản`, 'Nhập số tài khoản'),
  'missing-payslip-email': check(
    'Chưa có email nhận phiếu lương',
    (_m, n) => `${n} chưa có email nhận phiếu lương`,
    'Thêm email',
  ),
  'overtime-without-hours': check(
    'Có ngày làm thêm nhưng chưa nhập số giờ',
    (m, n) => `${n}: chấm công có ${part(m, /OT (\S+) ngày/)} ngày làm thêm, chưa nhập số giờ`,
    'Xem dòng lương',
  ),
  'overtime-limit': check(
    'Làm thêm quá số giờ cho phép',
    (m, n) => {
      const [year, hours, limit, per] = parts(m, /Làm thêm (cả năm )?(\S+) giờ, vượt (\d+) giờ\/(tháng|năm)/, 4);
      return `${n} làm thêm${year ? ' cả năm' : ''} ${hours} giờ, quá ${limit} giờ/${per}`;
    },
    'Xem dòng lương',
  ),
  'override-differs': check('Số gõ tay khác số web tính', overrideDiffers, 'Xem dòng lương'),
  'leave-overdrawn': check(
    'Nghỉ quá phép',
    (m, n) => `${n} nghỉ quá phép ${part(m, /phép (\S+) ngày/)} ngày, những ngày này không được trả lương`,
    'Xem Chấm công',
  ),
  'leave-left': check(
    'Nghỉ việc còn ngày phép chưa nghỉ',
    (m, n) => {
      const [days, by] = parts(m, /Còn (\S+) ngày phép khi nghỉ việc, trả trước (\S+)/, 2);
      return `${n} nghỉ việc còn ${days} ngày phép chưa nghỉ, trả tiền phép trước ${by}`;
    },
    'Xem tiền phép',
  ),
  'leave-payout-typed': check(
    'Tiền phép chưa nghỉ đang gõ tay',
    (m, n) => {
      const [typed, computed] = parts(m, /gõ (\S+) (?:thấp|cao) hơn số tính ([\d.]+)/, 2);
      return `Tiền phép chưa nghỉ của ${n} đang gõ tay ${typed}đ (web tính ${computed}đ)`;
    },
    'Xem tiền phép',
  ),
  'change-over-10': check(
    'Thực nhận thay đổi hơn 10% so với tháng trước',
    (m, n) => `${n}: thực nhận thay đổi hơn 10% so với tháng trước (${part(m, /lệch (\S+)/)})`,
    'Xem dòng lương',
  ),
  'insurance-floor': check(
    'Lương đóng bảo hiểm thấp hơn mức tối thiểu',
    (_m, n) => `${n}: lương đóng bảo hiểm thấp hơn mức tối thiểu`,
    'Xem hồ sơ lương',
  ),
  'default-official-contract': check(
    'Đã lên chính thức nhưng chưa chọn loại HĐ chính thức',
    (m, n) => `${n} đã lên chính thức, chưa chọn loại HĐ chính thức (đang tạm dùng "${part(m, /mặc định (.+)$/)}")`,
    'Chọn loại HĐ',
  ),
  'commitment-expired': check(
    'Cần ký lại cam kết thuế',
    (m, n) => `${n}: cần ký lại cam kết thuế năm ${part(m, /năm (\d+)/)}`,
    'Mở hồ sơ',
  ),
  'commitment-exceeds': check(
    'Thu nhập vượt mức cam kết thuế',
    (_m, n) => `${n}: thu nhập vượt mức cam kết, nên trừ 10% thuế`,
    'Mở hồ sơ',
  ),
  'probation-no-commitment': check(
    'Chưa có cam kết thuế, đang bị trừ 10%',
    (_m, n) => `${n}: chưa có cam kết thuế, đang bị trừ 10%`,
    'Mở hồ sơ',
  ),
  'paid-days-over-norm': check(
    'Ngày công nhiều hơn công chuẩn',
    (m, n) => {
      const [paid, norm] = parts(m, /Ngày công (\S+) lớn hơn chuẩn (\S+)/, 2);
      return `${n}: ngày công ${paid} nhiều hơn công chuẩn ${norm}`;
    },
    'Xem Chấm công',
  ),
  'paid-days-override': check(
    'Ngày công đang gõ tay',
    (m, n) => {
      const [typed, closing] = parts(m, /gõ (\S+) khác Chấm công (\S+)/, 2);
      return `Ngày công của ${n} đang gõ tay ${typed} (Chấm công là ${closing})`;
    },
    'Xem dòng lương',
  ),
  'retro-typed-stale': check(
    'Khoản truy lĩnh gõ tay không còn chênh lệch',
    (_m, n) => `${n}: khoản truy lĩnh gõ tay không còn chênh lệch, web đã bỏ qua`,
    'Xem dòng lương',
  ),
  'unlawful-override': check(
    'Đang tắt bảo hiểm riêng',
    (_m, n) => `${n}: đang tắt bảo hiểm riêng cho người này`,
    'Xem dòng lương',
  ),
  'retro-pending': month(
    'check',
    (m) => `Có ${part(m, /Có (\d+)/)} khoản truy lĩnh/truy thu chưa chọn cách trả`,
    'Xem truy lĩnh',
  ),
  'previous-month-draft': month('check', (_m, key) => `Tháng ${key ? previousMonth(key) : 'trước'} chưa duyệt`, null),
  'year-open-month': month('check', yearOpen, null),
};

/** Yellow that needs nothing now: "Thông tin, không cần làm gì". */
const INFO: Record<string, KindWords> = {
  'insurance-provisional': {
    section: 'info',
    title: (m, count) =>
      `Bảo hiểm tháng ${part(m, /tháng (\d+)/)} đang tính tạm cho ${count} người, tự cập nhật khi chốt công tháng sau`,
    say: (m, n) =>
      `Bảo hiểm tháng ${part(m, /tháng (\d+)/)} của ${n} đang tính tạm, tự cập nhật khi chốt công tháng sau`,
    button: null,
  },
  'union-fund-off': month(
    'info',
    () => 'Công ty đang không đóng kinh phí công đoàn (2%). Đổi trong Cấu hình nếu cần.',
    null,
  ),
  'contract-commitment': month(
    'info',
    (m) => `${part(m, /^(\d+) người/)} người thử việc không bị trừ 10% thuế vì đã có cam kết`,
    null,
  ),
  'insurance-paid-untaxed': info(
    'Khoản công ty trả thay bảo hiểm đang không tính thuế',
    (_m, n) => `${n}: khoản công ty trả thay bảo hiểm đang không tính thuế`,
  ),
  'block-from-person': month(
    'info',
    (m) => {
      const count = part(m, /của (\d+) người/);
      return `Khối (BO/KD)${count ? ` của ${count} người` : ''} đang lấy theo hồ sơ nhân viên hiện tại`;
    },
    null,
  ),
  'retro-carried': month('info', (m) => `Tháng này có truy lĩnh/truy thu từ tháng ${part(m, /tháng (\S+)$/)}`, null),
  'retro-typed': info(
    'Có khoản truy lĩnh/truy thu HR gõ tay',
    (_m, n) => `${n}: có khoản truy lĩnh/truy thu HR gõ tay`,
  ),
  'sunday-makeup': info('Đi làm Chủ nhật để bù ngày thường', (_m, n) => `${n} đi làm Chủ nhật để bù ngày thường`),
  'clothing-cap': info(
    'Trang phục đã đủ mức miễn thuế cả năm, phần thêm sẽ tính thuế',
    (_m, n) => `Trang phục của ${n} đã đủ mức miễn thuế cả năm, phần thêm sẽ tính thuế`,
  ),
};

const KINDS: Readonly<Record<string, KindWords>> = { ...TODO, ...CHECK, ...INFO };

/** A kind this screen does not know yet: the engine's own words, to look at. */
const UNKNOWN: KindWords = {
  section: 'check',
  title: counted('Cảnh báo khác'),
  say: (m, n) => (n ? `${n}: ${m}` : m),
  button: null,
};

export const kindWords = (code: string): KindWords => KINDS[code] ?? UNKNOWN;
export const isKnownKind = (code: string): boolean => code in KINDS;
