import { computeReadingActivity } from './stats-activity';

describe('computeReadingActivity', () => {
  it('should return zeros and 12 empty months without any reading', () => {
    const { activity, chaptersPerMonth, chaptersByWeekday } =
      computeReadingActivity({}, '2026-12-07');
    expect(activity).toEqual({
      chaptersLast7Days: 0,
      chaptersLast30Days: 0,
      chaptersThisMonth: 0,
      chaptersPreviousMonth: 0,
      activeDaysLast30: 0,
      currentStreakDays: 0,
      longestStreakDays: 0,
      averagePerActiveDay: 0,
    });
    const months = Object.keys(chaptersPerMonth);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2026-01');
    expect(months[11]).toBe('2026-12');
    expect(chaptersByWeekday).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('should aggregate windows, months and weekdays', () => {
    const { activity, chaptersPerMonth, chaptersByWeekday } =
      computeReadingActivity(
        {
          '2026-12-07': 3, // lundi, aujourd'hui
          '2026-12-01': 2, // dans les 7 jours
          '2026-11-20': 5, // dans les 30 jours
          '2026-10-01': 4, // hors 30 jours
          '2025-11-30': 9, // hors 12 mois
        },
        '2026-12-07',
      );
    expect(activity.chaptersLast7Days).toBe(5);
    expect(activity.chaptersLast30Days).toBe(10);
    expect(activity.activeDaysLast30).toBe(3);
    expect(activity.chaptersThisMonth).toBe(5);
    expect(activity.chaptersPreviousMonth).toBe(5);
    expect(activity.averagePerActiveDay).toBe(3.3);
    expect(chaptersPerMonth['2026-10']).toBe(4);
    expect(chaptersPerMonth['2025-11']).toBeUndefined();
    expect(chaptersByWeekday[0]).toBe(3); // lundi 2026-12-07
  });

  it('should keep the current streak alive until the day is over', () => {
    const counts = { '2026-12-04': 1, '2026-12-05': 1, '2026-12-06': 1 };
    expect(
      computeReadingActivity(counts, '2026-12-07').activity.currentStreakDays,
    ).toBe(3);
    expect(
      computeReadingActivity(counts, '2026-12-08').activity.currentStreakDays,
    ).toBe(0);
  });

  it('should find the longest streak anywhere in the period', () => {
    const { activity } = computeReadingActivity(
      {
        '2026-06-01': 1,
        '2026-06-02': 1,
        '2026-06-03': 1,
        '2026-06-04': 1,
        '2026-12-06': 1,
        '2026-12-07': 2,
      },
      '2026-12-07',
    );
    expect(activity.longestStreakDays).toBe(4);
    expect(activity.currentStreakDays).toBe(2);
  });

  it('should handle the January boundary for the previous month', () => {
    const { activity } = computeReadingActivity(
      { '2025-12-31': 4, '2026-01-02': 1 },
      '2026-01-05',
    );
    expect(activity.chaptersPreviousMonth).toBe(4);
    expect(activity.chaptersThisMonth).toBe(1);
  });
});
