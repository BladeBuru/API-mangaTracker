import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Manga } from '@/api/mangas/manga.entity';

/**
 * Date de première parution connue d'un chapitre (source : flux des sorties
 * MangaUpdates). Une ligne par `(mu_id, chapter)` — on garde la date la plus
 * ancienne vue (`LEAST` à l'upsert). Sert au calendrier prévisionnel des
 * sorties (`release-predictor.ts`).
 *
 * Donnée de CATALOGUE, aucune donnée personnelle : rien à exporter ni à
 * purger au titre du RGPD. Migration `1796601600000`.
 */
@Entity('manga_release')
@Index('UQ_manga_release_mu_chapter', ['muId', 'chapter'], { unique: true })
export class MangaRelease {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'mu_id', type: 'bigint' })
  muId: string;

  @ManyToOne(() => Manga, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'mu_id', referencedColumnName: 'mu_id' })
  manga?: Manga;

  /** Chapitre entier (plage « 12-13 » → 13, « 12.5 » → 12). */
  @Column({ type: 'int' })
  chapter: number;

  /** Date calendaire de parution (`release_date` MU filtrée, sinon date d'ajout). */
  @Column({ name: 'released_on', type: 'date' })
  releasedOn: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
