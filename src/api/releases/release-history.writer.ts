import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MangaRelease } from './manga-release.entity';
import { ReleaseObservation } from './release-observation.mapper';

/**
 * Écrit les sorties observées dans `manga_release`.
 *
 * - **Séries connues seulement** : la jointure sur `manga` écarte les séries
 *   absentes de la base (même doctrine que le job des sorties : ce flux ne
 *   crée jamais de fiche, il n'applique pas le filtre NSFW du catalogue).
 * - **Date la plus ancienne** : `LEAST` à l'upsert — un groupe qui publie le
 *   même chapitre plus tard ne déplace pas sa première parution.
 * - **Best-effort** (`recordSafely`) : l'historique sert le calendrier, il ne
 *   doit jamais faire échouer le job qui l'alimente.
 */
@Injectable()
export class ReleaseHistoryWriter {
  private readonly logger = new Logger(ReleaseHistoryWriter.name);

  constructor(
    @InjectRepository(MangaRelease)
    private readonly repository: Repository<MangaRelease>,
  ) {}

  /** Upsert ensembliste ; renvoie le nombre de lignes insérées ou avancées. */
  async record(observations: ReleaseObservation[]): Promise<number> {
    if (observations.length === 0) return 0;
    const rows: unknown = await this.repository.query(
      `
      INSERT INTO "manga_release" ("mu_id", "chapter", "released_on")
      SELECT v.mu_id, v.chapter, v.released_on
      FROM unnest($1::bigint[], $2::int[], $3::date[])
        AS v(mu_id, chapter, released_on)
      JOIN "manga" m ON m."mu_id" = v.mu_id
      ON CONFLICT ("mu_id", "chapter") DO UPDATE
        SET "released_on" = LEAST("manga_release"."released_on", EXCLUDED."released_on")
        WHERE EXCLUDED."released_on" < "manga_release"."released_on"
      RETURNING "id"
      `,
      [
        observations.map((o) => o.muId),
        observations.map((o) => o.chapter),
        observations.map((o) => o.releasedOn),
      ],
    );
    return Array.isArray(rows) ? rows.length : 0;
  }

  /** Comme [record], mais n'échoue jamais (journalise et renvoie 0). */
  async recordSafely(observations: ReleaseObservation[]): Promise<number> {
    try {
      return await this.record(observations);
    } catch (err) {
      this.logger.warn(
        `[release-history] écriture ignorée : ${
          (err as Error)?.message ?? err
        }`,
      );
      return 0;
    }
  }
}
