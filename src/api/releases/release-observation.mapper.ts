import {
  MuReleaseResult,
  parseChapterNumber,
} from '@/api/mangas/mu-release.mapper';
import { fromDayNumber, isIsoDate, toDayNumber } from './release-predictor';

/**
 * Une sortie observée sur MangaUpdates, prête à entrer dans `manga_release`.
 * Pure : aucune dépendance Nest/TypeORM.
 */
export interface ReleaseObservation {
  /** `metadata.series.series_id` (string, comme `manga.mu_id` bigint). */
  muId: string;
  /** Chapitre entier retenu (`parseChapterNumber` : plage → borne haute). */
  chapter: number;
  /** Date calendaire `YYYY-MM-DD` retenue pour la sortie. */
  releasedOn: string;
}

/**
 * Écart maximal accepté entre `release_date` et la date d'ajout en base MU.
 *
 * `release_date` est la date de sortie RÉELLE (saisie par l'ajouteur), donc
 * la bonne pour un rythme — mais elle contient des valeurs aberrantes
 * (`0001-07-05`, `1111-11-11`, cf. `mu-release.mapper.ts`). On la garde si
 * elle est antérieure d'au plus un an à l'ajout (rattrapage d'un vieux
 * chapitre) et au plus postérieure de 2 jours (fuseaux horaires) ; sinon on
 * retombe sur la date d'ajout, toujours fiable.
 */
const MAX_RELEASE_DATE_LAG_DAYS = 365;
const MAX_RELEASE_DATE_LEAD_DAYS = 2;

/** Date effective d'une sortie MU, ou `null` si rien d'exploitable. */
export function effectiveReleaseDate(item: MuReleaseResult): string | null {
  const ts = Number(item?.record?.time_added?.timestamp);
  const added = Number.isFinite(ts) && ts > 0 ? Math.floor(ts / 86400) : null;
  const raw = item?.record?.release_date;
  if (typeof raw === 'string' && isIsoDate(raw)) {
    const day = toDayNumber(raw);
    if (
      added === null ||
      (day >= added - MAX_RELEASE_DATE_LAG_DAYS &&
        day <= added + MAX_RELEASE_DATE_LEAD_DAYS)
    ) {
      return raw;
    }
  }
  return added !== null ? fromDayNumber(added) : null;
}

/**
 * Normalise des sorties MU brutes en observations, en écartant ce qui n'est
 * pas exploitable (pas de `series_id`, pas de chapitre, pas de date).
 *
 * Dédoublonnage par `(muId, chapter)` en gardant la date la PLUS ANCIENNE :
 * c'est la première parution du chapitre qui compte pour le rythme. Le
 * dédoublonnage est aussi une nécessité SQL : un `INSERT … ON CONFLICT DO
 * UPDATE` ne peut pas toucher deux fois la même ligne dans une instruction.
 *
 * @param onlyMuId si fourni, ne garde que les sorties de cette série (garde
 *                 contre une recherche MU qui renverrait une série voisine).
 */
export function extractReleaseObservations(
  records: MuReleaseResult[],
  onlyMuId?: string,
): ReleaseObservation[] {
  const byKey = new Map<string, ReleaseObservation>();
  for (const item of records ?? []) {
    const seriesId = Number(item?.metadata?.series?.series_id);
    if (!Number.isFinite(seriesId) || seriesId <= 0) continue;
    const muId = String(seriesId);
    if (onlyMuId !== undefined && muId !== onlyMuId) continue;

    const chapter = parseChapterNumber(item?.record?.chapter);
    if (chapter === null) continue;
    const releasedOn = effectiveReleaseDate(item);
    if (releasedOn === null) continue;

    const key = `${muId}:${chapter}`;
    const existing = byKey.get(key);
    if (!existing || releasedOn < existing.releasedOn) {
      byKey.set(key, { muId, chapter, releasedOn });
    }
  }
  return [...byKey.values()];
}
