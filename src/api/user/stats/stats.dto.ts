import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class ReadingActivityDto {
  @ApiProperty({ example: 12 }) chaptersLast7Days: number;
  @ApiProperty({ example: 40 }) chaptersLast30Days: number;
  @ApiProperty({ example: 18 }) chaptersThisMonth: number;
  @ApiProperty({ example: 35 }) chaptersPreviousMonth: number;
  @ApiProperty({ example: 11 }) activeDaysLast30: number;
  @ApiProperty({
    description: 'Jours consécutifs avec lecture, jusqu’à aujourd’hui ou hier',
    example: 3,
  })
  currentStreakDays: number;
  @ApiProperty({ description: 'Record sur 12 mois', example: 9 })
  longestStreakDays: number;
  @ApiProperty({ example: 3.6 }) averagePerActiveDay: number;
}

export class TopSeriesDto {
  @ApiProperty({ example: 12345 }) muId: number;
  @ApiProperty({ example: 'One Piece' }) title: string;
  @ApiProperty({ nullable: true }) coverUrl: string | null;
  @ApiProperty({
    description: 'Sessions de lecture (relectures comprises)',
    example: 87,
  })
  chaptersRead: number;
  @ApiProperty({ example: '2026-12-06T21:14:00.000Z' }) lastReadAt: string;
}

/**
 * Statistiques agrégées de l'utilisateur — Phase 2.
 *
 * Calculées à la volée depuis `user_manga` (statuts, chapitres lus) +
 * `manga.genres` (top genres). Pas de cache côté serveur pour MVP — si
 * la charge augmente, on cachera via Redis (TTL 1h, invalidate sur add/
 * remove/update de la biblio).
 */
export class UserStatsDto {
  @ApiProperty({
    description: 'Nombre de mangas par statut de lecture',
    example: {
      reading: 12,
      completed: 34,
      caughtUp: 5,
      readLater: 8,
    },
  })
  mangasByStatus: Record<string, number>;

  @ApiProperty({
    description: 'Total des chapitres lus sur toute la biblio',
    example: 1245,
  })
  totalChaptersRead: number;

  @ApiProperty({
    description:
      'Temps de lecture estimé en minutes (4 min/chapitre en moyenne)',
    example: 4980,
  })
  estimatedReadingTimeMinutes: number;

  @ApiProperty({
    description: 'Top 5 des genres les plus présents dans la biblio',
    example: ['Action', 'Romance', 'Comedy', 'Drama', 'Fantasy'],
    type: [String],
  })
  topGenres: string[];

  @ApiProperty({
    description: "Date de dernière mise à jour d'un manga (ISO)",
    example: '2026-05-10T18:42:00.000Z',
    nullable: true,
  })
  lastReadAt: string | null;

  @ApiProperty({
    description:
      'Taux de complétion : completed / (reading + completed + caughtUp + dropped). 0-1.',
    example: 0.42,
  })
  completionRate: number;

  @ApiProperty({
    description: 'Date de création du compte (ISO)',
    example: '2024-08-15T12:30:00.000Z',
  })
  accountCreatedAt: string;

  @ApiProperty({
    description: 'Nombre total de mangas dans la biblio',
    example: 59,
  })
  totalMangas: number;

  @ApiProperty({
    description:
      'Top genres avec compteurs (Stats v2 — pour les graphiques). ' +
      'Superset de `topGenres` (conservé pour compat).',
    example: [
      { genre: 'Action', count: 24 },
      { genre: 'Romance', count: 17 },
    ],
  })
  genreCounts: Array<{ genre: string; count: number }>;

  @ApiProperty({
    description:
      'Historique des dernières sessions de lecture (journal chapter_log, ' +
      'max 20, plus récentes en premier). Vide si le journal ne contient rien.',
    example: [
      {
        muId: 12345,
        mangaTitle: 'One Piece',
        chapterNumber: 1118,
        isBonus: false,
        readAt: '2026-06-10T21:14:00.000Z',
      },
    ],
  })
  readingHistory: Array<{
    muId: number;
    mangaTitle: string;
    chapterNumber: number;
    isBonus: boolean;
    readAt: string;
  }>;

  @ApiProperty({
    description:
      'Chapitres lus par semaine (8 dernières semaines, journal chapter_log). ' +
      'Clé = lundi de la semaine en ISO date (yyyy-MM-dd), valeur = nombre ' +
      'de sessions de lecture (skips exclus).',
    example: { '2026-06-08': 12, '2026-06-01': 7 },
  })
  chaptersPerWeek: Record<string, number>;

  @ApiProperty({
    description:
      'Indicateurs d’activité (journal chapter_log, skips exclus, jours du ' +
      'serveur). Ajout 2026-12 — absent des anciennes versions de l’API.',
    type: ReadingActivityDto,
  })
  activity: ReadingActivityDto;

  @ApiProperty({
    description:
      'Chapitres terminés par mois, 12 derniers mois (mois vides à 0). ' +
      'Clé = YYYY-MM, du plus ancien au plus récent.',
    example: { '2026-11': 42, '2026-12': 7 },
  })
  chaptersPerMonth: Record<string, number>;

  @ApiProperty({
    description:
      'Chapitres terminés par jour de semaine sur 12 mois : index 0 = lundi … 6 = dimanche.',
    example: [5, 3, 8, 2, 4, 12, 9],
    type: [Number],
  })
  chaptersByWeekday: number[];

  @ApiProperty({
    description:
      'Séries les plus lues (sessions du journal, tous temps), max 5.',
    type: [TopSeriesDto],
  })
  topSeries: TopSeriesDto[];
}

/** Taille de page par défaut / maximale de `GET /user/stats/history`. */
export const DEFAULT_HISTORY_PAGE = 30;
export const MAX_HISTORY_PAGE = 100;

/** Query de `GET /user/stats/history`. */
export class ReadingHistoryQueryDto {
  @ApiPropertyOptional({
    description: `Taille de page (défaut ${DEFAULT_HISTORY_PAGE}, max ${MAX_HISTORY_PAGE})`,
    example: DEFAULT_HISTORY_PAGE,
    minimum: 1,
    maximum: MAX_HISTORY_PAGE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_HISTORY_PAGE)
  limit?: number;

  @ApiPropertyOptional({
    description:
      'Curseur opaque : `nextCursor` de la page précédente (entrées STRICTEMENT plus anciennes)',
    example: '18342',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cursor?: number;
}

export class ReadingHistoryItemDto {
  @ApiProperty({
    description: 'Identifiant de la session (stable)',
    example: 18342,
  })
  id: number;
  @ApiProperty({ example: 12345 }) muId: number;
  @ApiProperty({ example: 'One Piece' }) mangaTitle: string;
  @ApiProperty({ nullable: true }) coverUrl: string | null;
  @ApiProperty({ example: 1118 }) chapterNumber: number;
  @ApiProperty({ example: false }) isBonus: boolean;
  @ApiProperty({ example: '2026-06-10T21:14:00.000Z' }) readAt: string;
}

export class ReadingHistoryPageDto {
  @ApiProperty({
    type: [ReadingHistoryItemDto],
    description: 'Plus récentes d’abord',
  })
  items: ReadingHistoryItemDto[];

  @ApiProperty({
    nullable: true,
    description: 'Curseur de la page suivante ; null = fin de l’historique',
    example: '18311',
  })
  nextCursor: string | null;
}
