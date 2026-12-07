import {
  fromDayNumber,
  frontierEvents,
  isoWeekday,
  KnownRelease,
  predictNextRelease,
  PredictedRelease,
  toDayNumber,
} from './release-predictor';

/** Série de sorties : `count` chapitres à partir de `start`, tous les `every` jours. */
function series(
  start: string,
  every: number,
  count: number,
  firstChapter = 1,
): KnownRelease[] {
  const base = toDayNumber(start);
  return Array.from({ length: count }, (_, i) => ({
    chapter: firstChapter + i,
    releasedOn: fromDayNumber(base + i * every),
  }));
}

function asPredicted(p: ReturnType<typeof predictNextRelease>) {
  expect(p.status).toBe('predicted');
  return p as PredictedRelease;
}

describe('release-predictor', () => {
  describe('date helpers', () => {
    it('should round-trip ISO dates and compute ISO weekdays', () => {
      expect(fromDayNumber(toDayNumber('2026-12-07'))).toBe('2026-12-07');
      expect(isoWeekday(toDayNumber('2026-12-07'))).toBe(1); // lundi
      expect(isoWeekday(toDayNumber('2026-12-06'))).toBe(7); // dimanche
    });
  });

  describe('frontierEvents', () => {
    it('should ignore late releases of older chapters by other groups', () => {
      const events = frontierEvents([
        { chapter: 130, releasedOn: '2026-11-21' },
        { chapter: 131, releasedOn: '2026-11-28' },
        { chapter: 113, releasedOn: '2026-12-06' }, // groupe retardataire
        { chapter: 131, releasedOn: '2026-11-29' }, // 2e groupe, même chapitre
      ]);
      expect(events.map((e) => e.chapter)).toEqual([130, 131]);
    });

    it('should merge several chapters released the same day', () => {
      const events = frontierEvents([
        { chapter: 10, releasedOn: '2026-11-01' },
        { chapter: 11, releasedOn: '2026-11-08' },
        { chapter: 12, releasedOn: '2026-11-08' },
      ]);
      expect(events).toHaveLength(2);
      expect(events[1].chapter).toBe(12);
    });

    it('should drop malformed dates', () => {
      const events = frontierEvents([
        { chapter: 1, releasedOn: '2026-02-30' },
        { chapter: 2, releasedOn: 'n/a' },
        { chapter: 3, releasedOn: '2026-03-01' },
      ]);
      expect(events.map((e) => e.chapter)).toEqual([3]);
    });
  });

  it('should predict a weekly release on the same weekday with high confidence', () => {
    // Samedis : 2026-10-03 … 2026-11-28 (9 sorties).
    const releases = series('2026-10-03', 7, 9, 123);
    const p = asPredicted(
      predictNextRelease(releases, { today: '2026-12-01' }),
    );
    expect(p.rhythm).toBe('weekly');
    expect(p.intervalDays).toBe(7);
    expect(p.weekday).toBe(6);
    expect(p.expectedOn).toBe('2026-12-05');
    expect(p.nextChapter).toBe(132);
    expect(p.confidence).toBe('high');
    expect(p.missedSlots).toBe(0);
  });

  it('should keep a weekly rhythm despite an occasional break week', () => {
    const releases = [
      ...series('2026-09-05', 7, 5, 1), // 5 → 10-03
      ...series('2026-10-17', 7, 5, 6), // pause d'une semaine puis reprise
    ];
    const p = asPredicted(
      predictNextRelease(releases, { today: '2026-11-15' }),
    );
    expect(p.rhythm).toBe('weekly');
    expect(p.expectedOn).toBe('2026-11-21');
    expect(['high', 'medium']).toContain(p.confidence);
  });

  it('should predict a fixed 4-day interval', () => {
    const releases = series('2026-11-01', 4, 8);
    const p = asPredicted(
      predictNextRelease(releases, { today: '2026-11-29' }),
    );
    expect(p.rhythm).toBe('fixed_interval');
    expect(p.intervalDays).toBe(4);
    expect(p.weekday).toBeNull();
    expect(p.expectedOn).toBe('2026-12-03'); // dernière sortie 11-29 + 4 j
  });

  it('should predict a biweekly rhythm anchored on its weekday', () => {
    const releases = series('2026-08-03', 14, 8); // lundis, toutes les 2 semaines
    const p = asPredicted(
      predictNextRelease(releases, { today: '2026-11-10' }),
    );
    expect(p.intervalDays).toBe(14);
    expect(p.weekday).toBe(1);
    expect(p.expectedOn).toBe('2026-11-23');
  });

  it('should refuse to predict an irregular series', () => {
    const base = toDayNumber('2026-06-01');
    const gaps = [0, 3, 25, 27, 60, 64, 100, 140];
    const releases = gaps.map((g, i) => ({
      chapter: i + 1,
      releasedOn: fromDayNumber(base + g),
    }));
    const p = predictNextRelease(releases, { today: '2026-10-20' });
    expect(p.status).toBe('irregular');
  });

  it('should flag a long pause as hiatus', () => {
    const releases = series('2026-05-02', 7, 10); // dernière : 2026-07-04
    const p = predictNextRelease(releases, { today: '2026-09-01' });
    expect(p.status).toBe('hiatus');
    expect(p.lastReleaseOn).toBe('2026-07-04');
    expect(p.lastChapter).toBe(10);
  });

  it('should not predict a completed series', () => {
    const releases = series('2026-10-03', 7, 9);
    const p = predictNextRelease(releases, {
      today: '2026-12-01',
      completed: true,
    });
    expect(p.status).toBe('completed');
  });

  it('should report insufficient data below the minimum number of releases', () => {
    expect(predictNextRelease([], { today: '2026-12-01' }).status).toBe(
      'insufficient_data',
    );
    const p = predictNextRelease(series('2026-11-07', 7, 3), {
      today: '2026-12-01',
    });
    expect(p.status).toBe('insufficient_data');
    expect(p.lastChapter).toBe(3);
  });

  it('should roll a missed date forward and lower the confidence', () => {
    // Hebdo du samedi, dernière sortie 2026-11-14, on est le 2026-11-25 :
    // le 21 est passé sans sortie.
    const releases = series('2026-09-19', 7, 9);
    const p = asPredicted(
      predictNextRelease(releases, { today: '2026-11-25' }),
    );
    expect(p.missedSlots).toBe(1);
    expect(p.expectedOn).toBe('2026-11-28');
    expect(p.confidence).not.toBe('high');
  });

  it('should keep a slightly late release expected today, within tolerance', () => {
    const releases = series('2026-10-03', 7, 9); // dernière 2026-11-28
    const p = asPredicted(
      predictNextRelease(releases, { today: '2026-12-06' }),
    );
    expect(p.missedSlots).toBe(0);
    expect(p.expectedOn).toBe('2026-12-06');
    expect(p.windowStart).toBe('2026-12-06');
  });

  it('should use the median chapter step when several chapters drop at once', () => {
    const base = toDayNumber('2026-10-01');
    const releases = Array.from({ length: 6 }, (_, i) => ({
      chapter: 2 * (i + 1),
      releasedOn: fromDayNumber(base + i * 10),
    }));
    const p = asPredicted(
      predictNextRelease(releases, { today: '2026-11-21' }),
    );
    expect(p.nextChapter).toBe(14);
  });
});
