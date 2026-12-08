import { Module } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { GlobalHttpModule } from '@/api/config/http.module';
import { LibraryModule } from '@/api/library/library.module';
import { MangasModule } from '@/api/mangas/mangas.module';
import { ReaderSignalModule } from './reader-signal/reader-signal.module';
import { RecommendationModule } from './recommendations/recommendation.module';
import { WellKnownModule } from './well-known/well-known.module';
import { FriendsModule } from './friends/friends.module';
import { CommentsModule } from './comments/comments.module';
import { SharingModule } from './sharing/sharing.module';
import { CommunityModule } from './community/community.module';
import { AuthorsModule } from './authors/authors.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReleasesModule } from './releases/releases.module';

@Module({
  imports: [
    UserModule,
    GlobalHttpModule,
    LibraryModule,
    MangasModule,
    // Collecte nocturne du signal de lecture public MangaUpdates
    // (anonymisé) — aucune route exposée, cf. `reader-signal.module.ts`.
    ReaderSignalModule,
    RecommendationModule,
    WellKnownModule,
    FriendsModule,
    CommentsModule,
    SharingModule,
    // Notes globales et recommandations des utilisateurs (2026-09-30).
    CommunityModule,
    // Pages auteur : mini bio + œuvres, depuis MangaUpdates (2026-09-30).
    AuthorsModule,
    // Centre de notifications in-app unifié (2026-10).
    NotificationsModule,
    // Calendrier prévisionnel des sorties de la bibliothèque (2026-12).
    ReleasesModule,
  ],
})
export class ApiModule {}
