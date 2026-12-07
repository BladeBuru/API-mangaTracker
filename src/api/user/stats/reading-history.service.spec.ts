import { Repository } from 'typeorm';
import { UserMangaChapterLog } from '@/api/library/user-manga-chapter-log.entity';
import { ReadingHistoryService } from './reading-history.service';

function log(id: number): UserMangaChapterLog {
  return {
    id,
    chapterNumber: '12.50' as unknown as number,
    isBonus: false,
    isSkipped: false,
    readAt: new Date(Date.UTC(2026, 11, 1, 0, 0, id)),
    manga: { mu_id: '42', title: 'Title', medium_cover_url: '' },
  } as unknown as UserMangaChapterLog;
}

describe('ReadingHistoryService', () => {
  let qb: Record<string, jest.Mock>;
  let service: ReadingHistoryService;

  function build(rows: UserMangaChapterLog[]): void {
    qb = {};
    for (const m of [
      'leftJoinAndSelect',
      'where',
      'andWhere',
      'orderBy',
      'limit',
    ]) {
      qb[m] = jest.fn(() => qb);
    }
    qb.getMany = jest.fn(async () => rows);
    service = new ReadingHistoryService({
      createQueryBuilder: jest.fn(() => qb),
    } as unknown as Repository<UserMangaChapterLog>);
  }

  it('should scope to the user, exclude skips and fetch one extra row', async () => {
    build([]);
    await service.getPage(7, { limit: 2 });
    expect(qb.where).toHaveBeenCalledWith('log.user_id = :userId', {
      userId: 7,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('log.isSkipped = false');
    expect(qb.orderBy).toHaveBeenCalledWith('log.id', 'DESC');
    expect(qb.limit).toHaveBeenCalledWith(3);
  });

  it('should return a cursor when more rows exist', async () => {
    build([log(30), log(29), log(28)]);
    const page = await service.getPage(7, { limit: 2 });
    expect(page.items.map((i) => i.id)).toEqual([30, 29]);
    expect(page.nextCursor).toBe('29');
    expect(page.items[0]).toEqual({
      id: 30,
      muId: 42,
      mangaTitle: 'Title',
      coverUrl: null,
      chapterNumber: 12.5,
      isBonus: false,
      readAt: '2026-12-01T00:00:30.000Z',
    });
  });

  it('should end the history with a null cursor', async () => {
    build([log(5)]);
    const page = await service.getPage(7, { limit: 2, cursor: 6 });
    expect(qb.andWhere).toHaveBeenCalledWith('log.id < :cursor', {
      cursor: 6,
    });
    expect(page.nextCursor).toBeNull();
  });

  it('should clamp the page size to 100', async () => {
    build([]);
    await service.getPage(7, { limit: 1000 });
    expect(qb.limit).toHaveBeenCalledWith(101);
  });
});
