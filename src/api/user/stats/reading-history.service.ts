import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserMangaChapterLog } from '@/api/library/user-manga-chapter-log.entity';
import {
  DEFAULT_HISTORY_PAGE,
  MAX_HISTORY_PAGE,
  ReadingHistoryPageDto,
  ReadingHistoryQueryDto,
} from './stats.dto';

/**
 * Historique complet de lecture, paginé par curseur (`GET /user/stats/history`).
 *
 * Source : journal additif `user_manga_chapter_log` (chapitres TERMINÉS,
 * skips exclus). Curseur = `id` de la dernière ligne servie, tri `id DESC` :
 * `read_at` est TOUJOURS posé par la base à l'insertion (`CreateDateColumn`,
 * aucun chemin n'écrit une date antérieure), donc l'ordre des `id` est celui
 * des lectures — et un entier ne souffre pas de la perte de précision
 * micro → milli-secondes qu'un curseur sur `read_at` subirait en JSON.
 */
@Injectable()
export class ReadingHistoryService {
  constructor(
    @InjectRepository(UserMangaChapterLog)
    private readonly chapterLogRepository: Repository<UserMangaChapterLog>,
  ) {}

  async getPage(
    userId: number,
    query: ReadingHistoryQueryDto,
  ): Promise<ReadingHistoryPageDto> {
    const limit = Math.min(
      Math.max(1, query.limit ?? DEFAULT_HISTORY_PAGE),
      MAX_HISTORY_PAGE,
    );
    const qb = this.chapterLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.manga', 'manga')
      .where('log.user_id = :userId', { userId })
      .andWhere('log.isSkipped = false');
    if (query.cursor !== undefined) {
      qb.andWhere('log.id < :cursor', { cursor: query.cursor });
    }
    const rows = await qb
      .orderBy('log.id', 'DESC')
      // `limit` et non `take` : jointure many-to-one, pas de doublons à
      // dédoublonner (take ajouterait une sous-requête DISTINCT inutile).
      .limit(limit + 1)
      .getMany();

    const page = rows.slice(0, limit);
    return {
      items: page.map((log) => ({
        id: log.id,
        muId: Number(log.manga?.mu_id ?? 0),
        mangaTitle: log.manga?.title ?? '',
        coverUrl: log.manga?.medium_cover_url || null,
        chapterNumber: Number(log.chapterNumber),
        isBonus: log.isBonus,
        readAt: log.readAt.toISOString(),
      })),
      nextCursor: rows.length > limit ? String(page[page.length - 1].id) : null,
    };
  }
}
