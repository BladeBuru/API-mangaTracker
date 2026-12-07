import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_CALENDAR_DAYS = 14;
export const MAX_CALENDAR_DAYS = 60;

/** Query de `GET /library/release-calendar`. */
export class ReleaseCalendarQueryDto {
  @ApiPropertyOptional({
    description: `Horizon en jours à partir d'aujourd'hui (défaut ${DEFAULT_CALENDAR_DAYS}, max ${MAX_CALENDAR_DAYS})`,
    example: DEFAULT_CALENDAR_DAYS,
    minimum: 1,
    maximum: MAX_CALENDAR_DAYS,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_CALENDAR_DAYS)
  days?: number;
}

/** Une sortie estimée d'une série de la bibliothèque. */
export class ReleaseCalendarEntryDto {
  @ApiProperty({ example: 13933874837 })
  muId: number;

  @ApiProperty({ example: 'Futsu no Keionbu' })
  title: string;

  @ApiProperty({ nullable: true, example: 'https://cdn.mangaupdates.com/…' })
  coverUrl: string | null;

  @ApiProperty({
    description: 'Statut de lecture dans la bibliothèque',
    example: 'reading',
  })
  readingStatus: string;

  @ApiProperty({
    description: 'Dernier chapitre TERMINÉ par l’utilisateur',
    example: 130,
  })
  userReadChapters: number;

  @ApiProperty({ description: 'Chapitre attendu', example: 132 })
  nextChapter: number;

  @ApiProperty({
    description: 'Date estimée (YYYY-MM-DD)',
    example: '2026-12-12',
  })
  expectedOn: string;

  @ApiProperty({ example: '2026-12-11' })
  windowStart: string;

  @ApiProperty({ example: '2026-12-13' })
  windowEnd: string;

  @ApiProperty({ enum: ['high', 'medium', 'low'] })
  confidence: 'high' | 'medium' | 'low';

  @ApiProperty({
    description: 'Score 0-1 derrière `confidence`',
    example: 0.92,
  })
  confidenceScore: number;

  @ApiProperty({ enum: ['weekly', 'fixed_interval'] })
  rhythm: 'weekly' | 'fixed_interval';

  @ApiProperty({ description: 'Intervalle médian en jours', example: 7 })
  intervalDays: number;

  @ApiProperty({
    nullable: true,
    description: 'Jour ISO (1 = lundi … 7 = dimanche) si le rythme y est calé',
    example: 6,
  })
  weekday: number | null;

  @ApiProperty({
    description: 'Dates attendues déjà passées sans sortie',
    example: 0,
  })
  missedSlots: number;

  @ApiProperty({ example: '2026-11-28' })
  lastReleaseOn: string;

  @ApiProperty({ example: 131 })
  lastChapter: number;
}

/** Séries de la bibliothèque SANS date estimée, par motif. */
export class ReleaseCalendarSummaryDto {
  @ApiProperty({ description: 'Séries de la bibliothèque' })
  total: number;
  @ApiProperty({ description: 'Prédites dans l’horizon' })
  predicted: number;
  @ApiProperty({ description: 'Prédites, mais au-delà de l’horizon' })
  beyondHorizon: number;
  @ApiProperty({ description: 'Moins de 4 sorties connues' })
  insufficientData: number;
  @ApiProperty({ description: 'Rythme trop irrégulier' })
  irregular: number;
  @ApiProperty({ description: 'Pause longue (hiatus)' })
  hiatus: number;
  @ApiProperty({ description: 'Séries terminées' })
  completed: number;
}

export class ReleaseCalendarDto {
  @ApiProperty({ description: 'Date du jour côté serveur (YYYY-MM-DD)' })
  today: string;

  @ApiProperty({ example: 14 })
  horizonDays: number;

  @ApiProperty({
    type: [ReleaseCalendarEntryDto],
    description: 'Triées par date estimée',
  })
  entries: ReleaseCalendarEntryDto[];

  @ApiProperty({ type: ReleaseCalendarSummaryDto })
  summary: ReleaseCalendarSummaryDto;
}
