import { Repository } from 'typeorm';
import User from '@/api/user/user.entity';
import { UserManga } from '@/api/mangas/user-manga.entity';
import { UserMangaChapterLog } from '@/api/library/user-manga-chapter-log.entity';
import { StatsService } from './stats.service';

/** Query builder dont chaque `getRawMany()` dépile la file `results`. */
function rawQb(result: unknown[]) {
  const qb: Record<string, jest.Mock> = {};
  for (const m of [
    'select',
    'addSelect',
    'innerJoin',
    'where',
    'andWhere',
    'groupBy',
    'addGroupBy',
    'orderBy',
    'addOrderBy',
    'limit',
  ]) {
    qb[m] = jest.fn(() => qb);
  }
  qb.getRawMany = jest.fn(async () => result);
  return qb;
}

describe('StatsService', () => {
  it('should add activity, monthly, weekday and top series stats (additive contract)', async () => {
    const qbs = [
      rawQb([{ week: '2026-11-30', count: '4' }]), // chaptersPerWeek
      rawQb([
        { day: '2026-12-06', count: '3', today: '2026-12-07' },
        { day: '2026-12-07', count: '1', today: '2026-12-07' },
      ]), // daily counts
      rawQb([
        {
          mu_id: '42',
          title: 'Top',
          cover: null,
          count: '4',
          last: new Date('2026-12-07T08:00:00Z'),
        },
      ]), // top series
    ];
    const logRepo = {
      find: jest.fn(async () => []),
      createQueryBuilder: jest.fn(() => qbs.shift()),
    };
    const service = new StatsService(
      {
        findOne: jest.fn(async () => ({
          id: 1,
          createdAt: new Date('2025-01-01T00:00:00Z'),
        })),
      } as unknown as Repository<User>,
      { find: jest.fn(async () => []) } as unknown as Repository<UserManga>,
      logRepo as unknown as Repository<UserMangaChapterLog>,
    );

    const stats = await service.getUserStats(1);

    // Champs historiques conservés (rétrocompatibilité de l'app actuelle).
    expect(stats.chaptersPerWeek).toEqual({ '2026-11-30': 4 });
    expect(stats.readingHistory).toEqual([]);
    expect(stats.totalMangas).toBe(0);
    // Nouveaux champs.
    expect(stats.activity).toMatchObject({
      chaptersLast7Days: 4,
      activeDaysLast30: 2,
      currentStreakDays: 2,
    });
    expect(Object.keys(stats.chaptersPerMonth)).toHaveLength(12);
    expect(stats.chaptersPerMonth['2026-12']).toBe(4);
    expect(stats.chaptersByWeekday).toEqual([1, 0, 0, 0, 0, 0, 3]);
    expect(stats.topSeries).toEqual([
      {
        muId: 42,
        title: 'Top',
        coverUrl: null,
        chaptersRead: 4,
        lastReadAt: '2026-12-07T08:00:00.000Z',
      },
    ]);
  });
});
