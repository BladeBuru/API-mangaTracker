import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { UserManga } from '@/api/mangas/user-manga.entity';
import { MangaRelease } from './manga-release.entity';
import {
  DEFAULT_CALENDAR_DAYS,
  MAX_CALENDAR_DAYS,
  ReleaseCalendarDto,
  ReleaseCalendarEntryDto,
  ReleaseCalendarSummaryDto,
} from './dto/release-calendar.dto';
import {
  fromDayNumber,
  KnownRelease,
  predictNextRelease,
  toDayNumber,
} from './release-predictor';

/** Sorties prises en compte : un peu plus d'un an suffit à un rythme. */
const LOOKBACK_DAYS = 400;

/**
 * Calendrier prévisionnel des sorties de la bibliothèque d'UN utilisateur.
 *
 * Deux requêtes (bibliothèque, puis sorties récentes de ces séries), la
 * prédiction est faite en mémoire par `predictNextRelease` (pure). Ne lit
 * que la bibliothèque de l'utilisateur authentifié — aucune donnée d'autrui.
 */
@Injectable()
export class ReleaseCalendarService {
  constructor(
    @InjectRepository(UserManga)
    private readonly userMangaRepository: Repository<UserManga>,
    @InjectRepository(MangaRelease)
    private readonly releaseRepository: Repository<MangaRelease>,
  ) {}

  async getCalendar(
    userId: number,
    days: number = DEFAULT_CALENDAR_DAYS,
    now: Date = new Date(),
  ): Promise<ReleaseCalendarDto> {
    const horizonDays = Math.min(Math.max(1, days), MAX_CALENDAR_DAYS);
    const today = now.toISOString().slice(0, 10);
    const lastDay = toDayNumber(today) + horizonDays - 1;

    const library = await this.userMangaRepository.find({
      where: { user: { id: userId } },
      relations: ['manga'],
    });
    const releasesByMu = await this.loadReleases(
      library.map((um) => String(um.manga?.mu_id)).filter(Boolean),
      today,
    );

    const summary: ReleaseCalendarSummaryDto = {
      total: library.length,
      predicted: 0,
      beyondHorizon: 0,
      insufficientData: 0,
      irregular: 0,
      hiatus: 0,
      completed: 0,
    };
    const entries: ReleaseCalendarEntryDto[] = [];

    for (const um of library) {
      if (!um.manga) continue;
      const muId = String(um.manga.mu_id);
      const prediction = predictNextRelease(releasesByMu.get(muId) ?? [], {
        today,
        completed: um.manga.completed === true,
      });
      if (prediction.status !== 'predicted') {
        const key = {
          completed: 'completed',
          insufficient_data: 'insufficientData',
          irregular: 'irregular',
          hiatus: 'hiatus',
        }[prediction.status] as keyof ReleaseCalendarSummaryDto;
        summary[key] += 1;
        continue;
      }
      if (toDayNumber(prediction.expectedOn) > lastDay) {
        summary.beyondHorizon += 1;
        continue;
      }
      summary.predicted += 1;
      entries.push({
        muId: Number(muId),
        title: um.manga.title,
        coverUrl: um.manga.medium_cover_url || null,
        readingStatus: um.readingStatus,
        userReadChapters: um.user_read_chapters ?? 0,
        nextChapter: prediction.nextChapter,
        expectedOn: prediction.expectedOn,
        windowStart: prediction.windowStart,
        windowEnd: prediction.windowEnd,
        confidence: prediction.confidence,
        confidenceScore: prediction.confidenceScore,
        rhythm: prediction.rhythm,
        intervalDays: prediction.intervalDays,
        weekday: prediction.weekday,
        missedSlots: prediction.missedSlots,
        lastReleaseOn: prediction.lastReleaseOn,
        lastChapter: prediction.lastChapter,
      });
    }

    entries.sort(
      (a, b) =>
        a.expectedOn.localeCompare(b.expectedOn) ||
        b.confidenceScore - a.confidenceScore ||
        a.title.localeCompare(b.title),
    );
    return { today, horizonDays, entries, summary };
  }

  private async loadReleases(
    muIds: string[],
    today: string,
  ): Promise<Map<string, KnownRelease[]>> {
    const byMu = new Map<string, KnownRelease[]>();
    if (muIds.length === 0) return byMu;
    const since = fromDayNumber(toDayNumber(today) - LOOKBACK_DAYS);
    const rows = await this.releaseRepository.find({
      where: { muId: In(muIds), releasedOn: MoreThanOrEqual(since) },
      select: ['muId', 'chapter', 'releasedOn'],
    });
    for (const row of rows) {
      const key = String(row.muId);
      const list = byMu.get(key) ?? [];
      list.push({
        chapter: Number(row.chapter),
        releasedOn: String(row.releasedOn).slice(0, 10),
      });
      byMu.set(key, list);
    }
    return byMu;
  }
}
