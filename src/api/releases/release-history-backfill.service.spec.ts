import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { Repository } from 'typeorm';
import { Manga } from '@/api/mangas/manga.entity';
import { MuJobLockService } from '@/api/mangas/mu-job-lock.service';
import { ReleaseHistoryBackfillService } from './release-history-backfill.service';
import { ReleaseHistoryWriter } from './release-history.writer';

function selectQb(muIds: string[]) {
  const qb: Record<string, jest.Mock> = {};
  for (const m of ['select', 'where', 'andWhere', 'orderBy', 'limit']) {
    qb[m] = jest.fn(() => qb);
  }
  qb.getRawMany = jest.fn(async () => muIds.map((mu_id) => ({ mu_id })));
  return qb;
}

function page(seriesId: number, chapters: string[]) {
  return {
    data: {
      results: chapters.map((chapter, i) => ({
        record: {
          chapter,
          release_date: `2026-11-${String(28 - i * 7).padStart(2, '0')}`,
          time_added: { timestamp: 1796627133 },
        },
        metadata: { series: { series_id: seriesId } },
      })),
    },
  };
}

describe('ReleaseHistoryBackfillService', () => {
  let post: jest.Mock;
  let update: jest.Mock;
  let qb: Record<string, jest.Mock>;
  let writer: { recordSafely: jest.Mock };
  let lock: MuJobLockService;
  let service: ReleaseHistoryBackfillService;

  function build(muIds: string[]): void {
    post = jest.fn();
    update = jest.fn(async () => ({ affected: 1 }));
    qb = selectQb(muIds);
    writer = { recordSafely: jest.fn(async (obs: unknown[]) => obs.length) };
    lock = new MuJobLockService();
    service = new ReleaseHistoryBackfillService(
      { post } as unknown as HttpService,
      {
        createQueryBuilder: jest.fn(() => qb),
        update,
      } as unknown as Repository<Manga>,
      writer as unknown as ReleaseHistoryWriter,
      lock,
      {
        get: (key: string) =>
          ({ RELEASE_HISTORY_BACKFILL_MAX_SERIES: '2' }[key]),
      } as unknown as ConfigService,
    );
    service.sleep = jest.fn(async () => undefined);
  }

  it('should fetch each library series by series id and mark it fetched', async () => {
    build(['42', '43']);
    post
      .mockReturnValueOnce(of(page(42, ['131', '130'])))
      .mockReturnValueOnce(of(page(43, ['7'])));

    const outcome = await service.runOnce();

    expect(outcome).toEqual({
      seriesVisited: 2,
      rowsWritten: 3,
      failed: false,
    });
    expect(post.mock.calls[0][1]).toMatchObject({
      search: '42',
      search_type: 'series',
      include_metadata: true,
    });
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[0][0]).toEqual({ mu_id: '42' });
    expect(qb.limit).toHaveBeenCalledWith(2);
  });

  it('should ignore releases of another series returned by MU', async () => {
    build(['42']);
    post.mockReturnValueOnce(of(page(99, ['5'])));

    await service.runOnce();

    expect(writer.recordSafely).toHaveBeenCalledWith([]);
  });

  it('should stop without marking the series on a MU failure', async () => {
    build(['42', '43']);
    post.mockReturnValue(
      throwError(() => ({
        isAxiosError: true,
        message: 'bad request',
        response: { status: 400 },
      })),
    );

    const outcome = await service.runOnce();

    expect(outcome?.failed).toBe(true);
    expect(outcome?.seriesVisited).toBe(0);
    expect(update).not.toHaveBeenCalled();
    expect(lock.current).toBeNull();
  });

  it('should skip the run while another MU job holds the lock', async () => {
    build(['42']);
    lock.tryAcquire('releases');

    await expect(service.runOnce()).resolves.toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});
