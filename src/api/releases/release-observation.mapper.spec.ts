import { MuReleaseResult } from '@/api/mangas/mu-release.mapper';
import {
  effectiveReleaseDate,
  extractReleaseObservations,
} from './release-observation.mapper';

/** 2026-12-07T07:05:33Z */
const ADDED_TS = 1796627133;

function rec(
  seriesId: number | null,
  chapter: string | null,
  releaseDate: string | null,
  ts: number | null = ADDED_TS,
): MuReleaseResult {
  return {
    record: {
      chapter,
      release_date: releaseDate,
      time_added: ts === null ? null : { timestamp: ts },
    },
    metadata: { series: { series_id: seriesId } },
  };
}

describe('release-observation.mapper', () => {
  describe('effectiveReleaseDate', () => {
    it('should keep a plausible release_date', () => {
      expect(effectiveReleaseDate(rec(1, '1', '2026-12-05'))).toBe(
        '2026-12-05',
      );
    });

    it('should fall back to the date added for aberrant release dates', () => {
      expect(effectiveReleaseDate(rec(1, '1', '0001-07-05'))).toBe(
        '2026-12-07',
      );
      expect(effectiveReleaseDate(rec(1, '1', '2027-06-01'))).toBe(
        '2026-12-07',
      );
      expect(effectiveReleaseDate(rec(1, '1', 'garbage'))).toBe('2026-12-07');
    });

    it('should return null without any date', () => {
      expect(effectiveReleaseDate(rec(1, '1', null, null))).toBeNull();
    });
  });

  describe('extractReleaseObservations', () => {
    it('should keep the earliest date per (series, chapter)', () => {
      const obs = extractReleaseObservations([
        rec(42, '131', '2026-11-29'),
        rec(42, '131', '2026-11-28'),
        rec(42, '130-131', '2026-11-30'),
        rec(42, '130', '2026-11-21'),
      ]);
      expect(obs).toEqual(
        expect.arrayContaining([
          { muId: '42', chapter: 131, releasedOn: '2026-11-28' },
          { muId: '42', chapter: 130, releasedOn: '2026-11-21' },
        ]),
      );
      expect(obs).toHaveLength(2);
    });

    it('should skip records without series, chapter or date', () => {
      expect(
        extractReleaseObservations([
          rec(null, '1', '2026-11-28'),
          rec(42, 'Oneshot', '2026-11-28'),
          rec(42, '3', null, null),
        ]),
      ).toEqual([]);
    });

    it('should filter on the requested series only', () => {
      const obs = extractReleaseObservations(
        [rec(42, '1', '2026-11-28'), rec(43, '1', '2026-11-28')],
        '42',
      );
      expect(obs.map((o) => o.muId)).toEqual(['42']);
    });
  });
});
