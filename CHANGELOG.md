# Changelog

Toutes les modifications notables de ce projet sont documentées dans ce fichier.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/) · Versioning : [SemVer](https://semver.org/lang/fr/).

---

## [Unreleased] — historique complet, statistiques enrichies, calendrier des sorties (branche `feat/historique-calendrier`)

> **Rétrocompatible** : aucun endpoint existant modifié, champs uniquement ajoutés à `/user/stats`. Déployer l'API AVANT l'app.

### Added

- **Historique complet de lecture** — `GET /user/stats/history?limit=&cursor=` : chapitres terminés (journal, skips exclus), plus récents d'abord, pagination par curseur (`nextCursor`), 1-100 par page.
- **Statistiques enrichies** — `/user/stats` renvoie en plus `activity` (7 j, 30 j, mois courant / précédent, jours actifs, série en cours, record, moyenne par jour actif), `chaptersPerMonth` (12 mois), `chaptersByWeekday` et `topSeries` (5 séries les plus lues). Données de l'utilisateur seul.
- **Calendrier prévisionnel des sorties** — `GET /library/release-calendar?days=14` : prochaine sortie **estimée** de chaque série de la bibliothèque (rythme hebdo / intervalle fixe détecté, fenêtre, niveau de confiance) + décompte des séries sans estimation (données insuffisantes, irrégulière, hiatus, terminée). Prédiction pure et testée (`release-predictor.ts`).
- **Historique des sorties** — table `manga_release` + colonne `manga.release_history_fetched_at` (migration `1796601600000`, réversible). Alimentée au passage par le job des sorties (02:00, sans requête MU de plus) et par un rattrapage nocturne (00:30, 60 séries en bibliothèque par nuit, verrou MU partagé, `RELEASE_HISTORY_BACKFILL_*`).

### Tests

- `npx jest src/api/releases src/api/user/stats src/api/mangas/catalog-releases.service.spec.ts src/api/mangas/mu-release.mapper.spec.ts` (tests unitaires, sans base) ; requêtes SQL réelles (upsert `unnest`, agrégats) **non exécutées contre PostgreSQL**.

---

## [Unreleased] — lot d'octobre (API, branche `fix/lot-octobre-api`)

> **Déployer l'API AVANT l'app** : l'app (développée en parallèle) consomme `/notifications`, `/friends/sent` et le champ `relation`.

### Added

- **Centre de notifications** — table `notification` (migration `1788912000000`), `GET /notifications` (pagination `before`), `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`. Demandes et acceptations d'amitié, partages, invitations aux groupes de lecture, nouveaux chapitres (une notification non lue par lecteur et par manga, mise à jour à chaque hausse). Purge nocturne (lues > 30 j, toutes > 90 j). Incluses dans l'export et le résumé RGPD.
- **`GET /friends/sent`** — demandes d'amitié envoyées en attente.

### Changed

- **Recherche d'amis** — nom affiché en plus de l'identifiant, sans casse ni accents ; les personnes déjà en relation sont renvoyées avec leur état (`relation`) au lieu d'être masquées.
- **Codes HTTP** — 409 pour une demande d'ami déjà envoyée / déjà amis (messages distincts) et pour un manga déjà dans la bibliothèque (400 avant) ; 200 pour `POST /sharing/inbox/mark-seen` et `POST /mangas/comments/:id/report` (201 avant).
- **Rate limiting** — quotas comptés par IP client réelle (dernier saut de `X-Forwarded-For` ; `CF-Connecting-IP` seulement depuis un edge Cloudflare, en-têtes forgés ignorés) au lieu de l'adresse du proxy, et par utilisateur pour les écritures sociales (demande d'ami, commentaires, signalements, groupes de lecture, partages).

### Fixed

- **Statut « à jour » → « en cours »** — la bascule automatique échouait en silence depuis sa mise en service (requête réécrite par TypeORM : `relation "manga_id" does not exist`).
- **Progression refusée quand MangaUpdates est indisponible** — si la fiche locale existe, l'enregistrement d'un chapitre ne dépend plus du rafraîchissement MU ; un timeout MU donne 503 et non 500.
- **Total de chapitres inconnu (0)** — la progression n'est plus bloquée par un plafond à 0.
- **Note de la bibliothèque** renvoyée en nombre (`7.5`) et non en texte (`"7.50"`).

### Tests

- `npm test` : **792 tests verts** avec PostgreSQL (703 avant), dont 11 d'intégration sur les notifications, la recherche d'amis et les cascades RGPD.

---

## [Unreleased] — retours utilisateurs d'octobre

### Fixed

- **Déconnexions en usage multi-appareils** — rotation du refresh token tolérante (`AuthHelper.rotateSession`, transaction + verrou `pessimistic_write`) : la session échangée est marquée `rotated_at` / `replaced_by_id` au lieu d'être supprimée ; un rejeu dans les **2 minutes** (réponse perdue, deux requêtes simultanées) renvoie la session courante de la chaîne (5 sauts max), au-delà → 401. Sessions tournées purgées après 1 jour (migration `1788825600000`, additive et idempotente).
- **Gardes JWT en 401** — `JwtAuthGuard` / `RefreshTokenGuard` levaient 403 (`Forbidden`) sur un jeton absent ou expiré : le client ne tentait pas de refresh. Tolérance d'horloge de 30 s sur les deux stratégies ; `POST /auth/refresh` n'est plus limité par le throttler global (un refresh refusé déconnectait).
- **« Si vous avez aimé » vide pour la plupart des titres** — la liste ne lisait que les liens `manual` MangaUpdates (≈ 2,6 % des titres). Les suggestions calculées (`category`) sont désormais incluses, sans votes, avec `muSuggested: true` ; tri : total, votes app, poids de suggestion, id.
- **Recommandations par co-lecture** — le demandeur est exclu de ses propres co-lectures (`co-reading.query.ts`).
- **Graphe MU re-téléchargé à chaque fiche** — `reco_graph_attempted_at` est posé à chaque ingestion ; la fiche détail et le moteur de recommandations n'en redemandent pas pendant la durée du cache.

### Tests

- `npm test` : **703 tests verts** (671 avant), dont `session-rotation.integration.spec.ts` (8) et 3 nouveaux tests d'intégration communauté sur un vrai PostgreSQL. Les suites d'intégration partagent un verrou consultatif (`integration-db.helper-spec.ts`) : plus de collisions en parallèle.

---

## [Unreleased] — claude/brave-pasteur-gszxre (retours utilisateurs de septembre)

### Added

- **Recommandations des utilisateurs** — table `user_manga_recommendation` (migration `1788739200000`, un vote par utilisateur et par paire, cascade à la suppression du compte, `CHECK` source ≠ cible) ; `GET /mangas/:muId/community-recommendations` (votes MangaUpdates `manual` + votes Manga Tracker, fusionnés et triés par total), `PUT` / `DELETE /mangas/:muId/community-recommendations/:targetMuId` (idempotent, fiche minimale créée pour une cible inconnue, 60 votes/heure par utilisateur).
- **Synthèse des notes** — `GET /mangas/:muId/ratings` : note globale et total des votes, lus en base (aucun appel MangaUpdates).
- **Pages auteur** — `GET /authors/:authorId` : fiche MangaUpdates (`/v1/authors/{id}`) et œuvres (`/v1/authors/{id}/series`), enrichies par le catalogue local ; une tentative par appel (8 s), cache mémoire 24 h, requêtes simultanées dédupliquées, échecs mémorisés 5 min, œuvres adultes retirées, fiche partielle si la liste des œuvres échoue.
- **`manga.rating_votes`** (migration `1788652800000`) — nombre de votants MangaUpdates, rempli par la fiche détail et le catalogue nocturne (colonne protégée).

### Changed

- **Note globale** — `aggregateRating` fusionne au prorata des votes réels quand le nombre de votants MangaUpdates est connu (`(V × MU + n × locale) / (V + n)`, total = `V + n`) ; repli sur l'ancien poids fixe (50) sinon. `GET /mangas/:id` expose `mu_rating_votes` et `total_rating_votes`. Toujours calculée à la lecture (RETRO-011).
- **Corps JSON limités à 300 ko** (100 ko par défaut) : un profil portant une photo échouait en 413, nom à afficher compris.
- **`PATCH /user/profile`** — `displayName` rogné, `null` l'efface.
- **`PUT /user/name`** — mêmes règles qu'à l'inscription (3-32 caractères, pas d'email) et 409 sur un identifiant déjà pris (500 auparavant).

### Tests

- `npm test` : **671 tests verts** (642 avant), dont 9 d'intégration sur un vrai PostgreSQL (`community.integration.spec.ts`, migrations comprises ; ignorés sans `DATABASE_HOST`, toujours exécutés en CI).
- Vérifié à la main sur l'API compilée + PostgreSQL 16 local : toutes les migrations depuis une base vide, les nouvelles routes (200/400/403/409/503), un profil avec photo de 150 ko (200, 413 avant).

### À valider après déploiement

- Format réel des réponses MangaUpdates `/v1/authors/*` : l'hôte était injoignable depuis l'environnement de développement ; le lecteur est défensif (plusieurs formes acceptées, fiche partielle plutôt qu'erreur).

---

## [Unreleased] — perf/budgets-nocturnes

### Changed

- **déploiement** : `CATALOG_SYNC_HYDRATION_BUDGET` 800 → **2 500** et `RECO_GRAPH_BACKFILL_PAGES_PER_RUN` 1 500 → **5 000**. Le **débit** vers MangaUpdates est inchangé — `CATALOG_SYNC_DELAY_MS` reste à 2 000 ms, soit 30 req/min, la moitié du plafond anonyme. Ce qui change, c'est la **durée** utilisée : les jobs ne consommaient que ~79 min de requêtes sur une fenêtre nocturne de 7 h, dont ~3 h de vide entre la fin de l'hydratation (~04:00) et le graphe (07:00), puis 17 h d'inactivité jusqu'au créneau suivant.

### Contexte — mesuré sur la production le 2026-09-10

- **Hydratation** : 8 000 / 148 243 fiches traitées (5,4 %), très exactement 800/nuit depuis dix nuits. Reste **140 090 fiches jamais tentées**. Pas d'effet tapis roulant : sur les 8 000 tentées, seules **119** sont revenues encore incomplètes (98,5 % de réussite), donc le budget supplémentaire attaque bien du stock neuf et non des reprises.
- **Graphe de recommandation** : 1 500 / 148 243 (1,0 %) après une seule nuit. Reste 146 743.
- **Type** : 50 174 fiches (34 %) sans type, et le backfill dédié est **terminé** (154/154 shards) — il ne couvrait que Manhwa et Manhua, jamais Manga. Vérifié : l'hydratation remplit le type sur 99,1 % des fiches qu'elle touche et le graphe sur 100 %. La couverture du type se boucle donc avec le balayage du graphe.

### Dimensionnement

- Contrainte réelle : `MuJobLockService` est en **« skip, jamais attendre »**. Un job qui déborde sur le créneau du suivant lui fait perdre sa nuit entière. Les budgets sont donc taillés pour tenir dans leur créneau avec marge : hydratation 2 500 × 2 s = 83 min (03:50 → ~05:13, avant le créneau 05:30 réservé à la collecte du signal de lecture, aujourd'hui dormante) ; graphe 5 000 × 2 s = 167 min (07:00 → ~09:50, rien derrière jusqu'à 01:00).
- Effet attendu : hydratation **~56 nuits** (début novembre 2026 au lieu de mars 2027), graphe **~30 nuits** (mi-octobre 2026 au lieu de mi-décembre), et les 50 174 fiches sans type réparées mi-octobre.

### Coût assumé

- `manga_recommendation` grossit plus vite. Mesuré : **6,8 liens par œuvre source, 227 o par lien**. Le balayage complet du catalogue donne ~1 M de lignes, soit **~218 Mo** — la base passerait de 74 Mo à ~300 Mo. Accélérer ne change pas ce total, seulement la date à laquelle on l'atteint. (L'estimation antérieure du memory-bank, ~350-417 Mo, partait d'un ratio de 13 liens/fiche ; la mesure donne moins.)
- `CATALOG_SYNC_DELAY_MS` n'est **pas** touché. C'est la seule marge de sécurité contre un bannissement, et « ne pas se faire bannir » est l'exigence n°1 inscrite dans `mu-job-lock.service.ts`. À noter : le plafond MangaUpdates de 60 req/min est affirmé deux fois dans le code sans référence à leur documentation — il n'a pas été revérifié ici.

### Observation non traitée

- `CATALOG_SYNC_PAGES_PER_RUN` est toujours à 600, alors que son commentaire prévoyait de le rebaisser « une fois le catalogue complet » — ce qui est le cas (99/99 shards terminés). Il consomme ~20 min de fenêtre nocturne par nuit. Non modifié ici : ce budget pilote aussi le rafraîchissement des shards tous les 30 jours, et je n'ai pas mesuré l'impact d'une baisse sur ce cycle.

---

## [Unreleased] — docs/credits-mangaupdates

### Changed

- **CGU §2 et §5.2** : les recommandations personnalisées reposent désormais sur les liens de similarité et les recommandations de catégorie publiés par la communauté MangaUpdates. Le texte le dit, précise que ces liens sont croisés avec la bibliothèque de l'utilisateur **sur nos serveurs** (aucune donnée utilisateur ne part chez MangaUpdates), et acte le **crédit visible** exigé par leurs conditions d'utilisation — crédit affiché dans l'application depuis la 0.15.0 (accueil, listes complètes, profil).
- **Politique de confidentialité §3 et §4** : la finalité « Recommandations personnalisées » et la ligne sous-traitant MangaUpdates décrivent le croisement réel. Les requêtes vers MangaUpdates ne portent que sur des **identifiants de séries** — jamais sur un compte, jamais sur une bibliothèque.

### Notes

- **Versions légales inchangées** (`CURRENT_TOS_VERSION = 1.0`, `CURRENT_PRIVACY_VERSION`) : il s'agit d'une précision de provenance et d'une attribution, pas d'un changement de traitement des données personnelles ni des obligations de l'utilisateur. Aucun re-consentement n'est donc déclenché.
- ⚠️ **Si la collecte du signal de lecture public est un jour activée**, ce sera un changement de traitement : les deux versions devront être incrémentées et le flux de re-consentement se déclenchera pour tous les comptes.
- Les deux documents portent toujours « Date d'entrée en vigueur : À compléter avant publication » et l'avertissement « à faire valider par un juriste ». Ce commit ne lève ni l'un ni l'autre.
## [Unreleased] — fix/reco-order-stable

> Basée sur `master` (452ea39). **Stabilité, pas pertinence** : à vivier identique, le classement rendu est le même qu'avant — seuls les ex æquo, jusqu'ici arbitraires, sont désormais départagés. Aucun algorithme de scoring ni de sélection n'a été touché. Aucune migration.

### Contexte

Signalé en prod : « les recommandations de la page d'accueil, une fois que je déplie, ne sont pas forcément les mêmes dans l'ordre ». L'accueil demande `limit=10`, la page « Voir tout » `limit=50`.

Cause racine : `limit` et `offset` faisaient partie de la clé de cache (`flat:all:10:0` vs `flat:all:50:0`). Deux tailles de page = deux entrées de cache = **deux calculs complets et indépendants**. Et ce calcul n'était pas déterministe : tris par score sans départage secondaire, ordre d'insertion du `scoreMap` issu d'une course `Promise.all`, `getRawMany()` tronqué sans `ORDER BY`, écritures en tâche de fond modifiant `type` — la clé même du regroupement de l'entrelacement — entre deux requêtes proches.

Relevé sur la prod le 2026-09-09 (`npm run verify:reco-order`) : **21 à 51 positions du classement final sur 202-232** ne se distinguaient que par un score strictement égal, soit **10 à 22 % du classement laissé au hasard de l'ordre de lecture de Postgres**.

### Fixed

- **recommendations** : **une seule unité de calcul par `(utilisateur, genre)`**. `limit`/`offset` sortent de la clé de cache ; la **liste canonique** entière est calculée et mise en cache, la pagination n'est plus qu'un `slice` appliqué APRÈS le cache, au hit comme au miss. Toute taille de page est donc un préfixe de la même liste : `limit=10` est exactement le début de `limit=50`. Contrat client inchangé
- **recommendations** : **ordre total partout où un tri précède une troncature** (`reco-ordering.ts`) — départage par `mu_id` croissant, identifiant immuable qu'aucune tâche de fond ne réécrit. `recommendation-dto-builder` (pool + top 3 des sources), `catalog-candidate` (candidats, genres favoris, sources par genre), `reco-graph-scoring` (voisins `category` et `related`), `sleeper-hits` (score sleeper + top communauté), `genre-section`, `scoreRecos` (40 meilleurs poids par source). **Un tri stable ne suffisait pas** : `Array.prototype.sort` est stable par rapport à l'ordre d'ENTRÉE, lequel n'était lui-même pas reproductible
- **recommendations** : `ORDER BY` explicites là où un résultat tronqué n'en avait aucun — `RecoGraphCandidateService.loadLinks` (`getRawMany` puis `slice(0, 12)` par source), `fetchByTypeBuckets` (`LIMIT` sur ~147 000 lignes de catalogue : la note à la frontière de troncature est partagée par **6 à 17 lignes**, que Postgres pouvait permuter librement), `MangasService.getCachedRecommendations`, `SleeperHitsService.buildTopCommunityDtos`
- **recommendations** : **accumulation des scores indépendante de la course `Promise.all`**. Les contributions sont additionnées, et l'addition flottante n'est pas associative : deux ordres d'accumulation donnent des scores qui diffèrent au dernier bit, donc un classement différent entre ex æquo. Les lectures restent parallèles, le scoring est appliqué séquentiellement dans l'ordre de la bibliothèque — elle-même désormais ordonnée par `mu_id` (`find()` sans `ORDER BY` ne garantit rien)
- **recommendations** : **démarrage à froid (bibliothèque vide) stable**. `buildColdStartRecommendations` rend la liste canonique et n'a plus d'`offset` : son vivier valait `offset + limit + 50` puis était re-trié sur `aggregatedRating` alors que le `LIMIT` SQL classait par `AVG(user_rating)` — deux tailles de page construisaient deux viviers et deux têtes de liste différentes
- **recommendations** : **plancher sur `limit`** (`clampRecoWindow`). `ParseIntPipe` rejetait `limit=abc` mais laissait passer `limit=-1`, qui atteignait `slice(0, -1)` et retirait silencieusement la dernière carte. Plancher 1, plafond 500, `offset` négatif ramené à 0 — sur la liste plate comme sur `GET /recommendations/sleepers`

### Changed

- **recommendations** : au-delà de `offset + limit > 500` (taille de la liste canonique, `RECO_CANONICAL_MAX_ITEMS`), la réponse est vide là où l'ancienne pagination pouvait encore rendre des titres. Le client Flutter s'arrête proprement (page incomplète → `hasMore = false`). Le pool réel mesuré en prod est de 202 à 232 candidats : la borne n'est pas atteinte
- **recommendations** : le **démarrage à froid est désormais mis en cache** comme le reste (il était recalculé à chaque requête). L'invalidation reste immédiate : le premier manga ajouté à la bibliothèque vide l'entrée (`RecoCacheService.invalidateUser`, appelé par `LibraryService` et `DismissalService`)
- **recommendations** : `library-affinity.ts` devient la source unique de `statut × note perso × récence`, qui existait à l'identique dans trois fichiers tous documentés comme « miroir de `RecommendationService.computeMultiplier` ». Résultats numériques inchangés

### Added

- **config** : `RECO_CANONICAL_MAX_ITEMS` (optionnelle, défaut 500 = limite max d'une page, bornée à [500, 2000]) — taille de la liste canonique calculée et cachée par utilisateur
- **outillage** : `npm run verify:reco-order -- --user=<id>` (`test/reco-order-stability.ts`) — reconstruit deux fois la liste canonique d'un utilisateur réel sur la **base de production en lecture seule** (SELECT uniquement, aucun appel MangaUpdates), et vérifie que les deux constructions sont identiques, que `limit=10` est le préfixe exact de `limit=50`, et que deux pages consécutives se recollent. Affiche aussi le nombre d'ex æquo et le coût mémoire du cache

### Mémoire du cache (mesurée en prod, 2026-09-09)

| | Avant | Après |
|---|---|---|
| Entrées par utilisateur | 1 par taille de page × page visitée (jusqu'à ~10) | **1** par filtre de genre |
| Cartes en mémoire | 10 pages × 50 = les mêmes 500 cartes | 202-232 cartes réelles |
| Coût mesuré | — | **91 à 104 Kio** par utilisateur (**225 Kio** au plafond de 500) |

Une carte de recommandation pèse ≈ 378 o en JSON, ≈ 460 o en tas Node. `RecoCacheService.MAX_ENTRIES` (5 000) est inchangé : le cache canonique **réduit** le nombre d'entrées par utilisateur, il ne l'augmente pas.

### Tests

642 tests verts (606 → 642). 12 cas de stabilité (`recommendation.service.spec.ts`), 9 cas sur `reco-ordering.spec.ts`, 15 sur `reco-pagination.spec.ts`. Dont un test qui reproduit le symptôme exact : une écriture en tâche de fond remplissant `type` entre l'accueil et « Voir tout » déplaçait **7 des 10 premières cartes** — vérifié en échec sur `452ea39`, vert sur la branche.

---

## [Unreleased] — feat/reader-signal-collect

> Basée sur `master` (0c32a8c). **Aucune route exposée, moteur de recommandation NON modifié** : ce chantier s'arrête à la donnée collectée et agrégée, prête à être branchée. Une session parallèle travaille sur le graphe de recommandations et ajoute elle aussi un job MU nocturne — le verrou `MuJobLockService` garantit qu'un seul job MangaUpdates tourne à la fois.

### Contexte

Le moteur de recommandation n'a presque aucun signal : **6 comptes, 87 lignes de bibliothèque, 4 notes, 0 rejet** (relevé en prod le 2026-09-09). Aucun filtrage collaboratif n'est possible là-dessus. MangaUpdates expose des listes de lecture **publiques** dont les `series_id` **sont déjà nos `mu_id`** — aucune table de correspondance à construire.

### Added

- **reader-signal** : **collecte nocturne du signal de lecture public MangaUpdates, anonymisée à l'ingestion**. Cron **05:30** (+ jitter 0-10 min), budget `READER_SIGNAL_BUDGET_PER_RUN` (1 000 requêtes ≈ 33 min à 1 req / 2 s), verrou MU partagé, backoff `mu-backoff.ts`, disjoncteur après 5 échecs consécutifs, curseurs persistants dans `catalog_sync_state` (`reader-signal:disc:<seau>`)
- **reader-signal** : **étage de découverte** — `GET /v1/lists/similar/{type}/{mu_id}` sur les cinq types de liste. Chaque réponse est **déjà du signal exploitable** (jusqu'à 100 lecteurs avec leur note pour la série sondée) : une requête de découverte n'est jamais perdue, même si l'extraction ne suit pas
- **reader-signal** : **étage d'extraction** — `GET /v1/lists/public/{uid}` puis une requête par liste publique (`perpage` 1000, une page suffit presque toujours). Fenêtre de rafraîchissement `READER_SIGNAL_READER_TTL_DAYS` (30 j) : un lecteur déjà collecté n'est pas ré-extrait
- **reader-signal** : **ciblage prioritaire équilibré par type** — bibliothèques utilisateurs d'abord (les seuls titres depuis lesquels le moteur aura à recommander demain), puis la tête de chaque type en **round-robin à part égale**, manhwa et manhua servis en premier
- **reader-signal** : **agrégation locale des co-occurrences œuvre↔œuvre** (`ReaderSignalAggregateService`, cron 06:30, **aucune requête réseau**). Recalcul intégral `TRUNCATE` + `INSERT` dans une transaction, score cosinus dans [-1, 1], les deux sens de chaque paire stockés
- **reader-signal** : `purgeRawSignal` (`READER_SIGNAL_RAW_TTL_DAYS`, **désactivée par défaut**) — purge des lignes brutes une fois les agrégats calculés. C'est le geste qui matérialise la minimisation RGPD ; les agrégats y survivent
- **mangas** : `MuJobLockModule` — le verrou MU partagé extrait de `MangasModule` dans son propre module. Tant qu'il était un simple provider, tout module qui le re-déclarait en obtenait une **seconde instance** et le verrou ne verrouillait plus rien

### RGPD — conçu dès le départ, pas ajouté après

- **Hachage à l'ingestion.** Le `user_id` MangaUpdates est transformé en **HMAC-SHA256 salé** (`READER_SIGNAL_HASH_SALT`, secret d'environnement, jamais versionné, jamais loggé) **avant toute écriture ET avant toute lecture en base**. HMAC et non SHA-256 nu : les `user_id` MU forment un espace énumérable, un hash non salé se casserait par table arc-en-ciel et la pseudonymisation serait cosmétique
- **Fail-closed.** Sans sel valide (absent ou < 32 caractères), le job se désactive et **aucun appel réseau n'est fait**. Pas de sel par défaut : il serait dans le dépôt
- **Aucun champ identifiant persisté.** `user_name`, l'URL de profil, `series_title` et `series_url` sont présents dans les payloads MU et sont écartés **dès le mapper** — ni lus, ni copiés, ni loggés. Test explicite sur l'ensemble EXACT des colonnes écrites
- **Le `user_id` en clair ne quitte jamais la mémoire du run.** C'est pourquoi les deux étages sont couplés dans un même run : il ne peut pas exister de file d'attente de lecteurs persistée entre deux nuits
- **Chemin de sortie du champ des données personnelles** : lignes brutes → agrégats œuvre↔œuvre (plus aucun individu représenté) → purge possible des lignes brutes
- **Usage MangaUpdates** : 1 req / 2 s, verrou partagé avec tous les autres jobs MU, écritures idempotentes (rien n'est re-demandé sans raison), fenêtre de rafraîchissement pour ne pas re-collecter les mêmes comptes chaque nuit

### Pondération (justifiée dans `reader-signal-weights.ts` et `decisions.md`)

| Type de liste | Affinité | Pourquoi |
|---|---|---|
| `complete` | **+1,00** | Le lecteur est allé au bout : intérêt ET persévérance. Type le plus dense |
| `read` | **+0,60** | Engagement réel, aucun verdict — il peut abandonner demain |
| `wish` | **+0,25** | Intention seule, fortement biaisée par la hype |
| `hold` | **-0,25** | Pause : négatif mais ambigu, il peut reprendre |
| `unfinished` | **-0,50** | Abandon assumé — **le signal qui manque totalement au produit** |

Les négatifs sont plus petits en valeur absolue parce qu'ils sont ~5× moins nombreux (mesuré sur Solo Leveling : complete 100 / read 100 / wish 56 / unfinished 32 / hold 18) et plus bruités (scanlation arrêtée, temps disponible, changement de plateforme).

Quand une note existe : **`w = min(affinité de la note, affinité du type)`**. Un `min` et non un produit : un produit ferait basculer « abandonné + mal noté » en POSITIF. Le `min` permet à une note basse de rendre n'importe quelle ligne négative (un `complete` noté 2/10 est un rejet) sans jamais rendre positif un abandon ni hisser une intention.

Contribution d'un lecteur à une paire : `w(a) × w(b)`, **sauf quand les deux affinités sont négatives, où elle vaut 0**. Sinon deux négatifs se multiplieraient en positif : « il a abandonné les deux » deviendrait une raison de recommander. La version SQL est **générée** depuis les mêmes constantes, jamais recopiée.

### BDD

- Migration `1788566400000-CreateReaderSignalTables` — additive et idempotente (`hasTable` / `CREATE INDEX IF NOT EXISTS`), trois tables qui démarrent vides, aucune migration de data :
  - `reader_signal` — `user_hash char(64)`, `mu_id bigint`, `list_type varchar(16)`, `rating numeric(4,2) NULL`, `collected_at timestamptz`. Unicité `(user_hash, mu_id, list_type)` (support de l'`ON CONFLICT`), index sur `mu_id` et sur `user_hash`. **Pas de clé étrangère vers `manga`** : le job n'ingère que des séries déjà connues (filtrage applicatif), mais une purge du catalogue ne doit pas supprimer en cascade du signal déjà agrégé
  - `reader_profile` — fenêtre de rafraîchissement par lecteur (hash + compteurs, rien d'autre)
  - `reader_cooccurrence` — `mu_id_a`, `mu_id_b`, `co_readers`, `weight`, `score`, `computed_at`. Index `(mu_id_a, score DESC)` : l'ordre exact de la lecture du moteur
- Le `down()` nettoie aussi les lignes `catalog_sync_state` en `reader-signal:%`

### Sonde réelle MangaUpdates (2026-09-09, ~60 requêtes espacées de 2 s)

- Les trois endpoints répondent **200 sans authentification**
- `/lists/similar/{type}/{mu_id}` : `{total_hits, users:[{user_id, user_name, user_rating, intersect_count, percent_match}]}`. **`total_hits` vaut le nombre RENVOYÉ, pas le nombre de lecteurs** — plafonné à 100, tri `user_id` croissant, aucune pagination. `intersect_count` et `percent_match` sont toujours `null` en anonyme. **404** sur type invalide ou série inconnue
- `/lists/public/{user_id}` : tableau des listes **publiques** uniquement, `[]` si aucune. Un compte peut exposer **plusieurs listes du même type** (listes personnalisées : un compte observé expose `read` / `complete` / `read`)
- `POST /lists/public/{uid}/search/{lid}` : `{total_hits, page, per_page, list, results:[{series_id, series_title, series_url, metadata}]}`. **`metadata.user_rating` n'existe que si le propriétaire a activé `list.options.show_rating`** (4 comptes sur 6 dans l'échantillon) — son absence ne veut donc PAS dire « non noté ». **404** si la liste n'est plus publique
- **`perpage` accepte jusqu'à 1000** (écho `per_page: 1000`, 926 résultats rendus) ; **2000 et 5000 sont silencieusement coercés à 25** — l'écho `per_page` fait foi
- **Densité par type** (`similar/complete`, top-3 notés de chaque type) : Manga 100 / 100 / 100 · Manhwa 100 / 59 / 55 · Manhua 100 / 32 / 7. Part notée entre 20 et 60 %
- **Coût d'extraction** (8 lecteurs tirés au hasard parmi 561 découverts) : **3,38 listes publiques par lecteur en moyenne**, 0 compte sans liste publique → **4,38 requêtes par lecteur**
- **Rendement de la file réelle** (découverte 5 types sur les 3 premières cibles du seau bibliothèque, 15 requêtes) : **659 lignes de signal, 532 lecteurs uniques, 21 % notées** → **43,9 lignes et 35,5 lecteurs uniques par requête**. Sur une série en cours, `read` sature à 100 là où `complete` s'effondre (Nano Machine : `complete=4`, `read=100`) — les cinq types sont bien nécessaires

### Vérifié en prod (lecture seule, 2026-09-09)

- Les trois tables et les sept noms d'index sont **libres** ; le timestamp `1788566400000` n'est pas dans `typeorm_migrations` (dernière appliquée : `1788393600000-AddReadingPositionToUserManga`) ; aucune ligne `catalog_sync_state` en `reader-signal:%`
- Types de jointure conformes : `manga.mu_id` et `user_manga.manga_id` sont tous deux `bigint`, `manga.genres` est `json` (d'où `json_array_elements_text` plutôt que l'opérateur `jsonb ?|`)
- Filtre NSFW validé sur la vraie colonne (165 lignes concernées) ; plan d'exécution de la requête de ciblage sur `idx_manga_type`
- **Focus set réel : 4 526 œuvres — 1 516 manhwa, 1 504 manhua, 1 503 manga**, plus 77 titres de bibliothèque. Soit ~10 M de paires possibles au lieu de 147 261² sans cette borne

### Tests

- +138 tests (412 → **550**), 9 suites ajoutées. Couverture : hachage (même entrée → même hash, sel différent → hash différent, refus sans sel, aucune fuite de l'identifiant d'origine), **ensemble EXACT des colonnes écrites** et absence de pseudo / URL / `user_id` dans tout ce qui part en base, mapping des réponses MU réelles (avec et sans `show_rating`, listes multiples du même type, type inconnu ignoré), idempotence (`ON CONFLICT`, `COALESCE` sur la note, SQL identique entre deux agrégations), budget jamais dépassé et part réservée à la découverte, verrou MU (retrait, libération, libération sur échec), fenêtre de rafraîchissement, **série sans aucun lecteur**, 404 traités comme cas nominaux, disjoncteur (échecs consécutifs, remise à zéro sur succès), équilibre par type du round-robin, remise à zéro des curseurs, pondération (chaque cas de signe, monotonie, bornes) et sémantique de l'agrégat

### Non fait — délibérément

- **Aucun endpoint public, moteur de recommandation non modifié** : la session parallèle y travaille. Le branchement se fait par une seule lecture indexée (voir `progress.md`)
- **Migration non appliquée** : aucune base PostgreSQL locale accessible. La prod n'a été utilisée qu'en **lecture seule** ; la première application se fera par `migrationsRun` au déploiement
- **Purge des lignes brutes désactivée par défaut** (`READER_SIGNAL_RAW_TTL_DAYS=0`) : tant que la pondération et le périmètre peuvent bouger, il faut pouvoir recalculer les agrégats depuis le brut
- **Points de conformité restants à trancher** (juridique, hors compétence de cette session) : base légale et test de mise en balance de l'intérêt légitime, information des personnes concernées, durée de conservation à fixer, inscription au registre des traitements, position sur les données sensibles révélées indirectement. Détail dans `progress.md`

## [Unreleased] — feat/reco-graph-mu

> Basée sur `master` (`0c32a8c`). **API seule** : aucun changement de contrat, le client Flutter n'a rien à mettre à jour — sauf la mention de crédit MangaUpdates (cf. « À faire côté app »).

### Added
- **mangas** : **le graphe de recommandations œuvre-à-œuvre de MangaUpdates entre dans l'API**. `GET /v1/series/{id}` renvoie TROIS voisinages, et un seul était ingéré — le moins pertinent. Mesuré le 2026-09-09 sur Solo Leveling (`15180124327`, Manhwa) : `recommendations` (suggestions manuelles, poids 2-3) donne *Kimetsu no Yaiba*, *Vinland Saga*, *Mieruko-chan* — des mangas japonais sans rapport ; `category_recommendations` (dérivé des votes de catégorie, poids 27 000-38 000) donne *Solo Leveling: Ragnarok*, *I Am the Final Boss*, *I Am the Sorcerer King* — exactement le bon voisinage manhwa ; `related_series` donne les suites et spin-offs avec leur `relation_type`. Les deux derniers n'avaient jamais été lus
- **mangas** : `RecoGraphIngestService` — écrit le graphe à partir d'une réponse `/series/{id}` **déjà téléchargée**, donc à **coût réseau nul**. Branché sur `MangasService.getMangaDetails` (ouverture d'une fiche, et surtout les 800 fiches par nuit de `CatalogHydrationService`, qui l'appelle en boucle) et sur `fetchAndCacheRecommendations`. Upserts idempotents, stubs `manga` `ON CONFLICT DO NOTHING`, rattrapage des covers manquantes, et écriture null-safe du `type` de la série source (présent dans la même réponse, et c'est lui qui alimente le prorata de type)
- **mangas** : `RecoGraphBackfillService` — job nocturne **07:00 + jitter 0-10 min**, budget `RECO_GRAPH_BACKFILL_PAGES_PER_RUN` (défaut **1 500** fiches ≈ 50 min à 1 req / 2 s). Priorise ce qui compte : (0) titres présents dans une bibliothèque, (1) cibles déjà servies en recommandation, (2) titres éligibles aux sections de l'accueil (cover + genres + note ≥ 7), (3) le reste, mieux notés d'abord. Verrou MU partagé (`MuJobLockService`, « skip, jamais attendre »), backoff `mu-backoff.ts`, disjoncteur après 5 fiches consécutives en échec, curseur d'état dans `catalog_sync_state` (ligne `reco-graph`)
- **recommendations** : `RecoGraphCandidateService` + `reco-graph-scoring.ts` — le graphe devient **la source principale de candidats**. Pour chaque œuvre appréciée de la bibliothèque (statut `completed` / `caughtUp` / `reading`, ou note perso ≥ 7), ses voisins `category` puis `related` entrent dans le pool, poids normalisés, contributions cumulées, exclusion stricte de la bibliothèque et des titres écartés, puis prorata de type inchangé (`interleaveByTypeMix`)
- **outillage** : `npm run measure:reco-graph -- --user=<id>` (`test/reco-graph-impact.ts`) — compare AVANT/APRÈS sur la base de **production en lecture seule** et imprime la répartition par type ET l'origine des cartes servies. Deux modes : `--live` (voisinages lus à chaud sur MU à 1 req / 2 s, mis en cache disque — utilisable AVANT le déploiement) et `--db` (lecture de `manga_recommendation`, après quelques nuits de rattrapage)

### Changed
- **mangas** : `MangasService.getCachedRecommendations(muId, kinds = ['manual'])` filtre désormais l'origine des liens. **Garde-fou central** : les poids `category` (27 000-38 000) entrant tels quels dans `scoreRecos` ou dans les recos de la fiche détail écraseraient tout le scoring existant. Le contrat de la fiche détail (`GET /mangas/recommendations/:muId`) est donc strictement inchangé
- **mangas** : `MangasService.saveRecommendations` délègue son écriture à `RecoGraphIngestService` (signature publique inchangée). `mangas.service.ts` repasse de 635 à 576 lignes, sous la limite de 600 du repo
- **recommendations** : le graphe est consulté **avant** l'arbitrage cache / fetch bloquant. Quand il répond, l'utilisateur n'attend plus les fiches MU manquantes ; le rattrapage du cache manuel part en arrière-plan comme avant

### Décisions (documentées dans le code et `docs/specs/recommendations/spec-technique.md`)
- **Une colonne `kind`, pas trois tables.** Les trois voisinages ont exactement la même forme (source, cible, titre, poids) et les mêmes consommateurs (moteur de recommandation, priorisation de l'hydratation, section `hidden_gems`). Trois tables auraient imposé un `UNION ALL` dans chaque lecture, trois upserts et trois index de cible, pour zéro information supplémentaire
- **L'unicité passe de `(source, cible)` à `(source, kind, cible)`.** Une même paire existe souvent sous plusieurs origines (une suite est aussi recommandée par catégorie) et les poids ne sont pas comparables : l'ancienne contrainte aurait fait s'écraser les trois signaux l'un l'autre. `kind` en deuxième position pour que l'index serve aussi « tous les liens `category` de ces sources », la requête du moteur
- **Normalisation relative À LA SOURCE.** Le poids `category` est proportionnel à la popularité de la série source, pas à la qualité du voisin : ramené à `w / wmax` du groupe (source, `category`) puis multiplié par `CATEGORY_TOP_CONTRIBUTION` (30), le meilleur voisin d'une source vaut 30 qu'elle soit best-seller ou confidentielle — c'est la préférence de l'utilisateur (statut × note × récence, le multiplicateur historique) qui départage. 30 est calibré entre la moyenne des poids `manual` (12) et leurs valeurs exceptionnelles (220) : le graphe domine le pool sans faire disparaître une recommandation manuelle massivement votée
- **Les `related` ne sont pas des découvertes** — mais ils ne sont pas non plus à jeter. Une suite d'une œuvre **terminée ou à jour** est une vraie proposition (*Solo Leveling: Ragnarok*), une suite d'une série qu'on lit au chapitre 12 est un spoiler. Retenus donc uniquement depuis une source `completed` / `caughtUp`, hors relations « même œuvre, autre support » (`Adapted From`, `Adaptation`, `Alternate Version` — le roman dont le manhwa est tiré est le même récit), et à contribution forfaitaire basse (10, sous la moyenne des liens `manual`). Le stockage, lui, garde TOUT : le jour où l'on voudra proposer le roman d'un manhwa, la donnée sera là sans re-télécharger le graphe
- **Le graphe ADDITIONNE, contrairement au catalogue.** `CatalogCandidateService` n'ajoute jamais son score à une entrée déjà scorée par MU (une affinité de genres ne doit pas doubler une reco humaine). Ici l'inverse : un titre à la fois recommandé manuellement, voisin de catégorie et suite d'une œuvre terminée est un meilleur candidat que chacun de ces signaux isolément
- **Créneau 07:00.** Les créneaux MU occupés sont 01:00 (rattrapage de type), 02:00 (sorties), 03:30 (catalogue puis hydratation enchaînée — terminée à 04:19 le 2026-09-09). 07:00 laisse près de trois heures de marge après l'hydratation et évite **05:30 / 06:30**, occupés par un chantier parallèle (collecte de listes de lecteurs MU puis agrégation) ; le budget par défaut (≈ 50 min) s'achève vers 07:50, très loin du 01:00 suivant. Le verrou partagé reste le garde-fou en cas de débordement ou de déploiement pendant un job
- **Le curseur du rattrapage est un filigrane par ligne** (`manga.reco_graph_attempted_at`), pas un `OFFSET`. L'ordre de parcours dépend de l'usage et change d'une nuit à l'autre (un titre entre en bibliothèque, une note arrive) : un offset sauterait des séries. Même doctrine que `hydration_attempted_at` ; `catalog_sync_state` porte l'état de la passe (séries traitées, éligibles restantes, statut)

### BDD
- Migration `1788480000000-AddRecoGraphKindToMangaRecommendation` : `manga_recommendation.kind varchar(16) NOT NULL DEFAULT 'manual'` (les **17 825 liens existants sont marqués `manual` par un UPDATE explicite** avant la pose du NOT NULL — rien n'est détruit), `manga_recommendation.relation_type varchar(48) NULL`, index unique `IDX_manga_reco_source_kind_recommended_unique (source_mu_id, kind, recommended_mu_id)` créé **avant** la suppression de `IDX_manga_reco_source_recommended_unique` (la table n'est jamais sans garde-fou d'unicité), `manga.reco_graph_attempted_at timestamptz NULL`. Additive et idempotente (`hasColumn` / `IF NOT EXISTS`), sûre avec `migrationsRun: true`. Le `down` supprime les liens non-`manual` avant de recréer l'ancienne contrainte (sans quoi elle serait violée)

### Tests
- +56 tests (412 → 468), 5 suites ajoutées : `reco-graph.mapper.spec.ts` (formats plat ET imbriqué, poids nuls, ids invalides, auto-références, dédoublonnage par cible — indispensable, PostgreSQL refuse un `ON CONFLICT DO UPDATE` qui toucherait deux fois la même ligne —, payloads aberrants), `reco-graph-ingest.service.spec.ts` (les trois `kind`, cible de conflit `(source, kind, cible)` = préservation des liens existants, stubs `ON CONFLICT DO NOTHING`, covers seulement si absentes, `type` source null-safe, idempotence), `reco-graph-scoring.spec.ts` (normalisation relative à la source, ordre de grandeur des poids `manual`, plafond par source, gating des `related`, exclusions), `reco-graph-candidate.service.spec.ts` (jamais `manual`, cumul multi-sources, addition sur une entrée existante, exclusions, dégradation sans lever), `reco-graph-backfill.service.spec.ts` (budget, ordre de priorité, verrou pris/libéré, filigrane même en échec, curseur cumulé, passe terminée, disjoncteur). Plus un describe dans `recommendation.service.spec.ts` : **AVANT** (sans candidats manhwa, le prorata ne peut rien faire) / **APRÈS** (le pool se remplit, 8 manhwa sur 10), transmission du set d'exclusion, absence de fetch bloquant, home segmentée

### Mesuré sur la production (lecture seule, 2026-09-09)
- État de départ : `manga_recommendation` = **17 825 liens sur 3 812 séries** (2,6 % d'un catalogue de 147 261 titres), poids 2-220 (moyenne 12,1), cibles à 84 % `Manga` / 7,5 % `Manhwa` / 1 % `Manhua`. **12 titres sur 77** en bibliothèque avaient un lien sortant. 100 % des cibles existent déjà dans `manga`
- `npm run measure:reco-graph -- --user=1 --top=30` (68 titres, profil 74,6 % Manhwa / 14,5 % Manhua / 8,4 % Manga) : pool **218 → 390** candidats ; **origine des 30 cartes servies : 23 venaient du catalogue local (heuristique « même genre, bien noté ») et 7 de liens manuels → 24 viennent du voisinage réel MU, 4 de liens manuels, 2 du catalogue** ; **25/30 titres renouvelés**. Répartition par type quasi stable (66,7 % → 63,3 % de manhwa) : le prorata de type de 2026-09-05 tenait déjà le format, ce qui change ici c'est la **pertinence** des candidats
- `--user=3 --top=20` (10 titres) : 18/20 cartes issues du graphe (contre 16/20 du catalogue avant), 18/20 renouvelées
- 15 cibles du graphe sur 174 sont absentes du catalogue local — d'où les stubs `manga` créés à l'ingestion
- **Vérification de la migration (lecture seule)** : le timestamp `1788480000000` n'est pas dans `typeorm_migrations` (dernière appliquée : `1788393600000-AddReadingPositionToUserManga`) ; les noms `kind`, `relation_type`, `reco_graph_attempted_at` et `IDX_manga_reco_source_kind_recommended_unique` sont libres ; **aucune paire `(source_mu_id, recommended_mu_id)` n'est en double**, l'élargissement de la contrainte ne peut donc rien casser ; aucune ligne `reco-graph` dans `catalog_sync_state`. `manga_recommendation` pèse 3,3 Mo pour 17 825 liens
- **Volumétrie à surveiller** : ~13 liens par fiche visitée. Couvrir les 147 261 séries (≈ 98 nuits à 1 500 fiches) porterait la table à ~1,9 M de lignes, **estimées ~350 Mo index compris**. Si c'est trop, baisser `RECO_GRAPH_BACKFILL_PAGES_PER_RUN` ou restreindre le rattrapage aux rangs 0-2 suffit — le rang 3 (« le reste du catalogue ») est le seul qui pousse vraiment le volume

### À faire côté app (Flutter)
- **Crédit MangaUpdates** : la politique d'usage de leur API demande d'attribuer les données. Ajouter une mention « Suggestions fournies par MangaUpdates » (lien `https://www.mangaupdates.com`) sous les listes de recommandations et sur la fiche détail

---

## [Unreleased] — feat/reading-position

> Basée sur `master` (3e76e55). **Déployer l'API AVANT le client Flutter** : une session Flutter code contre le contrat ci-dessous en parallèle.

### Added
- **library** : **reprise de lecture inter-appareils**. Le besoin, dans les mots du propriétaire : *« vérifier que le suivi est bien enregistré, même en base. Quand on s'arrête en plein milieu d'un chapitre, il faut regarder les données. Si on le rouvre sur tablette, vérifier que ça fonctionne bien. »* Jusqu'ici la position DANS un chapitre ne vivait que dans les `SharedPreferences` de l'appareil (clé `scroll_position_<muId>_<chapitre>`) : passer du téléphone à la tablette repartait au début du chapitre. Rien n'était synchronisé
- **library** : `PUT /library/reading-position` (JWT) — corps `{ muId, chapter, positionPercent }`, réponse `200 { "ok": true }`. `400` si `positionPercent` sort de [0, 100] ou si `chapter < 0` ; `404` si le manga n'est pas dans la bibliothèque de l'utilisateur. **N'écrit QUE les trois colonnes de position** : ni `user_read_chapters`, ni `readingStatus`, ni `lastUpdated`
- **library** : `GET /library/:muId/reading-position` (JWT) — `200 { chapter, positionPercent, updatedAt }` (ISO 8601) ou **`204` sans corps** quand il n'y a aucune position en cours. Permet au lecteur d'interroger un seul manga à son ouverture, sans charger toute la bibliothèque
- **library** : `MangaQuickViewDto.currentChapter`, `.currentPositionPercent`, `.currentPositionUpdatedAt` — champs **optionnels**, exposés en bloc (ou pas du tout) par `GET /library/all`. Additifs : un consommateur actuel voit exactement la réponse d'avant. Les colonnes viennent de la ligne `user_manga` déjà chargée, aucune requête supplémentaire (pas de N+1)
- **library** : `UserScopedThrottlerGuard` — base extraite de `UserThrottlerGuard` (tracking par `req.user.id`, throttler nommé isolé du `default` global) et partagée avec le nouveau `ReadingPositionThrottlerGuard` (60 écritures/min et par utilisateur). `PUT /library/reading-position` porte `@SkipThrottle({ default: true })` : le quota par IP du throttler global serait un budget partagé par tous les lecteurs derrière NPMplus

### Changed
- **library** : `PUT /library/chapter` **invalide la position de lecture devenue caduque** — quand le nouveau `user_read_chapters` atteint ou dépasse `current_chapter`, le chapitre où l'on lisait est terminé et les trois colonnes repassent à NULL **dans le même UPDATE** que le pointeur (donc dans la même transaction que le backfill du journal). Aucune requête supplémentaire, aucun N+1. La condition porte sur la valeur FINALE du pointeur, pas sur le sens de la variation : une correction à la baisse qui laisse malgré tout le chapitre en cours derrière elle rend la position tout aussi caduque

### Décisions (documentées dans le code et `docs/specs/library/spec-technique.md`)
- **Pourquoi PAS `user_manga_chapter_log.scrollPosition`** (la colonne existait déjà, vide en prod : 0 ligne non nulle sur 406). `user_manga_chapter_log` est un journal **additif de chapitres TERMINÉS** — plusieurs lignes par (user, manga, chapitre) : replays, skips, backfill de `PUT /library/chapter`. Y chercher « où en est l'utilisateur » imposerait un `DISTINCT ON` sur toute la table à chaque ouverture du lecteur, et le backfill de progression créerait des lignes concurrentes de celles du lecteur. Un état « en cours » est un **singleton** par (user, manga) : sa place est sur `user_manga`, à côté du pointeur, où il se lit sans jointure dans la requête que `GET /library/all` fait déjà. La colonne du journal reste en place et inchangée (le lecteur peut continuer à y écrire un offset brut à titre d'historique)
- **Un pourcentage, pas des pixels.** La hauteur rendue d'un chapitre dépend de l'écran (largeur, densité, zoom, taille du texte) : un offset capturé sur téléphone ne veut rien dire sur tablette. `smallint` 0-100 — 1 % de granularité, très en deçà du seuil perceptible pour une reprise. Un pourcentage fractionnaire envoyé par le client est accepté et arrondi (pas de 400)
- **`current_chapter` ≠ `user_read_chapters`.** Dernier chapitre TERMINÉ contre endroit où l'on LIT : on peut avoir terminé 12 chapitres et être à 40 % du 13e. Les confondre ferait « valider » un chapitre parce qu'on l'a ouvert
- **Anti-régression sans horloge client.** Le contrat ne transporte aucun horodatage : le serveur ne peut pas comparer deux horloges. Seul signal disponible, la fraîcheur du stockage — tant que la dernière position acceptée a **moins de 2 minutes** (`STALE_WRITE_GRACE_MS`), une position en retrait **sur le même chapitre** est traitée comme le rejeu d'un appareil en retard et ignorée (réponse 200 quand même). Passé la fenêtre, elle est acceptée : plus personne ne lit activement, c'est une vraie relecture. La règle est auto-résolutive, elle ne peut pas bloquer durablement un appareil légitime
- **Un changement de chapitre passe toujours** — c'est une navigation délibérée, pas un rejeu. Le cas « le téléphone rejoue le chapitre 12 pendant qu'on lit le 13 sur la tablette » se corrige seul à l'écriture suivante de la tablette ; le bloquer empêcherait une relecture légitime d'un chapitre antérieur
- **Jamais bloquant.** Hors 400 et 404, toute anomalie d'écriture est journalisée (`Logger.warn`, sans donnée personnelle) et renvoie `{ ok: true }` : personne ne doit voir une erreur au milieu d'un chapitre parce que la base a hoqueté
- **`GET /library/:muId/reading-position` renvoie 204 aussi quand le manga n'est plus en bibliothèque** — « pas de position » est la seule information utile au lecteur qui s'ouvre, et cela évite une 404 sur un titre retiré depuis un autre appareil

### BDD
- Migration `1788393600000-AddReadingPositionToUserManga` : `user_manga.current_chapter int NULL`, `current_position_percent smallint NULL`, `current_position_updated_at timestamptz NULL` (`timestamptz` et non `timestamp` comme le `lastUpdated` historique : la donnée est comparée entre appareils potentiellement dans des fuseaux différents) ; contrainte `chk_user_manga_reading_position` (percent 0-100, chapitre ≥ 0 — l'invariant doit survivre à une correction SQL manuelle) ; index composite `idx_user_manga_user_id_manga_id` (les deux nouvelles routes filtrent exactement sur ce couple, comme toutes les mutations de bibliothèque ; la table ne portait qu'un index sur `manga_id` seul). Additive et idempotente (`hasColumn` / `IF NOT EXISTS` / lookup `pg_constraint`), aucune migration de data : toutes les lignes restent à NULL = « aucune lecture en cours », comportement identique à aujourd'hui tant qu'aucun client n'écrit

### Tests
- +23 tests (389 → 412), 2 suites ajoutées (`reading-position.service.spec.ts`, `reading-position.controller.spec.ts`) : écriture nominale, ensemble EXACT des colonnes écrites (garde-fou « ne touche jamais `user_read_chapters` »), 404 hors bibliothèque, arrondi du pourcentage, rejeu ignoré, progression en avant acceptée, écriture idempotente à position égale, retour en arrière accepté après la fenêtre de grâce, changement de chapitre toujours accepté, échec BDD non bloquant, lecture 204 (sans position / hors bibliothèque), lecture ISO 8601, bornes du DTO (0, 100, -1, 101, chapitre négatif, fractionnaire accepté), 204 vs 200 côté controller. Côté `library.service.spec.ts` : invalidation de la position dans le MÊME UPDATE que le pointeur (chemin transactionnel ET chemin de repli séquentiel), exposition et omission des champs sur les cartes de bibliothèque

### Vérifié en prod (lecture seule, 2026-09-06)
- `user_manga` : 87 lignes, 80 kB, 6 utilisateurs, 66 entrées `reading`. Les trois noms de colonnes sont libres, le nom d'index `idx_user_manga_user_id_manga_id` et le nom de contrainte `chk_user_manga_reading_position` aussi, et le timestamp `1788393600000` n'est pas dans `typeorm_migrations` (dernière appliquée : `1788220800000-AddTypeToManga`)
- `user_manga_chapter_log` : 406 lignes, **`scrollPosition` non nul sur 0 d'entre elles** — la colonne n'a jamais été alimentée, elle ne pouvait donc pas servir de source pour la reprise
- Syntaxe du `CASE` d'invalidation et de l'expression du `CHECK` validées par des `SELECT` équivalents sur la prod (aucune écriture, aucun DDL)
- SQL réellement généré par TypeORM vérifié hors connexion (métadonnées d'entités seules) : `UPDATE "user_manga" SET "user_read_chapters" = $1, "readingStatus" = $2, "lastUpdated" = $3, "current_chapter" = CASE WHEN "current_chapter" IS NOT NULL AND $4 >= "current_chapter" THEN NULL ELSE "current_chapter" END, …` — mapping propriété → colonne conforme, paramètre lié 3 fois

### Non fait
- **Migration non appliquée et smoke test HTTP non joué** : aucune base PostgreSQL locale accessible (instance sur `127.0.0.1:5432` présente mais mot de passe inconnu, Docker Desktop arrêté, `development.env` absent). La base de production a été utilisée **en lecture seule uniquement**
- **Le détail manga n'expose pas la position** : `MangaDetailsDto` (`POST /library/save`, `GET /mangas/:id`) n'est pas porté par le contexte utilisateur — y ajouter les champs demanderait de le rendre user-scoped, hors périmètre. `GET /library/:muId/reading-position` couvre le besoin à l'ouverture du lecteur
- **Chapitres décimaux (12.5) non gérés par le pointeur de reprise** : `current_chapter` est un `int` (contrat imposé), un `chapter` fractionnaire est donc rejeté en 400. Le journal `POST /library/:muId/chapter-log` reste la voie pour ces chapitres (`decimal(8,2)`)

---

## [Unreleased] — feat/manga-type-recos-home

> Basée sur `master` (d7fd6fd). Déployer l'API AVANT le client Flutter (le client de l'accueil est codé en parallèle sur le contrat ci-dessous).

### Fixed
- **recommendations** : **un lecteur de manhwa ne recevait QUE des mangas**. Mesuré en prod le 2026-09-05 (77 titres en bibliothèque, ids masqués) : **73 % Manhwa, 13 % Manhua, 10 % Manga** — et le catalogue (≈ 80 000 titres, très majoritairement `Manga`) n'avait AUCUNE colonne de type. Le scoring, les candidats catalogue (`rating ≥ 7 LIMIT 300`), les sections par genre et les sleepers ne connaissaient pas le format et servaient le haut du classement par note, donc des mangas
- **mangas** : le fichier `recommendation.service.ts` (889 lignes) violait la limite de 600 lignes du repo — découpé en `SleeperHitsService` (sleepers + cold start) et `RecommendationDtoBuilderService` (pool scoré → cartes) sans changer le contrat du controller (526 lignes après)

### Added
- **mangas** : colonne **`manga.type`** (`varchar(32)` nullable : `Manga`, `Manhwa`, `Manhua`, `Novel`, `OEL`…, cf. `manga-type.ts`) persistée sur **tous** les chemins d'écriture : upsert catalogue (`record.type` du payload `/series/search`, vérifié présent le 2026-09-05), `getMangaDetails` (`type` de `/series/{id}`), `MangaSyncService`, `Manga.fromMU` → `checkManga`. `type` rejoint `PROTECTED_NULLABLE_COLUMNS` : écrit quand MU le fournit, **jamais remis à NULL**
- **mangas** : **rattrapage de `manga.type`** (`CatalogTypeBackfillService`) en deux volets — (A) **au démarrage** (+60 s) puis en tête de chaque run : `GET /series/{id}` des titres en bibliothèque sans type (1 req / 2 s) → profil de type exact dès le premier déploiement ; (B) **cron 01:00 + jitter 0-10 min** : `/series/search` filtré `type: ['Manhwa']` puis `['Manhua']` par année décroissante (2026 → 1950), pages de 100, curseur `type:<T>:year:<AAAA>` dans `catalog_sync_state`, budget `CATALOG_TYPE_BACKFILL_PAGES_PER_RUN` (200 pages ≈ 7 min), même backoff que le catalogue, disjoncteur après 3 shards en échec. Un titre trouvé en base reçoit son type, un titre absent est ingéré normalement (upsert catalogue). Un shard terminé ne repasse jamais
- **mangas** : `MuJobLockService` — **un seul job MangaUpdates à la fois** (releases 02:00, type-backfill 01:00, catalogue 03:30, rattrapage au boot). Les flags `running` par service n'empêchaient pas deux jobs différents de tourner en parallèle (ex. un déploiement pendant la synchro). Sémantique « skip, jamais attendre »
- **mangas** : `CatalogShardRunnerService` — passe de shard (curseur page par page, saturation, statut partiel, cadence 1 req / 2 s) extraite de `CatalogSyncService` et **partagée** avec le rattrapage du type : une seule implémentation de la reprise sans doublon ni trou
- **recommendations** : **profil de type** de la bibliothèque (`type-profile.ts`, pur) — part pondérée de chaque type (statut × note perso, sans décroissance temporelle : le goût pour un format est stable) — et **sélection au prorata** (`interleaveByTypeMix`, round-robin à déficit) : tout préfixe de la liste respecte ≈ les parts du profil, **jamais zéro** tant qu'il reste un candidat, ordre par score conservé dans un type. Appliqué à `GET /recommendations` (avant la pagination → pages sans trou ni doublon), `GET /recommendations/by-genre` (chaque section + ses compléments) et `GET /recommendations/sleepers`. Les candidats catalogue sont interrogés **par bucket de type** (`fetchByTypeBuckets`) pour que les manhwa existent dans le pool
- **mangas** : **accueil « façon Netflix »** — `GET /mangas/home/sections?limit=` et `GET /mangas/home/sections/:id?page=&limit=` (JWT). Lecture BDD uniquement, aucun appel MU, cache mémoire ~10 min stale-while-revalidate, sections chargées en parallèle, préchauffage 15 s après le démarrage. Contrat (figé avec le client) : `{ generatedAt, sections: [{ id, kind, params, items: MangaQuickViewDto[] }] }` et `{ id, kind, params, page, limit, total, items }`, 404 sur id inconnu. Sections : `latest`, `popular`, `community`, `top_rated`, `type:Manhwa|Manhua|Manga`, `genre:Action|Fantasy|Romance|Comedy|Drama|Adventure`, `year:<courante>|<précédente>|<rétro>`, `hidden_gems` ; sections de moins de 5 titres omises
- **mangas** : `MangaQuickViewDto.type` et `.genres` (optionnels, additifs), `MangaDetailsDto.type`, `MangaQuickViewDto.fromCatalog`
- `npm run verify:home-contract` — script de vérification du contrat de l'accueil sur fixtures (`test/home-sections.contract.ts`, ~290 titres), sans base ni serveur

### Décisions (documentées dans le code et `decisions.md`)
- **Pas de valeur « Manga » par défaut pour les `type` NULL.** Le payload `/series/search` contient `record.type` pour toutes les séries et l'upsert catalogue le persiste désormais : le catalogue nightly remplit la colonne avec la VRAIE valeur (y compris `Novel`, `OEL`, `Doujinshi`) sur chaque ligne revisitée, au plus tard à la prochaine fenêtre de rafraîchissement du shard annuel (7 j pour les deux dernières années, 30 j sinon). Un défaut fabriquerait une donnée fausse et masquerait l'information « inconnu » que les recommandations savent traiter : **type NULL = inconnu, autorisé mais pénalisé de moitié** quand la préférence est marquée (≥ 60 %). Le rattrapage dédié ne sert qu'à accélérer manhwa et manhua
- **Préférence marquée** = part dominante ≥ 60 % ; **découverte** = 5 % réservés aux types hors profil présents dans le pool ; profil ignoré si moins de la moitié (pondérée) de la bibliothèque est typée (transition avant rattrapage)
- **`latest`** = `year ≥ année courante − 1`, tri `year DESC, rating DESC NULLS LAST, total_chapters DESC, created_at DESC`. `year` est le seul signal de parution fiable : `created_at` reflète nos lots d'ingestion (56 000 lignes créées le 2026-09-04 par le rattrapage du catalogue), pas la publication ; `total_chapters` (job sorties) départage en faveur des titres qui paraissent réellement
- **`popular`** = logique de `/mangas/popular` (MU `orderby: rating`, NSFW exclus) appliquée au catalogue local : `rating DESC NULLS LAST`. **`top_rated`** = `rating ≥ 8` et `year ≥ année courante − 15` (~500 titres). **`hidden_gems`** = `rating ≥ 8`, présents dans ≤ 1 bibliothèque et < 5 liens de recommandation MU entrants (même seuil de visibilité que les sleepers), tri `rating DESC`. **`community`** = présents dans ≥ 1 bibliothèque, tri par nombre d'utilisateurs distincts (agrégat seulement, aucune donnée personnelle)
- **Ordre serveur et déduplication inter-sections** (accueil uniquement) : `latest`, `popular`, `community`, `top_rated`, types, genres, années, `hidden_gems`. Un titre n'apparaît que dans la première section qui le sélectionne ; chaque section est lue avec une surcharge ×3, puis **pages suivantes jusqu'à `limit` titres uniques** (sinon `hidden_gems`, en dernier, est affamée par `popular`/`top_rated`/types/genres qui consomment les ~200 meilleures notes). Les pages de détail ne dédupliquent pas
- **Année rétro** = `année courante − 10 − (semaine ISO % 6)`, stable sur la semaine (2026, semaine 36 → 2016)
- **Genres de l'accueil** : les 6 plus fournis du catalogue hors démographies (Romance 39 k, Drama 34 k, Fantasy 25 k, Comedy 24 k, Action 14.6 k, Adventure 8 k) ; en détail, tout genre non NSFW et non exclu des sections (`Mature`, `Yaoi`, `Yuri`, `Ecchi`)
- **Créneau du rattrapage** : 01:00 (≈ 10 min) — releases 02:00 (+10 min de jitter), catalogue 03:30 (+15 min) : aucun chevauchement même à budget quintuplé, et le verrou partagé garantit l'exclusion si un run déborde ou si un déploiement tombe pendant un job. Rythme global inchangé : 1 req / 2 s, jamais deux jobs MU en parallèle

### BDD
- Migration `1788220800000-AddTypeToManga` : `manga.type varchar(32) NULL` + index `idx_manga_type`, `idx_manga_year`, `idx_manga_rating (rating DESC NULLS LAST)`. Additive et idempotente (`hasColumn` / `IF NOT EXISTS`), aucune migration de data. Les tris de l'accueil s'appuient sur ces index (mesuré en prod SANS eux : `hidden_gems` 138-216 ms, les autres sections 3-54 ms ; en parallèle < 250 ms au premier appel, puis cache)
- `catalog_sync_state` : nouvelles lignes `type:<T>:year:<AAAA>` (pas de changement de schéma)

### Variables d'environnement (défauts appliqués si absentes)
- `CATALOG_TYPE_BACKFILL_ENABLED` (true, forcé à false si `NODE_ENV=test`), `CATALOG_TYPE_BACKFILL_PAGES_PER_RUN` (200), `CATALOG_TYPE_BACKFILL_YEAR_FLOOR` (1950), `CATALOG_TYPE_BACKFILL_TYPES` (`Manhwa,Manhua`), `CATALOG_TYPE_BACKFILL_LIBRARY_CAP` (500)

### Vérifié en prod (lecture seule, 2026-09-05)
- `manga` : 80 489 lignes, aucune colonne `type` ; `user_manga` : 87 lignes, 77 titres distincts, 4 utilisateurs ; 56 057 lignes créées le 2026-09-04 (rattrapage catalogue) → `created_at` inexploitable comme date de parution
- Répartition réelle des types en bibliothèque (via `GET /series/{id}`, 77 requêtes à 1 req / 2 s, ids utilisateurs masqués) : Manhwa 56, Manhua 10, Manga 8, OEL 2, Novel 1 — U1 : 50 Manhwa / 10 Manhua / 6 Manga / 2 OEL ; U2 : 8 Manhwa ; U3 : 6 Manhwa / 2 Manga / 1 Novel / 1 OEL ; U4 : 1 Manhwa
- `POST /series/search` avec `type: ['Manhwa'], year: '2015'` → `total_hits` 561 (9 071 sans filtre), `record.type` présent sur chaque résultat, `perpage` coercé (2 → 25)
- `manga_recommendation` : 12 684 liens, 1 854 titres recommandés distincts → trop peu pour fonder `popular` sur le graphe de recommandation (d'où la note MU)

### Tests
- +127 tests unitaires (242 → 369), 8 suites ajoutées : normalisation du type, colonne protégée, upsert avec/sans type, payload shard type, rattrapage (planificateur pur, volets A/B, budget et reprise inter-nuits, disjoncteur, verrou), verrou MU, profil de type (pondération, seuils), interleave (80 % → 16/20, jamais zéro, inconnus pénalisés, découverte, épuisement), buckets SQL, liste plate 80 % manhwa + pagination sans doublon, sections par genre et compléments par type, sleepers, candidats catalogue par type, accueil (catalogue pur, ordre, dédup, omission, cache SWR, pagination, 404, résilience, contrat controller)
- Non fait : smoke test HTTP sur base locale — aucune base PostgreSQL locale n'est configurée (`development.env` absent, Docker Desktop non démarré). Les requêtes SQL des sections ont été validées **en lecture seule sur la prod** (équivalent SQL exécuté via `pg`), pas via TypeORM

## [Unreleased] — feat/auto-status-en-cours

> Base `d7fd6fd`. Dépendance client : l'app Flutter `feat/auto-status-en-cours` (bascule locale + reflet UI). **Déployer l'API avant l'app.**

### Added
- **library** : **bascule automatique « à jour » → « en cours »**. Le besoin, dans les mots du propriétaire : *« si on détecte un nouveau chapitre sur un manga que j'ai marqué "à jour", c'est qu'on n'est plus à jour : on est "en cours". Le statut doit automatiquement changer. »* Exemple : lu jusqu'au 39, statut « à jour » ; le 40 paraît → « en cours ». Jusqu'ici la sync nocturne des sorties faisait bien monter `total_chapters`, mais **aucun statut ne suivait** : en prod, 3 entrées « à jour » étaient en réalité en retard de 22, 26 et 58 chapitres
- **library** : `ReadingStatusAutoUpdateService.flipCaughtUpToReading(muId)` — **une seule requête UPDATE ensembliste par manga** (`manga_id = X AND "readingStatus" = 'caughtUp' AND user_read_chapters < total en base`), jamais de boucle par utilisateur. `lastUpdated` mis à jour → l'entrée remonte en tête de bibliothèque. Plan vérifié en prod (`EXPLAIN`, sans écriture) : index `idx_user_manga_manga_id` + sous-requête indexée sur `manga.mu_id`. Best-effort : une erreur BDD est journalisée (`Logger.error`) et renvoie 0 — le total, déjà écrit, reste la source de vérité ; ni la fiche détail, ni le job, ni le signalement n'échouent à cause de cet effet secondaire. Log `Logger` du nombre de lignes basculées

### Changed
- **Branché sur les trois chemins qui font monter `manga.total_chapters`** — tous, pas un de plus, pour que la règle vaille aussi **app fermée** :
  1. `CatalogReleasesService.applyUpdates` (sorties MU, cron 02:00) — nouveau compteur `statusFlips` dans le bilan et le log du run
  2. `ChapterReportService.consolidate` (signalement communautaire ≥ 2 lecteurs)
  3. `MangasService.getMangaDetails` (rafraîchissement des détails) — couvre par construction `LibraryService.checkManga` (refresh 6 h), `UpdateMangaService` (refresh en lot de la bibliothèque, refresh des covers) et `MangaSyncService`, qui passent tous par lui. Leurs propres écritures `GREATEST` reçoivent le **même** total → aucune double bascule
- **Déclenchement UNIQUEMENT sur hausse effective du total.** Les UPDATE `GREATEST` des chemins 1 et 2 reçoivent une garde `total_chapters < :newTotal` (sans effet sur le résultat, GREATEST y est déjà idempotent) pour que `affected` dise si le total a **réellement** monté ; le chemin 3 pré-lit le total (SELECT indexé sur `mu_id` unique, négligeable devant l'appel MU). Conséquence voulue : un lecteur qui s'est déclaré « à jour » **volontairement** en retard sur le total MU (scans FR en retard sur les raws, par exemple) n'est **pas** ramené en boucle à « en cours » à chaque refresh 6 h — seule la parution d'un nouveau chapitre le fait. Un chemin concurrent qui a monté le total juste avant a déjà déclenché la bascule (`affected = 0` → rien)
- Périmètre strict : **seul `caughtUp` bascule**. `completed` (manga terminé ET lu en entier) et `readLater` ne bougent jamais — l'app ne connaît ni « abandonné » ni « en pause ». Le passage inverse (`updateChapter` → `caughtUp` / `completed` quand la progression atteint le total effectif) est **inchangé**

### Vérifié en prod (lecture seule, 2026-09-05)
- Valeurs de `user_manga."readingStatus"` : `reading` 65 · `readLater` 9 · `caughtUp` 7 · `completed` 6. « À jour » = `caughtUp`, « en cours » = `reading` (enum API `src/api/library/reading-status.enum.ts`, enum Flutter `reading_status.enum.dart`)
- **3 lignes** (2 utilisateurs, 3 mangas) sont aujourd'hui `caughtUp` avec `user_read_chapters < manga.total_chapters` (retards de 22, 26 et 58 chapitres). Elles basculeront à la **prochaine hausse** de leur total (pas au déploiement : aucune migration de données, par choix — cf. « hausse effective » ci-dessus). Aucune ligne `completed` en retard

### BDD
- Aucune migration : pas de changement de schéma. L'index `idx_user_manga_manga_id` (migration `1788048000000`) porte la requête

### Tests
- +15 tests unitaires (282 → 297) : service (requête ensembliste, clauses, `affected` absent, erreur BDD avalée, log), job sorties (garde `total_chapters < :newTotal`, bascule **uniquement** pour les séries dont le total a monté, jamais pour une série inconnue, compteur du bilan), consolidation (bascule quand 1 ligne `manga` touchée, rien quand 0), détails (39 → 40 bascule ; 40 → 40 et 90 → 79 ne basculent pas ; fiche inconnue en base ne bascule pas)

## [Unreleased] — fix/google-web-coop + fix/google-web-coop-2 + chore/google-coop-cleanup

### Fixed
- **auth** (nettoyage, 2026-09-05) : vérifié en prod après #80 — `GET /auth/google` renvoie `Cross-Origin-Opener-Policy: unsafe-none` grâce au **garde** ; le middleware de module, lui, ne s'exécutait jamais en production (témoin jamais présent, cause non identifiée). Le middleware, ses tests (unitaire + e2e) et les en-têtes témoins `X-MT-Popup-*` sont retirés ; `GoogleOAuthGuard` porte seul le mécanisme (constantes `HEADER`/`POLICY` réutilisées par le callback). Aucun changement de comportement pour l'utilisateur
- **auth** : la connexion Google depuis le **client web** n'aboutissait pas. Helmet pose `Cross-Origin-Opener-Policy: same-origin` sur toutes les réponses ; la popup ouverte depuis `app.bladeburu.com` recevait ce COOP dès la redirection `/auth/google`, le navigateur la plaçait dans un nouveau groupe de contextes et `window.opener` valait `null` sur la page de callback — le `postMessage` des jetons ne partait jamais et l'application attendait indéfiniment. Vérifié en prod (`curl -I https://api.bladeburu.com/auth/google` → `Cross-Origin-Opener-Policy: same-origin`). Nouveau `GoogleOAuthPopupMiddleware` (COOP `unsafe-none`) appliqué **uniquement** à `GET /auth/google` et `GET /auth/google/callback` ; le reste de l'API garde le COOP strict. Tests ajoutés (`google-oauth-popup.middleware.spec.ts`, `google-oauth-popup.middleware.e2e.spec.ts`) (#78)
- **auth** : après déploiement de #78, le conteneur en production continuait de renvoyer `Cross-Origin-Opener-Policy: same-origin` sur la redirection 302 de `/auth/google` — le middleware de module s'exécutait bien, mais Passport appelait `res.end()` lui-même avant que la valeur ne parte. Nouveau `GoogleOAuthGuard` (étend `AuthGuard('google')`) qui pose le COOP dans `canActivate` juste avant la délégation à Passport ; le handler `googleCallback` le pose également directement sur la réponse. Témoins de diagnostic : `X-MT-Popup-Middleware: 1` (middleware) et `X-MT-Popup-Guard: 1` (guard), vérifiables via `curl -I`. Test unitaire ajouté (`google-oauth.guard.spec.ts`) (#80)

## [Unreleased] — feat/releases-et-titres-alt

> Part de `feat/catalogue-et-recos` (sharding par année), non mergée.

### Added
- **mangas** : **job nocturne des dernières sorties** (`CatalogReleasesService`, cron 02:00 + jitter 0-10 min). Interroge `POST /v1/releases/search` de façon **incrémentale** et fait monter `manga.total_chapters` sans qu'aucun utilisateur ait à ouvrir la fiche ni à signaler quoi que ce soit. C'est l'attaque directe du problème remonté par les utilisateurs (« MangaUpdates est en retard sur le nombre de chapitres ») : jusqu'ici `total_chapters` n'était alimenté que par `getMangaDetails` (à l'ouverture d'une fiche) et par le signalement communautaire (`ChapterReportService`) — donc uniquement sur les titres que quelqu'un consultait déjà. Le job couvre désormais **tout le catalogue en base**, chaque nuit
- **mangas** : curseur temporel `catalog_sync_state.cursor_time_added` (ligne `releases`) — le job ne récupère que ce qui est apparu depuis son dernier passage
- **mangas** : `RELEASES_SYNC_ENABLED`, `RELEASES_SYNC_MAX_PAGES` (défaut 20) et `RELEASES_SYNC_LOOKBACK_DAYS` (défaut 7) dans la spec technique
- **mangas** : `mu-backoff.ts` — politique de retry MU (5/10/20/40 s sur 429/5xx) extraite et **partagée** par les deux jobs nocturnes

### Changed
- **mangas** : le job d'hydratation (`CatalogHydrationService`) est **étendu aux titres alternatifs** au lieu de recevoir un second service. Critère élargi à `associated IS NULL`. `/v1/series/{id}` ramène **déjà** `associated` dans la même réponse que genres/rating/année/cover — un job dédié aurait tapé une **seconde fois la même fiche** pour une donnée déjà reçue, soit le double du budget réseau pour zéro information supplémentaire, sur l'API qu'il faut justement ménager
- **mangas** : priorisation de l'hydratation par **usage réel** — bibliothèque utilisateur (0) > recommandation (1) > reste du catalogue (2). Avec 131 185 fiches à couvrir, l'ordre décide de ce que les utilisateurs voient réparé les premières nuits
- **Rythme réseau inchangé** : 1 requête / 2 s (`CATALOG_SYNC_DELAY_MS`), backoff 5/10/20/40 s. Les deux jobs sont **séparés dans la nuit** (sorties 02:00, catalogue 03:30 + jitter 15 min) et ne frappent donc jamais MU simultanément — la marge est de 90 min pour un pire cas mesuré à ~26 min

### Fixed
- **mangas** : **perte possible des titres alternatifs**. `getMangaDetails` écrivait `associated` sans condition, alors que `MangaDetailsDto.fromMU` applique `muObject['associated'] ?? []` : une réponse MU sans le champ produisait un tableau **vide** qui écrasait des titres alternatifs déjà en base. La colonne passe par `buildAssociatedUpdate` (null-safe, même doctrine que `PROTECTED_NULLABLE_COLUMNS`)
- **mangas** : une requête MU inutile par run du job sorties — une page incomplète signifie la fin des résultats disponibles, la page suivante était demandée quand même

### Vérifié sur l'API MU (mesures du 2026-08-29, pas des suppositions)
- **`record.id` de `/releases/search` n'est PAS le `series_id`** — contrairement à ce qu'on pouvait supposer. C'est l'id de la **sortie** (~1 262 426, incrémental) ; les `series_id` MU sont des entiers à 11 chiffres (ex. 64156727159) et `GET /v1/series/1262426` répond **404**. Un mapping qui aurait confondu les deux n'aurait **jamais** rapproché la moindre ligne, en silence
- **Le vrai `series_id` n'arrive qu'avec `include_metadata: true`**, sous `metadata.series.series_id` (présent sur 100/100 records d'une page)
- **`time_added` est un OBJET**, pas une chaîne : `{ timestamp, as_rfc3339, as_string }`. Le curseur s'appuie sur `timestamp` (epoch secondes) ; `as_rfc3339` porte un décalage PDT qui en ferait un curseur fragile
- **`orderby` n'accepte que `{date, time, title, vol, chap}`** — `time` (date d'ajout) est strictement décroissant, vérifié sur 100 records consécutifs. `release_date` est **inexploitable** comme curseur : la base MU contient des dates aberrantes saisies à la main (`0001-07-05`, `1111-11-11`, `0004-04-07`)
- **`perpage: 100` accepté**, `total_hits` plafonné à 10 000 comme sur `/series/search`
- **Volume mesuré : 267 sorties sur une journée pleine** (2026-08-26) → **3 pages par nuit** en régime établi, soit ~6 s de requêtes
- **Formes réelles du champ `chapter`** sur 100 sorties consécutives : entier (92 %), plage `12-13` (5 %), décimal `12.5` (1 %), suffixe `18b` (1 %), composé `112 + Afterword 1-3` (1 %)

### BDD
- Migration `1788048000000-AddReleasesCursorToCatalogSyncState` : colonne `catalog_sync_state.cursor_time_added` (bigint nullable — un epoch secondes dépasse `int4` en 2038) et index `idx_user_manga_manga_id` (la priorisation de l'hydratation s'appuie sur un `EXISTS` par `user_manga.manga_id`). Additive et idempotente (`hasColumn` / `IF NOT EXISTS`). `NULL` sur les lignes existantes = « job jamais tourné » → au premier run le job se limite à une fenêtre de rattrapage bornée au lieu de remonter tout l'historique MU

### Tests
- +44 tests unitaires (216 → 260), 2 suites ajoutées : incrémentalité du curseur (traite uniquement le postérieur, avance au plus récent vu, second passage idempotent, fenêtre bornée au premier run), monotonie de `total_chapters` (assertion sur le SQL `GREATEST` **et** sur le fait qu'aucune autre colonne n'entre dans le `SET`), séries inconnues ignorées sans insertion de stub, plafond de pages, cadence 1 req / 2 s, **non-régression du backoff** (429 → 5/10/20/40 s, 400 non-retryable) avec **curseur conservé** après échec réseau ou DB, anti-réentrance, parsing du champ `chapter` sur ses formes réelles, sélection « seulement si manquant » et **un seul appel de fiche par ligne**, respect du budget, priorisation bibliothèque > recommandation > reste
## [Unreleased] — feat/pas-interesse

> Part de `feat/catalogue-et-recos`. Aucun impact sur les branches catalogue en cours.

### Added
- **recommendations** : fonctionnalité **« pas intéressé / déjà vu »**. Le besoin, dans les mots de l'utilisateur : *« On me recommande One Piece et Naruto. Les deux, c'est les meilleurs, les plus connus. Sauf que moi je les ai — j'adore, mais je les ai vus en animé et je n'ai pas forcément envie de les relire. »* Aucun algorithme ne peut deviner ça : l'information n'existe ni dans MangaUpdates, ni dans la bibliothèque, ni dans les notes. Elle est désormais captée explicitement
- **recommendations** : **raison typée et obligatoire** (`already_read` / `not_interested` / `seen_elsewhere`) plutôt qu'un booléen « masqué ». C'est le signal négatif qui manque cruellement au produit — la base de prod ne contient que **4 notes utilisateur pour 6 comptes**. Un booléen perdrait pour toujours la distinction entre « déjà lu, j'ai aimé » (affinité **positive** mal exploitée) et « pas intéressé » (signal **négatif** réel), les deux valeurs qu'un futur moteur de recommandation aura besoin de séparer
- **recommendations** : 3 routes, `JwtAuthGuard` + throttle **60/h par utilisateur** (tracké sur `req.user.id` et non sur l'IP — derrière NPMplus, un throttle par IP serait un budget global partagé, cf. `UserThrottlerGuard`). Quota volontairement plus large que le signalement de chapitres (10/h) : écarter des titres est un geste de tri normal, on ne vise que l'abus scripté
  - `POST /recommendations/dismissals/:muId` (body `{ reason }`)
  - `DELETE /recommendations/dismissals/:muId` (204) — l'utilisateur doit toujours pouvoir revenir sur sa décision
  - `GET /recommendations/dismissals` — rend un rejet accidentel récupérable même après la disparition du SnackBar d'annulation ; sans cette route, un titre écarté par erreur serait irrécupérable puisqu'il ne remonte plus nulle part

### Changed
- **recommendations** : **exclusion appliquée aux 8 chemins de recommandation**, via un point d'entrée unique. Le module comportait six endroits construisant leur propre exclusion de la bibliothèque ; ajouter un filtre à chacun aurait garanti d'en oublier un. Le set d'exclusion existant est donc **élargi à la source** (`DismissalService.buildExclusionSet` = biblio ∪ rejets, `libraryMuIds` renommé `excludedMuIds`) et se propage inchangé dans toutes les branches descendantes, qui n'ont pas eu à être modifiées :
  1. `GET /recommendations` (liste plate) — `buildUserRecommendations` → `scoreRecos`
  2. cold start, top communauté — `buildTopCommunityDtos` filtre les `mu_id` remontés
  3. cold start, sleepers — le **vrai `userId`** est désormais propagé
  4. `GET /recommendations/sleepers` — `NOT IN` en SQL
  5. `GET /recommendations/by-genre` (pool) — `computeScoreMap` → `scoreRecos`
  6. `GET /recommendations/by-genre` (compléments catalogue) — set transmis en 5e argument à `GenreSectionService.buildSections`
  7. candidats catalogue — `CatalogCandidateService.findCandidates`, `NOT IN` en SQL
  8. `GET /mangas/recommendations/:muId` (fiche détail) — filtrage après le merge MU + communauté
- **recommendations** : **la sentinelle `userId = -1` du cold start est abandonnée**. `buildColdStartRecommendations` appelait `findSleeperHits(-1, …)` pour dire « pas de bibliothèque à exclure ». C'était faux dès l'arrivée de cette feature : **bibliothèque vide ne veut pas dire rien à exclure** — un compte sans aucun titre peut très bien avoir déjà écarté One Piece, c'est même le cas d'usage fondateur. La sentinelle ne survit que comme garde défensive (`userId <= 0` → set vide sans requête)
- **recommendations** : `GenreSectionService.buildSections` prend le set d'exclusion en **paramètre obligatoire** au lieu de le reconstruire depuis `userMangas`. Il ne reconstituait que la bibliothèque, donc ses compléments catalogue pouvaient réintroduire un titre écarté. Paramètre obligatoire et non optionnel **par choix** : l'omettre est une erreur de compilation, pas une régression muette en production
- **mangas** : `getRecommendationsAsQuickView(muId, userId?)` — `userId` optionnel, transmis par le controller. Les appels internes sans contexte utilisateur conservent le comportement historique
- **recommendations** : le cache `RecoCacheService` est invalidé au rejet **et** à l'annulation. Sans ça, l'effet n'apparaîtrait qu'à l'expiration du TTL d'une heure — l'utilisateur écarterait un titre, rechargerait, et le reverrait

### BDD
- Migration `1788048000000-CreateUserMangaDismissal` : table `user_manga_dismissal` (`user_id`, `manga_id`, `reason`, `created_at`), FK CASCADE vers `user(id)` et `manga(mu_id)` comme `user_manga` et `manga_chapter_report`, index UNIQUE `(user_id, manga_id)` et index `(user_id)`. Création idempotente (`hasTable`), table vide au départ, aucune migration de data
- `reason` en `varchar(32)` et non en enum PostgreSQL : convention du repo (cf. `user_manga.readingStatus`), et une nouvelle valeur ne demanderait alors aucune migration
- L'index UNIQUE porte l'upsert `ON CONFLICT (user_id, manga_id) DO UPDATE SET reason` : rejeter deux fois le même titre ne crée qu'une ligne et la raison la plus récente gagne, **sans `SELECT` préalable** donc sans fenêtre de course

### Architecture
- `DismissalModule` est un micro-module autonome (TypeORM + `RecoCacheModule`), sur le modèle de `RecoCacheModule` : importable par `RecommendationModule` **et** par `MangasModule` (recos de la fiche détail) sans créer de cycle `mangas ↔ recommendations`

### Tests
- +22 tests unitaires (216 → 238), dont **un par chemin d'exclusion** pour que l'oubli d'une branche casse la CI plutôt que la prod : liste plate (le titre écarté ne remonte pas même en tête du pool), candidats catalogue (set transmis + refiltrage à l'ajout), sections par genre (set transmis à `GenreSectionService`, `NOT IN` du complément catalogue, entrée exclue ignorée dans le pool), sleepers (`NOT IN` SQL), cold start (top communauté filtré + rejets du vrai `userId` chargés), fiche détail (avec et sans `userId`, cas « toutes les recos écartées »)
- `DismissalService` : unicité par upsert, annulation, 404 sur double annulation, 404 sur manga inconnu, invalidation du cache, sentinelle `userId <= 0` sans requête, union biblio ∪ rejets, listing trié

---

## [Unreleased] — feat/catalog-sharding-by-year

> Dépend de la PR #74 (`fix/manga-data-completeness`), non mergée : cette branche en part et réécrit `catalog-sync.service.ts` par-dessus.

### Fixed
- **mangas** : le catalogue nightly réingérait éternellement les mêmes ~5 000 titres. `CATALOG_SYNC_MAX_PAGES` (50) était utilisée dans `effectiveLastPage()` comme **plafond absolu de pagination** et non comme budget par run : la passe `catalog:rating` parcourait les pages 1→50, atteignait son plafond, se déclarait `completed` et remettait le curseur à 0. Le curseur ne pouvait **structurellement jamais dépasser la page 50**, alors que la requête exposait 100 pages. Constat en prod : 5 055 mangas en base, `catalog:rating` avec `last_completed_page = 0` / `total_pages = 100` / statut `completed`. Le seul plafond de pagination est désormais le plafond RÉEL de la requête (`ceil(total_hits/100)`) borné par `MU_PAGE_HARD_CAP` (400)

### Added
- **mangas** : **découpage du catalogue MU par année de publication**. `total_hits` de `/series/search` est plafonné à 10 000 quelle que soit la requête (mesuré : page 100 OK, page 200 → 500, page 401 → 400) — une passe globale ne peut donc pas voir au-delà de 10 000 titres. Une passe par année (`catalog:year:<AAAA>`, de l'année courante jusqu'au plancher **1930**) ramène chaque requête sous ce plafond et rend l'ensemble du catalogue atteignable. Mesures du 2026-08-28 : `{year:2000}` → 2 805 hits, `{year:2015}` → 9 070, `{year:2024}` → 10 000 (saturé) ; avec l'`exclude_genre` NSFW réellement appliqué en prod, `{year:2015}` → 4 781 et `{year:2024}` → 7 124, donc **aucune année ne sature aujourd'hui**. Le paramètre `letter` a été écarté **par la mesure** : `{letter:'A'}` sature à 10 000, il ne découpe rien
- **mangas** : **curseur par shard, jamais réinitialisé globalement**. Chaque shard porte sa propre ligne `catalog_sync_state` et son propre curseur. La file est reconstruite à chaque run et exclut les shards terminés encore frais → le premier shard restant est celui où la nuit précédente s'est arrêtée. Une nuit qui finit 2001 et entame 2000 est reprise à 2000 la nuit suivante, sans re-parcourir les années déjà faites
- **mangas** : **rafraîchissement périodique** — un shard terminé est re-parcouru après `CATALOG_SYNC_SHARD_REFRESH_DAYS` (défaut 30 j), sauf les shards « chauds » (passes globales + année courante et précédente) qui utilisent une fenêtre de 7 j. L'objectif à terme est de capter les nouveautés, pas de tout refaire chaque nuit
- **mangas** : **sous-découpage automatique à la saturation** — un shard annuel qui atteint 10 000 hits est marqué `saturated` et découpé en un sous-shard par genre non-NSFW (`catalog:year:<AAAA>:genre:<Genre>`, 30 genres = les 36 de `GET /v1/genres` moins les 6 NSFW déjà exclus). **Récursion limitée à 2 niveaux** : un sous-shard année × genre encore saturé produit un warn explicite et n'est pas re-découpé
- **mangas** : `CATALOG_SYNC_YEAR_FLOOR` (défaut 1930) et `CATALOG_SYNC_SHARD_REFRESH_DAYS` (défaut 30) dans `template.env` et la spec technique

### Changed
- **mangas** : les deux notions confondues sont séparées. `CATALOG_SYNC_PAGES_PER_RUN` = budget de pages par nuit **réparti entre les shards** (le seul vrai frein) ; `CATALOG_SYNC_MAX_PAGES` est **dépréciée et ignorée**, un warn est loggé au démarrage si elle est encore définie, et elle est retirée de `template.env` pour qu'un opérateur ne croie pas piloter la pagination avec
- **mangas** : parcours **décroissant** (année courante → 1930). La base était un top-5 000 par note biaisé vers les classiques : les années récentes apportent le plus de titres réellement nouveaux, et capter les nouveautés est l'objectif de fond. Le mécanisme de reprise est indifférent au sens de parcours
- **mangas** : la passe globale `catalog:rating` est **conservée** malgré le découpage — c'est le seul filet pour les titres dont MU ne connaît pas l'année, qu'aucun shard annuel ne peut atteindre
- **mangas** : `catalog-sync.service.ts` (468 lignes) découpé pour tenir la limite de 400 du repo → `CatalogShardPlannerService` (planification **pure** : ordre, éligibilité, rafraîchissement, sous-découpage — testable sans mock de repository ni de réseau), `CatalogPageIngestService` (appel MU + backoff + upsert), `CatalogHydrationService` (job d'hydratation, comportement inchangé), et `catalog-shard.ts` (types + construction du payload). Le service de sync ne garde que l'orchestration (380 lignes)
- **Rythme réseau inchangé** : 1 requête / 2 s (`CATALOG_SYNC_DELAY_MS`), backoff 5/10/20/40 s sur 429/5xx. Le découpage n'accélère rien — il étale la couverture sur plusieurs nuits

### BDD
- Migration `1787961600000-AddShardingToCatalogSyncState` : colonnes `catalog_sync_state.completed_at` (timestamptz nullable, pivot de la reprise inter-shards — distinct de `last_run_at` qui est horodaté à chaque run complet ou non), `saturated` (boolean défaut false) et `total_hits` (int nullable). Additive et idempotente (`hasColumn`). Les 3 lignes existantes reçoivent `completed_at = NULL` → elles sont éligibles au premier run, donc le comportement au démarrage est « reprendre le travail », pas « tout recommencer »

### Vérifié / non retenu
- **`associated` n'est PAS alimentable depuis `/series/search`** — vérifié le 2026-08-28 sur la forme de requête exacte du shard (`orderby: rating` + `exclude_genre` + `year`). Les clés d'un `record` sont exactement `series_id, title, url, description, image, type, year, bayesian_rating, rating_votes, genres, last_updated` : aucun champ de titres alternatifs. C'est ce qui explique que seuls 117 mangas sur 5 055 en aient en base — ils ne sont remplis que par `getMangaDetails` (`/series/{id}`), à l'ouverture d'une fiche. La colonne `associated` reste donc hors du `orUpdate` de l'upsert catalogue, et **aucune persistance n'a été ajoutée**

### Tests
- +33 tests unitaires (182 → 215), répartis sur 4 suites : planification pure (composition de la file, plancher, ordre décroissant, week_pos le dimanche uniquement), **reprise inter-shards sur plusieurs nuits** (la nuit 2 repart sur le shard laissé en cours sans re-parcourir les terminés), fenêtres de rafraîchissement (7 j vs 30 j), détection de saturation et sous-découpage (dont la limite à 2 niveaux), **budget de pages global à la nuit et non par shard**, non-régression du backoff (429 → 4 retries 5/10/20/40 s, 5xx, 400 non-retryable) et de la doctrine null-safe de l'upsert. Test dédié au bug corrigé : 100 pages parcourues malgré `CATALOG_SYNC_MAX_PAGES=50`

---

## [Unreleased] — fix/manga-data-completeness

### Fixed
- **mangas** : cartes de recommandations sans année ni note en étoiles. L'app masque volontairement la ligne meta quand année ET note manquent — le problème était côté données API, sur trois causes cumulées, corrigées par ordre de priorité :
  1. **Écrasement par NULL (cause latente, corrigée en premier)** : `getMangaDetails` et `MangaSyncService.syncAllMangasWithApi` faisaient un `SET` **inconditionnel** sur `year` / `rating` / covers depuis `MangaDetailsDto.fromMU`. Quand MU renvoie `bayesian_rating: null` (titre peu voté) ou pas d'année, une valeur correctement remplie par la synchro nocturne était remise à NULL — l'inverse exact de la protection déjà appliquée à l'upsert catalogue. Ces deux chemins passent désormais par `buildProtectedColumnsUpdate` (`manga-completeness.util.ts`) : une colonne protégée absente du payload MU n'entre pas dans le `SET`, une vraie valeur continue d'écraser normalement
  2. **Stubs jamais rattrapés (cause dominante)** : `saveRecommendations` crée des stubs `mu_id + title + covers` (l'endpoint MU « recommendations » ne renvoie NI année NI note) qui restaient à NULL jusqu'au premier clic utilisateur
  3. **Job de rattrapage biaisé (cause aggravante)** : `hydrateMissingGenres` ne sélectionnait que `genres IS NULL` et triait `rating DESC NULLS LAST` — les stubs (rating NULL par construction) passaient systématiquement derrière les ~5000 lignes du catalogue, et une ligne « genres OK / rating NULL » n'était JAMAIS reprise

### Changed
- **mangas** : `hydrateMissingGenres` → `hydrateIncompleteRows` (`catalog-sync.service.ts`) — critère élargi à `genres OR rating OR year OR medium_cover_url IS NULL` ; tri par rating supprimé (il enterrait les lignes à réparer) au profit d'une priorisation par usage réel (`mu_id` présent dans `manga_recommendation` d'abord, via un `EXISTS`), puis `hydration_attempted_at ASC NULLS FIRST`
- **mangas** : garde anti-boucle du job d'hydratation — `manga.hydration_attempted_at` horodatée après CHAQUE tentative (succès **ou** échec), ligne réessayée après 30 jours seulement. Sans elle, les titres pour lesquels MU n'a réellement ni note ni année seraient re-sélectionnés chaque nuit et brûleraient tout le budget en boucle sur les mêmes lignes. Colonne dédiée plutôt que `updated_at < now() - 30 j` : un stub fraîchement créé a un `updated_at` récent et serait exclu 30 jours alors que c'est la ligne à réparer en priorité
- **mangas** : `CATALOG_SYNC_HYDRATION_BUDGET` défaut 200 → **800** (800 × 2 s ≈ 27 min à 30 req/min, moitié du plafond MU anonyme) — avec le critère élargi, 200/nuit mettait plusieurs semaines à rattraper le stock. Documenté dans `template.env` et la spec technique
- **recommendations** : hydratation **à la demande** sur le chemin des recos — `RecommendationService.buildDtoFromScoreMap` et `GenreSectionService.buildSections` repèrent les DTO à `year == 0 || rating == 0` et déclenchent `getMangaDetails` en fire-and-forget (`hydrateIncompleteDtosInBackground`), plafonné à **8 mangas par requête**, jamais bloquant, jamais fatal, `MuRateLimitException` (429) avalée. Résultat visible sous 24 h au lieu de plusieurs nuits — au prochain miss du cache `RecoCacheService` (TTL 1 h), pas sur la requête courante
- **mangas** : `PROTECTED_NULLABLE_COLUMNS` déplacée dans `manga-completeness.util.ts` — source de vérité unique de la doctrine null-safe, partagée par `catalog-sync.mapper.ts`, `getMangaDetails` et `MangaSyncService`
- **mangas** : `MangaSyncService` — `console.error` / `console.log` remplacés par le `Logger` NestJS (règle repo)

### BDD
- Migration `1787875200000-AddHydrationAttemptedAtToManga` : colonne `manga.hydration_attempted_at` (timestamptz nullable) + index `idx_manga_recommendation_recommended_mu_id` (l'index unique existant a `source_mu_id` en tête et ne peut pas servir l'`EXISTS` de priorisation). Additive et idempotente (`hasColumn` / `IF NOT EXISTS`)

### Tests
- +29 tests unitaires (153 → 182) : UPDATE null-safe (MU null → valeur préservée ; MU valeur → écrasement normal ; protection colonne par colonne ; `title`/`completed`/`total_chapters` toujours écrasés), nouvelle sélection d'hydratation (critère élargi, absence de tri par rating, priorisation `manga_recommendation`, fenêtre 30 j, horodatage sur échec, échec d'horodatage non bloquant), hydratation à la demande (plafond 8, dédup, fire-and-forget, échec silencieux, 429 non propagé, rejet synchrone)

---

## [Unreleased] — fix/recos-by-genre-dedup

### Fixed
- **recommendations** : `GET /recommendations/by-genre` — toutes les sections affichaient les mêmes titres (certains en triple) car chaque manga du pool était poussé dans TOUTES les sections de ses genres, sans dédup ni complément. Fix : dédup par `mu_id`, exclusivité inter-sections (un manga n'apparaît que dans la section de son genre le mieux classé — genres favoris de la biblio, fallback représentation pool), complément des sections sous `perGenre` par le catalogue local (rating ≥ 7, NSFW exclus, hors biblio, hors titres déjà affichés — 1 requête max par section, pas de N+1). Logique extraite dans `GenreSectionService` (contrat de réponse `Map<genre, MangaQuickViewDto[]>` inchangé) + 10 tests unitaires dédiés

### Changed (corrections revue adversariale — commit d8641f4)
- **library** : throttle `POST /library/:muId/report-chapters` par userId (10/h) via `UserThrottlerGuard` au lieu du throttle global par IP — le reverse proxy NPMplus masque les IPs clients
- **library** : dédup 10 min `chapter-log` — la fenêtre met désormais à jour `scrollPosition` et `isBonus` de la ligne récente au lieu de l'ignorer silencieusement
- **mangas** : `getRecommendationsForManga` intercepte `MuRateLimitException` (429 MU) et retourne `[]` — dégradation gracieuse, plus de 429 propagé au client
- **mangas** : `buildCatalogUpsertBatches` (`catalog-sync.mapper.ts`) — lots séparés par colonnes non-null ; `rating`, `year`, `covers` jamais écrasés par null
- **mangas** : erreurs DB dans `runCatalogPass` (`catalog-sync.service.ts`) → statut `partial` + `consecutive_failures++` sans sauter la passe (l'ancien comportement ne mettait pas à jour l'état)
- **mangas** : `DescriptionTranslationService` — stale-while-revalidate sur hash mismatch (description MU mise à jour) + negative-cache 5 min sur échec provider

### CI
- Injection optionnelle de `DEEPL_API_KEY` (secret `PROD_DEEPL_API_KEY`) dans le compose NAS via `ci-cd.yml` (commit 1627558)

---

## [Unreleased] — feat/recos-chapitres-traductions

### Added
- **library** : `POST /library/:muId/report-chapters` — signalement « plus de chapitres » par user (Chantier A) : upsert `manga_chapter_report`, total effectif = `max(total officiel, reported_total)`, consolidation communautaire ≥ 2 users distincts (MIN des concordants, écriture GREATEST sur `manga.total_chapters`)
- **mangas** : traductions serveur des descriptions — table `manga_translation` (cache par `(mu_id, language)`, invalidation par `source_hash` sha256), `DescriptionTranslationService` (providers DeepL si `DEEPL_API_KEY` sinon gtx, dédup in-flight, timeout 4 s + upsert en arrière-plan) ; `GET /mangas/:id` lit le header `Accept-Language` et renvoie le champ additif `translated_description` (en = passthrough)
- **mangas** : catalogue local nightly — `@nestjs/schedule`, `CatalogSyncService` (@Cron 03:30 + jitter) pagine les populaires MU (perpage 100, 2 s/appel, backoff 429 5/10/20/40 s, curseur de reprise `catalog_sync_state`, upsert sans écraser les genres, hydratation genres 200/nuit) → ~5000 titres avec genres
- **recommendations** : `CatalogCandidateService` — top-up des candidats par genres favoris depuis le catalogue local quand le pool MU < 150 (rating ≥ 7, NSFW exclus, biblio exclue, score fusionnable)

### Changed
- **recommendations** : fetch à froid — délai 1 s inter-batch + `MuRateLimitException` typée sur 429 (pause 5 s) ; suppression du relax adaptatif (no-op prouvé : `slice(40,80)` sur des tableaux de ~5-25) ; Swagger `limit` max 100 → 500 (aligné `MAX_LIMIT`)
- **library** : `PUT /library/chapter` — cap 406 s'applique au total effectif `max(total_chapters, report user)` et non plus au total officiel seul ; backfill transactionnel du journal `user_manga_chapter_log` (chapitres oldRead+1..newRead, cap 500 derniers, dédup 10 min du chapitre terminal, décrément = no-op) dans la même transaction que le pointeur (fallback séquentiel best-effort)
- **library** : `GET /library/all` — `totalChapters` expose le total effectif + nouveau champ optionnel `userReportedTotalChapters` dans `MangaQuickViewDto`
- **library / mangas** : écriture GREATEST inconditionnelle sur `manga.total_chapters` dans `checkManga` (refresh 6 h) ET `getMangaDetails` (invariant A-5 : monotone croissant, la regex MU sous-estime le vrai total — voir memory-bank/decisions.md)
- **library** : `POST /library/:muId/chapter-log` — fenêtre d'idempotence 10 min : une lecture identique (user, manga, chapitre, non-skippée) < 10 min réutilise la ligne existante

### BDD
- Migration `1753100000000-CreateMangaChapterReport` : nouvelle table `manga_chapter_report` (FK user CASCADE + manga CASCADE, index unique `(user_id, manga_id)`, index `manga_id`)
- Migration `1753200000000-CreateMangaTranslationTable` : nouvelle table `manga_translation` (index unique `(mu_id, language)`)
- Migration `1753300000000-CreateCatalogSyncState` : nouvelle table `catalog_sync_state` (curseur de pagination du cron catalogue)

---

## [Unreleased] — sprint hotfix-v0-10-1

### Added
- `GET /friends/:id/library` : bibliothèque d'un ami — 403 si l'amitié n'est pas acceptée (l'acceptation vaut consentement, RETRO-014) *(sprint social/stats)*
- `GET /user/stats` enrichi Stats v2 : `readingHistory` (20 dernières sessions du journal chapter_log), `chaptersPerWeek` (8 semaines), `genreCounts` (top 10 avec compteurs) — `topGenres` conservé pour compat
- `PUT /user/password` durci : `currentPassword` requis + révocation des sessions après changement *(sprint change-password, en cours de finalisation côté front)*
- `GET /mangas/:muId/cover?mode=stream` : sert les bytes de la cover (cache disque `COVERS_CACHE_DIR`, User-Agent navigateur, fallback 302) — fix CORS Flutter Web
- `RecoCacheService` + `RecoCacheModule` : cache in-memory user-level des recommandations (TTL 1h, MAX_ENTRIES 5000, invalidation sur mutation library) — micro-module autonome sans dépendance externe
- `username.helper.ts` : sanitisation des usernames (pattern, dérivation depuis email, anti-collision, `stripEmailFormat`)
- Volume Docker `manga-tracker-covers` dans le déploiement

### Changed
- `POST /mangas/search` : tri par **pertinence** MangaUpdates (suppression de `orderby: 'rating'` et du re-tri local qui faisaient disparaître les titres de niche, ex. « Shadow System ») ; `perpage` aligné sur `limit` (borné 1-100) ; nouveau param `page` → réponse enveloppe `{results, totalHits, page, perPage, hasMore}` (tableau nu sans `page`, rétrocompat clients ≤ 0.11.0) + 8 tests unitaires `searchManga`
- `JWT_REFRESH_SECRET_EXPIRES_IN` : 7d → 90d en production (standard apps de tracking média)
- `MAX_RECOS_PER_SOURCE` 30 → 40, `ADAPTIVE_FALLBACK_CAP` 60 → 80 (volume de recos insuffisant)
- `RegisterDto.name` : validation stricte (3-32 chars, `@` interdit → exclut le format email)
- Google OAuth : username dérivé du displayName/part locale email (jamais l'email complet), `displayName` rempli
- DTOs publics (comments, friends, public-profile, sharing) : `stripEmailFormat` en defense-in-depth

### Fixed
- 🚨 RGPD : des usernames contenaient l'adresse email de l'utilisateur, exposée publiquement (commentaires, profil, recherche d'amis)
- Logs d'emails retirés (googleStrategy, googleMobileLogin) — règle RGPD projet
- Cycle de modules au bootstrap NestJS : `LibraryModule → RecommendationModule → MangasModule → LibraryModule` cassé via `RecoCacheModule` autonome sans dépendance

### Removed

### BDD
- Migration `SanitizeEmailUsernames` : réécrit les usernames au format email (part locale + suffixe anti-collision, unicité LOWER() RETRO-006) + backfill `displayName` pour tous les comptes
