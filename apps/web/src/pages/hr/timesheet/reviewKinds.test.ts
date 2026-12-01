import { describe, expect, it } from 'vitest';
import { HOLIDAYS_LINK, REVIEW_KINDS, reviewAction } from './reviewKinds';
import type { TimesheetProblem } from './timesheetModel';

const BACK = '/hr/cham-cong?ky=2026-12&ra-soat=1';
const JARGON = /OT|Cần xử lý|Cần xem/;

const problemOf = (kind: TimesheetProblem['kind']): TimesheetProblem => ({
  id: `x-${kind}`,
  group: REVIEW_KINDS[kind].section === 'todo' ? 'Cần xử lý' : 'Cần xem',
  kind,
  employeeId: 'e1',
  columnId: 'd3',
  day: '24/11',
  text: 'Người A …',
  ...(kind === 'paper' ? { absence: { absenceId: 'a1', year: 2026 } } : {}),
});

describe('every kind in the timesheet review', () => {
  const kinds = Object.keys(REVIEW_KINDS) as TimesheetProblem['kind'][];

  it('should cover all eleven kinds the review can find', () => {
    expect(kinds).toHaveLength(11);
  });

  it.each(kinds)('%s: should have a plain title and one button that leads somewhere real', (kind) => {
    // Arrange
    const problem = problemOf(kind);

    // Act
    const action = reviewAction(problem, BACK);

    // Assert
    expect(REVIEW_KINDS[kind].label).not.toMatch(JARGON);
    expect(action.words.trim()).not.toBe('');
    expect(action.words).not.toMatch(JARGON);
    if (action.place === 'cell') expect(problem.columnId).not.toBe('');
    if (action.place === 'holidays' || action.place === 'papers') expect(action.to).toContain(encodeURIComponent(BACK));
    if (action.place === 'adjust') expect(action.to).toBeUndefined();
  });

  it('should send a missing holiday to the company holiday screen and come back to the review', () => {
    // Act
    const action = reviewAction(problemOf('missingHoliday'), BACK);

    // Assert
    expect(action).toEqual({
      words: 'Thêm ngày lễ',
      place: 'holidays',
      to: `${HOLIDAYS_LINK}&quay-lai=${encodeURIComponent(BACK)}`,
    });
  });

  it('should open the papers of the very absence', () => {
    // Act
    const action = reviewAction(problemOf('paper'), BACK);

    // Assert
    expect(action.words).toBe('Thêm giấy tờ');
    expect(action.to).toMatch(/^\/hr\/cham-cong\/nghi\?giay=a1&nam=2026&quay-lai=/);
  });

  it('should name the day on the button of a holiday that may count as extra work', () => {
    expect(reviewAction(problemOf('holidayOvertime'), BACK).words).toBe('Mở ô 24/11');
  });
});
