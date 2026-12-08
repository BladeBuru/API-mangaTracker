import { Repository } from 'typeorm';
import { UserManga } from '@/api/mangas/user-manga.entity';
import { MangaRelease } from './manga-release.entity';
import { ReleaseCalendarService } from './release-calendar.service';
import { fromDayNumber, toDayNumber } from './release-predictor';

function libraryEntry(
  muId: string,
  title: string,
  completed = false,
): UserManga {
  return {
    readingStatus: 'reading',
    user_read_chapters: 3,
    manga: {
      mu_id: muId,
      title,
      completed,
      medium_cover_url: `https://covers/${muId}.jpg`,
    },
  } as unknown as UserManga;
}

/** Sorties tous les `every` jours, la dernière à `last`. */
function releases(
  muId: string,
  last: string,
  every: number,
  count: number,
): Partial<MangaRelease>[] {
  const lastDay = toDayNumber(last);
  return Array.from({ length: count }, (_, i) => ({
    muId,
    chapter: count - i,
    releasedOn: fromDayNumber(lastDay - i * every),
  }));
}

describe('ReleaseCalendarService', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  let find: jest.Mock;
  let findReleases: jest.Mock;
  let service: ReleaseCalendarService;

  beforeEach(() => {
    find = jest.fn();
    findReleases = jest.fn();
    service = new ReleaseCalendarService(
      { find } as unknown as Repository<UserManga>,
      { find: findReleases } as unknown as Repository<MangaRelease>,
    );
  });

  it('should only read the library of the requesting user', async () => {
    find.mockResolvedValue([]);
    await service.getCalendar(7, 14, now);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { user: { id: 7 } } }),
    );
    expect(findReleases).not.toHaveBeenCalled();
  });

  it('should list predicted releases within the horizon, sorted by date', async () => {
    find.mockResolvedValue([
      libraryEntry('1', 'Weekly Saturday'),
      libraryEntry('2', 'Every 4 days'),
      libraryEntry('3', 'Monthly'),
      libraryEntry('4', 'Too new'),
      libraryEntry('5', 'Finished', true),
    ]);
    findReleases.mockResolvedValue([
      ...releases('1', '2026-11-28', 7, 8),
      ...releases('2', '2026-11-29', 4, 8),
      ...releases('3', '2026-11-20', 30, 6),
      ...releases('4', '2026-11-30', 7, 2),
      ...releases('5', '2026-11-28', 7, 8),
    ]);

    const calendar = await service.getCalendar(7, 14, now);

    expect(calendar.today).toBe('2026-12-01');
    expect(calendar.entries.map((e) => [e.muId, e.expectedOn])).toEqual([
      [2, '2026-12-03'],
      [1, '2026-12-05'],
    ]);
    expect(calendar.entries[1]).toMatchObject({
      title: 'Weekly Saturday',
      coverUrl: 'https://covers/1.jpg',
      nextChapter: 9,
      rhythm: 'weekly',
      weekday: 6,
      userReadChapters: 3,
    });
    expect(calendar.summary).toEqual({
      total: 5,
      predicted: 2,
      beyondHorizon: 1,
      insufficientData: 1,
      irregular: 0,
      hiatus: 0,
      completed: 1,
    });
  });

  it('should clamp the horizon to 60 days', async () => {
    find.mockResolvedValue([]);
    const calendar = await service.getCalendar(7, 500, now);
    expect(calendar.horizonDays).toBe(60);
  });
});
