import { Repository } from 'typeorm';
import { MangaRelease } from './manga-release.entity';
import { ReleaseHistoryWriter } from './release-history.writer';

describe('ReleaseHistoryWriter', () => {
  let query: jest.Mock;
  let writer: ReleaseHistoryWriter;

  beforeEach(() => {
    query = jest.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]);
    writer = new ReleaseHistoryWriter({
      query,
    } as unknown as Repository<MangaRelease>);
  });

  it('should not hit the database for an empty batch', async () => {
    await expect(writer.record([])).resolves.toBe(0);
    expect(query).not.toHaveBeenCalled();
  });

  it('should upsert known series only, keeping the earliest date', async () => {
    const written = await writer.record([
      { muId: '42', chapter: 131, releasedOn: '2026-11-28' },
      { muId: '43', chapter: 7, releasedOn: '2026-11-20' },
    ]);

    expect(written).toBe(2);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('JOIN "manga" m');
    expect(sql).toContain('ON CONFLICT ("mu_id", "chapter")');
    expect(sql).toContain('LEAST(');
    expect(params).toEqual([
      ['42', '43'],
      [131, 7],
      ['2026-11-28', '2026-11-20'],
    ]);
  });

  it('should swallow database errors in recordSafely', async () => {
    query.mockRejectedValue(new Error('boom'));
    await expect(
      writer.recordSafely([
        { muId: '1', chapter: 1, releasedOn: '2026-01-01' },
      ]),
    ).resolves.toBe(0);
  });
});
