import { DataSource } from 'typeorm';
import {
  hasIntegrationDatabase,
  openIntegrationDatabase,
} from '@/shared/testing/integration-db.helper-spec';
import User from '@/api/user/user.entity';
import { Manga } from '@/api/mangas/manga.entity';
import { UserManga } from '@/api/mangas/user-manga.entity';
import { UserMangaChapterLog } from '@/api/library/user-manga-chapter-log.entity';
import { ReadingStatus } from '@/api/library/reading-status.enum';
import { ReadingHistoryService } from '@/api/user/stats/reading-history.service';
import { StatsService } from '@/api/user/stats/stats.service';
import { MangaRelease } from './manga-release.entity';
import { ReleaseHistoryWriter } from './release-history.writer';
import { ReleaseCalendarService } from './release-calendar.service';

/**
 * Historique des sorties, calendrier, historique de lecture et stats
 * d'activité sur un VRAI PostgreSQL : `unnest` typé, `ON CONFLICT` +
 * `LEAST`, agrégats `DATE(read_at)` et curseur ne se vérifient pas avec
 * des mocks. La migration `CreateMangaRelease` est aussi défaite puis
 * rejouée.
 *
 * Ignorés sans `DATABASE_HOST` (poste de dev), toujours exécutés en CI.
 */
(hasIntegrationDatabase ? describe : describe.skip)(
  'Sorties, calendrier et historique — intégration PostgreSQL',
  () => {
    jest.setTimeout(120_000);

    let ds: DataSource;
    let closeDb: (() => Promise<void>) | undefined;
    let writer: ReleaseHistoryWriter;
    let calendar: ReleaseCalendarService;
    let history: ReadingHistoryService;
    let stats: StatsService;
    let alice: User;
    let bob: User;

    const WEEKLY = '2001';
    const OTHER = '2002';
    const UNKNOWN = '9999';

    beforeAll(async () => {
      const db = await openIntegrationDatabase();
      ds = db.ds;
      closeDb = db.close;
      writer = new ReleaseHistoryWriter(ds.getRepository(MangaRelease));
      calendar = new ReleaseCalendarService(
        ds.getRepository(UserManga),
        ds.getRepository(MangaRelease),
      );
      history = new ReadingHistoryService(
        ds.getRepository(UserMangaChapterLog),
      );
      stats = new StatsService(
        ds.getRepository(User),
        ds.getRepository(UserManga),
        ds.getRepository(UserMangaChapterLog),
      );
    });

    afterAll(async () => {
      await closeDb?.();
    });

    beforeEach(async () => {
      await ds.query(
        'TRUNCATE manga_release, user_manga_chapter_log, user_manga, manga, "user" ' +
          'RESTART IDENTITY CASCADE',
      );
      const users = ds.getRepository(User);
      [alice, bob] = await users.save([
        users.create({ username: 'alice', email: 'a@example.test' }),
        users.create({ username: 'bob', email: 'b@example.test' }),
      ]);
      await ds.getRepository(Manga).save([
        {
          mu_id: WEEKLY,
          title: 'Hebdo',
          medium_cover_url: 'https://cdn/h.jpg',
        },
        { mu_id: OTHER, title: 'Autre' },
      ]);
    });

    const releasedRows = () =>
      ds.query(
        `SELECT mu_id::text AS mu, chapter, to_char(released_on, 'YYYY-MM-DD') AS day
         FROM manga_release ORDER BY mu_id, chapter`,
      );

    describe('ReleaseHistoryWriter', () => {
      it('should insert known series only and keep the earliest date', async () => {
        const inserted = await writer.record([
          { muId: WEEKLY, chapter: 10, releasedOn: '2026-11-07' },
          { muId: WEEKLY, chapter: 11, releasedOn: '2026-11-14' },
          { muId: UNKNOWN, chapter: 1, releasedOn: '2026-11-14' },
        ]);
        expect(inserted).toBe(2);

        // Plus tard : ignoré. Plus tôt : avance la date.
        const later = await writer.record([
          { muId: WEEKLY, chapter: 10, releasedOn: '2026-11-20' },
        ]);
        const earlier = await writer.record([
          { muId: WEEKLY, chapter: 11, releasedOn: '2026-11-13' },
        ]);
        expect(later).toBe(0);
        expect(earlier).toBe(1);

        expect(await releasedRows()).toEqual([
          { mu: WEEKLY, chapter: 10, day: '2026-11-07' },
          { mu: WEEKLY, chapter: 11, day: '2026-11-13' },
        ]);
      });

      it('should never throw from recordSafely', async () => {
        await expect(
          writer.recordSafely([
            { muId: WEEKLY, chapter: 1, releasedOn: 'pas-une-date' },
          ]),
        ).resolves.toBe(0);
      });
    });

    describe('ReleaseCalendarService', () => {
      it('should predict the next weekly release of a library series', async () => {
        await ds.getRepository(UserManga).save({
          user: alice,
          manga: { mu_id: WEEKLY } as Manga,
          readingStatus: ReadingStatus.Reading,
          user_read_chapters: 14,
        });
        // Samedis : 2026-11-07 … 2026-12-05.
        await writer.record(
          [
            '2026-11-07',
            '2026-11-14',
            '2026-11-21',
            '2026-11-28',
            '2026-12-05',
          ].map((day, i) => ({
            muId: WEEKLY,
            chapter: 10 + i,
            releasedOn: day,
          })),
        );

        const result = await calendar.getCalendar(
          alice.id,
          14,
          new Date('2026-12-07T10:00:00Z'),
        );

        expect(result.summary.total).toBe(1);
        expect(result.entries).toHaveLength(1);
        expect(result.entries[0]).toMatchObject({
          title: 'Hebdo',
          nextChapter: 15,
          expectedOn: '2026-12-12',
        });
      });

      it('should not read another user library', async () => {
        await ds.getRepository(UserManga).save({
          user: bob,
          manga: { mu_id: WEEKLY } as Manga,
          readingStatus: ReadingStatus.Reading,
          user_read_chapters: 1,
        });
        const result = await calendar.getCalendar(alice.id, 14);
        expect(result.summary.total).toBe(0);
        expect(result.entries).toEqual([]);
      });
    });

    describe('historique et statistiques', () => {
      const log = (
        user: User,
        muId: string,
        chapterNumber: number,
        isSkipped = false,
      ) =>
        ds.getRepository(UserMangaChapterLog).save({
          user,
          manga: { mu_id: muId } as Manga,
          chapterNumber,
          isSkipped,
        });

      beforeEach(async () => {
        await log(alice, WEEKLY, 1);
        await log(alice, WEEKLY, 2);
        await log(alice, WEEKLY, 3, true);
        await log(alice, OTHER, 7.5);
        await log(alice, WEEKLY, 4);
        await log(bob, WEEKLY, 99);
      });

      it('should page the history newest first, without skips nor other users', async () => {
        const first = await history.getPage(alice.id, { limit: 2 });
        expect(first.items.map((i) => i.chapterNumber)).toEqual([4, 7.5]);
        expect(first.items[1]).toMatchObject({
          muId: Number(OTHER),
          mangaTitle: 'Autre',
          coverUrl: null,
        });
        expect(first.nextCursor).not.toBeNull();

        const second = await history.getPage(alice.id, {
          limit: 2,
          cursor: Number(first.nextCursor),
        });
        expect(second.items.map((i) => i.chapterNumber)).toEqual([2, 1]);
        expect(second.nextCursor).toBeNull();
        expect(second.items[0].readAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      });

      it('should aggregate activity and top series from the real log', async () => {
        const result = await stats.getUserStats(alice.id);

        expect(result.activity.chaptersLast7Days).toBe(4);
        expect(result.activity.activeDaysLast30).toBe(1);
        expect(result.activity.currentStreakDays).toBe(1);
        expect(Object.keys(result.chaptersPerMonth)).toHaveLength(12);
        expect(result.chaptersByWeekday.reduce((a, b) => a + b, 0)).toBe(4);
        expect(result.topSeries[0]).toMatchObject({
          muId: Number(WEEKLY),
          chaptersRead: 3,
        });
      });
    });

    describe('migration CreateMangaRelease', () => {
      it('should revert and re-apply cleanly', async () => {
        const tableExists = async () =>
          (
            await ds.query(
              `SELECT to_regclass('manga_release') IS NOT NULL AS ok`,
            )
          )[0].ok;
        const columnExists = async () =>
          (
            await ds.query(
              `SELECT count(*)::int AS n FROM information_schema.columns
               WHERE table_name = 'manga' AND column_name = 'release_history_fetched_at'`,
            )
          )[0].n === 1;

        const last = (
          await ds.query(
            'SELECT name FROM typeorm_migrations ORDER BY timestamp DESC LIMIT 1',
          )
        )[0].name;
        expect(last).toBe('CreateMangaRelease1796601600000');

        await ds.undoLastMigration();
        expect(await tableExists()).toBe(false);
        expect(await columnExists()).toBe(false);

        await ds.runMigrations();
        expect(await tableExists()).toBe(true);
        expect(await columnExists()).toBe(true);
      });
    });
  },
);
