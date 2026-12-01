import { describe, expect, it } from 'vitest';
import checksSource from '../../../../../../packages/shared/src/payroll/review-checks.ts?raw';
import monthSource from '../../../../../../packages/shared/src/payroll/review.ts?raw';
import { isKnownKind, kindWords, LAW } from './reviewKinds';
import { reviewSections, reviewTally, sectionOf, taskLine, type ReviewTask } from './reviewModel';
import { BACK, CONTEXT, LINES, sample, SAMPLES } from './reviewTestData';

/** Rà soát as a to-do list: every kind of warning lands in one part, in plain words, with the names only. */

/** Every code the engine can give, read from its own source so a new one cannot be missed. */
const ENGINE_CODES = [
  ...[...checksSource.matchAll(/\b(?:red|yellow)\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1] ?? ''),
  ...[...monthSource.matchAll(/\bitem\(\s*'(?:red|yellow)',\s*'([a-z0-9-]+)'/g)].map((m) => m[1] ?? ''),
];

/** All the words a task shows. */
const wordsOf = (task: ReviewTask): string[] => {
  if (task.kind === 'one') return [task.text];
  if (task.kind === 'group') return [task.title, ...task.people.map((p) => p.text)];
  if (task.kind === 'dates') return [task.title, ...task.rows.map((r) => `${r.name} ${r.label} ${r.day}`)];
  return [task.title, ...task.people.map((p) => p.name)];
};

describe('every kind of warning in plain words', () => {
  it('should know every code the engine can give', () => {
    // Arrange
    const codes = [...new Set(ENGINE_CODES)];

    // Act
    const unknown = codes.filter((code) => !isKnownKind(code) || !SAMPLES[code]);

    // Assert
    expect(codes.length).toBeGreaterThan(40);
    expect(unknown).toEqual([]);
  });

  it.each(Object.keys(SAMPLES))(
    'should put %s in one part with a plain sentence, no article number, no code',
    (code) => {
      // Arrange
      const items = [sample(code, 'nv-a'), sample(code, 'nv-b')];

      // Act
      const sections = reviewSections(items, CONTEXT);
      const all = [...sections.todo, ...sections.check, ...sections.info];
      const words = all.flatMap(wordsOf);

      // Assert
      expect(all.length).toBeGreaterThan(0);
      expect(sectionOf(items[0] ?? sample(code))).toBe(
        SAMPLES[code]?.level === 'red' ? 'todo' : kindWords(code).section,
      );
      for (const text of words) {
        expect(text).not.toMatch(LAW);
        expect(text).not.toMatch(/X0\d|undefined|""|\(\)|\s{2}|: $|\bđ\b/);
        expect(text.trim().length).toBeGreaterThan(5);
      }
    },
  );
});

describe('the three parts of Rà soát', () => {
  it('should put red warnings under "Cần làm" and the news-only yellow ones under "Thông tin"', () => {
    // Act
    const parts = [
      'missing-block',
      'missing-bank-account',
      'insurance-provisional',
      'union-fund-off',
      'sunday-makeup',
    ].map((code) => sectionOf(sample(code)));

    // Assert
    expect(parts).toEqual(['todo', 'check', 'info', 'info', 'info']);
  });

  it('should gather the dates to confirm into one table: who, which date, the day', () => {
    // Arrange
    const items = [
      { ...sample('unconfirmed-date', 'nv-a'), message: 'Ngày chính thức 02/11/2026 chưa được HR xác nhận' },
      { ...sample('unconfirmed-date', 'nv-b'), message: 'Ngày nghỉ 05/11/2026 chưa được HR xác nhận' },
      { ...sample('unconfirmed-date', 'nv-b'), message: 'Ngày vào 26/10/2026 chưa được HR xác nhận' },
      sample('kpi-missing', 'nv-c'),
    ];

    // Act
    const { todo, openCount } = reviewSections(items, CONTEXT);

    // Assert
    expect(openCount).toBe(4);
    expect(todo.map((t) => t.kind)).toEqual(['dates', 'kpi']);
    const [dates, kpi] = todo;
    expect(dates?.kind === 'dates' && dates.title).toBe('Xác nhận ngày (2 người)');
    expect(dates?.kind === 'dates' && dates.rows.map((r) => [r.name, r.label, r.day, r.field, r.iso])).toEqual([
      ['Trần Văn An', 'Chính thức', '02/11/2026', 'officialOn', '2026-11-02'],
      ['Lý Thị Bình', 'Nghỉ việc', '05/11/2026', 'leftOn', '2026-11-05'],
      ['Lý Thị Bình', 'Vào làm', '26/10/2026', 'joinedOn', '2026-10-26'],
    ]);
    expect(dates?.kind === 'dates' && dates.rows[0]?.target?.to).toBe(`/hr/cham-cong/nhan-vien?nv=nv-a&${BACK}`);
    expect(kpi?.kind === 'kpi' && kpi.title).toBe('Điền % KPI (1 người)');
  });

  it('should fold the same warning of several people into one card with a count and the button for all', () => {
    // Arrange
    const items = ['nv-a', 'nv-b', 'nv-c'].map((id) => sample('missing-bank-account', id));

    // Act
    const { check, checkCount } = reviewSections(items, CONTEXT);

    // Assert
    expect(checkCount).toBe(3);
    expect(check).toHaveLength(1);
    expect(check[0]).toMatchObject({
      kind: 'group',
      title: 'Chưa có số tài khoản (3 người)',
      target: { to: `/hr/luong/ho-so?ky=2026-11&${BACK}`, words: 'Mở Hồ sơ lương' },
      showsText: false,
    });
    expect(check[0]?.kind === 'group' && check[0].people.map((p) => p.name)).toEqual([
      'Trần Văn An',
      'Lý Thị Bình',
      'Hồ Văn Cường',
    ]);
  });

  it("should say one person's warning as one sentence with its button", () => {
    // Act
    const { check } = reviewSections([sample('overtime-without-hours')], CONTEXT);

    // Assert
    expect(check[0]).toMatchObject({
      kind: 'one',
      text: 'Trần Văn An: chấm công có 1 ngày làm thêm, chưa nhập số giờ',
      target: { to: `/hr/luong?ky=2026-11&nv=nv-a&tinh=overtimePay&nguoi=nv-a&${BACK}`, words: 'Xem dòng lương' },
      person: { employeeId: 'nv-a', edit: { kind: 'hours' } },
    });
  });

  it('should say the news of the month in short sentences, the law only behind the "?"', () => {
    // Arrange
    const items = [
      ...['nv-a', 'nv-b'].map((id) => sample('insurance-provisional', id)),
      sample('union-fund-off'),
      sample('contract-commitment'),
    ];

    // Act
    const { info } = reviewSections(items, CONTEXT);

    // Assert
    expect(info.map(taskLine)).toEqual([
      'Bảo hiểm tháng 11 đang tính tạm cho 2 người, tự cập nhật khi chốt công tháng sau',
      'Công ty đang không đóng kinh phí công đoàn (2%). Đổi trong Cấu hình nếu cần.',
      '4 người thử việc không bị trừ 10% thuế vì đã có cam kết',
    ]);
    expect(info[1]).toMatchObject({ kind: 'one', law: SAMPLES['union-fund-off']?.message });
    expect(info[2]).toMatchObject({ kind: 'one', target: { to: `/hr/luong/cau-hinh?ky=2026-11&muc=loai-hd&${BACK}` } });
  });

  it('should say the month not approved yet and open it', () => {
    // Act
    const { check } = reviewSections([sample('year-open-month')], CONTEXT);

    // Assert
    expect(check[0]).toMatchObject({
      kind: 'one',
      text: 'Tháng 10 chưa duyệt',
      target: { to: `/hr/luong?ky=2026-10&${BACK}`, words: 'Mở tháng 10' },
    });
  });

  it('should show names only, with the code only for two people of the same name', () => {
    // Arrange
    const lines = [...LINES, { employeeId: 'nv-d', fullName: 'Trần Văn An', code: 'X09', block: 'BO' }];
    const items = [sample('missing-block', 'nv-a'), sample('missing-contract', 'nv-b')];

    // Act
    const { todo } = reviewSections(items, { ...CONTEXT, lines });

    // Assert
    expect(todo.map(taskLine)).toEqual([
      'Trần Văn An (X01) chưa có khối (BO hay KD)',
      'Lý Thị Bình chưa chọn loại hợp đồng',
    ]);
  });

  it('should count what is left to do and what to look at for the Rà soát button', () => {
    // Act
    const tally = reviewTally([sample('missing-block'), sample('missing-bank-account'), sample('union-fund-off')]);

    // Assert
    expect(tally).toEqual({ todo: 1, check: 1 });
  });
});
