import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { firstValueFrom } from 'rxjs';
import { Repository } from 'typeorm';
import { intFromConfig } from '@/api/mangas/catalog-sync.mapper';
import { MU_RELEASES_URL } from '@/api/mangas/constants';
import { Manga } from '@/api/mangas/manga.entity';
import { fetchWithMuBackoff } from '@/api/mangas/mu-backoff';
import { MuJobLockService } from '@/api/mangas/mu-job-lock.service';
import {
  MuReleaseResult,
  MuReleasesBody,
} from '@/api/mangas/mu-release.mapper';
import { ReleaseHistoryWriter } from './release-history.writer';
import { extractReleaseObservations } from './release-observation.mapper';

/** Bilan d'un run, pour les logs et les tests. */
export interface ReleaseHistoryBackfillOutcome {
  seriesVisited: number;
  rowsWritten: number;
  /** Arrêt sur une erreur MU (les séries restantes attendent la nuit suivante). */
  failed: boolean;
}

/**
 * Rattrapage nocturne de l'**historique** des sorties des séries présentes
 * dans au moins une bibliothèque — sans lui, le calendrier prévisionnel ne
 * verrait que les sorties postérieures à sa mise en service (le job des
 * sorties ne lit que le flux récent).
 *
 * - Une requête MU par série : `releases/search` en `search_type: series`,
 *   tri par date décroissante, 100 sorties (vérifié le 2026-12-07 : la
 *   recherche par `series_id` ne renvoie que cette série — filtrée quand
 *   même par sécurité).
 * - Filigrane `manga.release_history_fetched_at` : jamais rattrapée d'abord,
 *   puis rafraîchie tous les `RELEASE_HISTORY_REFRESH_DAYS` (30 j) pour
 *   combler un éventuel trou du flux nocturne.
 * - Budget borné (`RELEASE_HISTORY_BACKFILL_MAX_SERIES`, 60/nuit à
 *   1 req / 2 s ≈ 2 min), verrou MU partagé (un seul job MU à la fois),
 *   backoff MU commun. Une erreur MU arrête le run SANS marquer la série :
 *   elle sera reprise la nuit suivante.
 * - Cron 00:30 : avant le rattrapage des types (01:00) et les sorties
 *   (02:00) ; s'ils se chevauchent, le verrou fait sauter le run.
 */
@Injectable()
export class ReleaseHistoryBackfillService {
  private readonly logger = new Logger(ReleaseHistoryBackfillService.name);

  static readonly LOCK_NAME = 'release-history';
  static readonly PER_PAGE = 100;

  private readonly enabled: boolean;
  private readonly maxSeries: number;
  private readonly refreshDays: number;
  private readonly delayMs: number;

  /** Injectable pour les tests (évite les vrais timers). */
  sleep: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  constructor(
    private readonly httpService: HttpService,
    @InjectRepository(Manga)
    private readonly mangaRepository: Repository<Manga>,
    private readonly writer: ReleaseHistoryWriter,
    private readonly lock: MuJobLockService,
    config: ConfigService,
  ) {
    const enabledRaw = config.get<string>('RELEASE_HISTORY_BACKFILL_ENABLED');
    this.enabled =
      enabledRaw !== undefined && enabledRaw !== ''
        ? enabledRaw === 'true'
        : config.get<string>('NODE_ENV') !== 'test';
    this.maxSeries = intFromConfig(
      config,
      'RELEASE_HISTORY_BACKFILL_MAX_SERIES',
      60,
    );
    this.refreshDays = intFromConfig(
      config,
      'RELEASE_HISTORY_REFRESH_DAYS',
      30,
    );
    this.delayMs = intFromConfig(config, 'CATALOG_SYNC_DELAY_MS', 2000);
  }

  @Cron('0 30 0 * * *')
  async handleNightlyBackfill(): Promise<void> {
    if (!this.enabled) return;
    await this.runOnce();
  }

  /** Point d'entrée testable ; `null` si un autre job MU tient le verrou. */
  async runOnce(): Promise<ReleaseHistoryBackfillOutcome | null> {
    if (!this.lock.tryAcquire(ReleaseHistoryBackfillService.LOCK_NAME)) {
      return null;
    }
    try {
      return await this.backfill();
    } finally {
      this.lock.release(ReleaseHistoryBackfillService.LOCK_NAME);
    }
  }

  private async backfill(): Promise<ReleaseHistoryBackfillOutcome> {
    const outcome: ReleaseHistoryBackfillOutcome = {
      seriesVisited: 0,
      rowsWritten: 0,
      failed: false,
    };
    const muIds = await this.pickSeries();
    for (const muId of muIds) {
      if (outcome.seriesVisited > 0) await this.sleep(this.delayMs);
      let records: MuReleaseResult[];
      try {
        records = await fetchWithMuBackoff(
          () => this.fetchSeriesReleases(muId),
          `release-history ${muId}`,
          this.logger,
          this.sleep,
        );
      } catch (err) {
        this.logger.warn(
          `[release-history] arrêt sur la série ${muId} : ${
            (err as Error)?.message ?? err
          } — reprise la nuit prochaine`,
        );
        outcome.failed = true;
        break;
      }
      outcome.rowsWritten += await this.writer.recordSafely(
        extractReleaseObservations(records, muId),
      );
      await this.mangaRepository.update(
        { mu_id: muId },
        { release_history_fetched_at: new Date() },
      );
      outcome.seriesVisited += 1;
    }
    this.logger.log(
      `[release-history] ${outcome.seriesVisited} série(s) rattrapée(s), ` +
        `${outcome.rowsWritten} sortie(s) enregistrée(s)`,
    );
    return outcome;
  }

  /** Séries en bibliothèque jamais rattrapées, puis les plus anciennes. */
  private async pickSeries(): Promise<string[]> {
    const staleBefore = new Date(
      Date.now() - this.refreshDays * 24 * 60 * 60 * 1000,
    );
    const rows: Array<{ mu_id: string }> = await this.mangaRepository
      .createQueryBuilder('m')
      .select('m.mu_id', 'mu_id')
      .where(
        'EXISTS (SELECT 1 FROM "user_manga" um WHERE um."manga_id" = m."mu_id")',
      )
      .andWhere(
        '(m.release_history_fetched_at IS NULL OR m.release_history_fetched_at < :staleBefore)',
        { staleBefore },
      )
      .andWhere('(m.completed IS NULL OR m.completed = false)')
      .orderBy('m.release_history_fetched_at', 'ASC', 'NULLS FIRST')
      .limit(this.maxSeries)
      .getRawMany();
    return rows.map((r) => String(r.mu_id));
  }

  private async fetchSeriesReleases(muId: string): Promise<MuReleaseResult[]> {
    const payload = {
      search: muId,
      search_type: 'series',
      orderby: 'date',
      asc: 'desc',
      include_metadata: true,
      perpage: ReleaseHistoryBackfillService.PER_PAGE,
      page: 1,
    };
    const { data } = await firstValueFrom(
      this.httpService.post<MuReleasesBody>(MU_RELEASES_URL, payload),
    );
    return data?.results ?? [];
  }
}
