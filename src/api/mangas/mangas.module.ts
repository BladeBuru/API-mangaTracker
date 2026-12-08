import { Module, forwardRef } from '@nestjs/common';
import { MangasController } from './mangas.controller';
import { MangaCoversController } from './manga-covers.controller';
import { HomeSectionsController } from './home/home-sections.controller';
import { HomeSectionsService } from './home/home-sections.service';
import { HomeSectionQueryBuilder } from './home/home-sections.query';
import { MangasService } from './mangas.service';
import { HelperService } from './helper.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Manga } from './manga.entity';
import { MangaRecommendation } from './manga-recommendation.entity';
import { UserManga } from './user-manga.entity';
import User from 'src/api/user/user.entity';
import { UserService } from 'src/api/user/user.service';
import { LibraryModule } from '../library/library.module';
import { LibraryService } from '../library/library.service';
import { ChapterLogService } from '../library/chapter-log.service';
import { ChapterReportService } from '../library/chapter-report.service';
import { LibraryMangaResolverService } from '../library/library-manga-resolver.service';
import { ReadingStatusAutoUpdateService } from '../library/reading-status-auto-update.service';
import { UserMangaChapterLog } from '../library/user-manga-chapter-log.entity';
import { MangaChapterReport } from '../library/manga-chapter-report.entity';
import { UpdateMangaService } from './update-manga.service';
import { MangaSyncService } from './sync-manga.service';
import { CatalogSyncService } from './catalog-sync.service';
import { CatalogHydrationService } from './catalog-hydration.service';
import { CatalogReleasesService } from './catalog-releases.service';
import { CatalogPageIngestService } from './catalog-page-ingest.service';
import { CatalogShardPlannerService } from './catalog-shard-planner.service';
import { CatalogShardRunnerService } from './catalog-shard-runner.service';
import { CatalogTypeBackfillService } from './catalog-type-backfill.service';
import { MuJobLockModule } from './mu-job-lock.module';
import { RecoGraphIngestService } from './reco-graph-ingest.service';
import { RecoGraphBackfillService } from './reco-graph-backfill.service';
import { CatalogSyncState } from './catalog-sync-state.entity';
import { CoverProxyService } from './cover-proxy.service';
import { RecoCacheModule } from '../recommendations/reco-cache.module';
import { DismissalModule } from '../recommendations/dismissal.module';
import { MangaTranslation } from './manga-translation.entity';
import { DescriptionTranslationService } from './translation/description-translation.service';
import { DeeplProvider } from './translation/deepl.provider';
import { GtxProvider } from './translation/gtx.provider';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReleasesModule } from '../releases/releases.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Manga,
      MangaRecommendation,
      MangaTranslation,
      CatalogSyncState,
      User,
      UserManga,
      UserMangaChapterLog,
      MangaChapterReport,
    ]),
    forwardRef(() => LibraryModule),
    // LibraryService est re-déclaré dans les providers ci-dessous → son
    // injection de RecoCacheService doit être résolue DANS ce contexte
    // (hotfix-v0-10-1 US-4). Module autonome, pas de cycle. Idem pour
    // ChapterLogService / ChapterReportService (chantiers A & B) et leurs
    // entités dans le forFeature ci-dessus.
    RecoCacheModule,
    // Recos de la fiche détail (`getRecommendationsAsQuickView`) : elles
    // doivent exclure les titres écartés par l'utilisateur, comme tous les
    // autres chemins. Module autonome → pas de cycle mangas ↔ recommendations.
    DismissalModule,
    // Verrou MU partagé — instance unique pour TOUS les jobs MangaUpdates,
    // y compris ceux qui vivent hors de ce module (`ReaderSignalModule`).
    MuJobLockModule,
    // Notifications « nouveaux chapitres » : ReadingStatusAutoUpdateService
    // est re-déclaré ici. Module feuille → pas de cycle.
    NotificationsModule,
    // Historique des sorties (calendrier prévisionnel) : le job des sorties
    // y écrit au passage. Module feuille → pas de cycle.
    ReleasesModule,
  ],
  controllers: [
    MangasController,
    MangaCoversController,
    // Accueil facon Netflix (`/mangas/home/sections`) : lecture BDD seule.
    HomeSectionsController,
  ],
  providers: [
    MangasService,
    HelperService,
    UserService,
    LibraryService,
    ChapterLogService,
    ChapterReportService,
    // Fiche locale des écritures de bibliothèque (tolère une panne MU).
    LibraryMangaResolverService,
    // Même doctrine que ChapterReportService : re-déclaré ici pour être
    // résolu dans CE contexte (MangasService, CatalogReleasesService et
    // ChapterReportService en dépendent). Stateless → deux instances OK.
    ReadingStatusAutoUpdateService,
    UpdateMangaService,
    MangaSyncService,
    CatalogSyncService,
    CatalogShardPlannerService,
    CatalogShardRunnerService,
    CatalogPageIngestService,
    CatalogHydrationService,
    CatalogReleasesService,
    // Rattrapage de `manga.type` (bibliothèques au boot + nightly 01:00).
    // Le verrou MU partagé vient désormais de `MuJobLockModule` (importé
    // ci-dessus) : le re-déclarer ici en fabriquerait une seconde instance
    // dès qu'un autre module porte un job MU.
    CatalogTypeBackfillService,
    // Graphe de voisinage MangaUpdates (2026-09-09) : l'ingestion est
    // branchée sur les fiches `/series/{id}` déjà téléchargées (coût réseau
    // nul), le rattrapage a son propre créneau nocturne (07:00) et partage
    // le verrou MU — fourni par `MuJobLockModule` (importé), et NON déclaré
    // ici : un second provider créerait une seconde instance et le verrou ne
    // verrouillerait plus rien.
    RecoGraphIngestService,
    RecoGraphBackfillService,
    CoverProxyService,
    HomeSectionsService,
    HomeSectionQueryBuilder,
    DescriptionTranslationService,
    DeeplProvider,
    GtxProvider,
  ],
  exports: [HelperService, UpdateMangaService, MangaSyncService, MangasService],
})
export class MangasModule {}
