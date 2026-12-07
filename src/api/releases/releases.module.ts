import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Manga } from '@/api/mangas/manga.entity';
import { UserManga } from '@/api/mangas/user-manga.entity';
import { MuJobLockModule } from '@/api/mangas/mu-job-lock.module';
import { MangaRelease } from './manga-release.entity';
import { ReleaseCalendarController } from './release-calendar.controller';
import { ReleaseCalendarService } from './release-calendar.service';
import { ReleaseHistoryBackfillService } from './release-history-backfill.service';
import { ReleaseHistoryWriter } from './release-history.writer';

/**
 * Calendrier prévisionnel des sorties (2026-12-07).
 *
 * Module FEUILLE : il n'importe pas `MangasModule` (qui l'importe pour
 * alimenter l'historique depuis le job des sorties) — pas de cycle.
 * `HttpService` vient du `GlobalHttpModule`, le verrou MU de
 * `MuJobLockModule` (instance unique partagée par tous les jobs MU).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([MangaRelease, Manga, UserManga]),
    MuJobLockModule,
  ],
  controllers: [ReleaseCalendarController],
  providers: [
    ReleaseHistoryWriter,
    ReleaseHistoryBackfillService,
    ReleaseCalendarService,
  ],
  exports: [ReleaseHistoryWriter],
})
export class ReleasesModule {}
