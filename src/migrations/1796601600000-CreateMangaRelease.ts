import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Calendrier prévisionnel des sorties (2026-12-07).
 *
 * - `manga_release` : date de première parution connue de chaque chapitre
 *   d'une série (flux `/v1/releases/search` de MangaUpdates). Une ligne par
 *   `(mu_id, chapter)`, cible de l'`ON CONFLICT` des upserts
 *   (`ReleaseHistoryWriter`). FK CASCADE vers `manga.mu_id` comme les autres
 *   tables du domaine. Index `(mu_id, released_on)` : lecture des sorties
 *   récentes d'une bibliothèque.
 * - `manga.release_history_fetched_at` : filigrane du rattrapage nocturne de
 *   l'historique des séries en bibliothèque (`ReleaseHistoryBackfillService`).
 *   NULL = jamais rattrapée → priorité maximale.
 *
 * Données de catalogue uniquement (aucune donnée personnelle). Additive,
 * idempotente, démarre vide ; `down` la retire entièrement.
 */
export class CreateMangaRelease1796601600000 implements MigrationInterface {
  name = 'CreateMangaRelease1796601600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "manga_release" (
        "id" SERIAL NOT NULL,
        "mu_id" bigint NOT NULL,
        "chapter" integer NOT NULL,
        "released_on" date NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_manga_release_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_manga_release_manga" FOREIGN KEY ("mu_id")
          REFERENCES "manga"("mu_id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_manga_release_mu_chapter" ON "manga_release" ("mu_id", "chapter")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_manga_release_mu_released" ON "manga_release" ("mu_id", "released_on")`,
    );
    await queryRunner.query(
      `ALTER TABLE "manga" ADD COLUMN IF NOT EXISTS "release_history_fetched_at" TIMESTAMP WITH TIME ZONE NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "manga" DROP COLUMN IF EXISTS "release_history_fetched_at"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "manga_release"`);
  }
}
