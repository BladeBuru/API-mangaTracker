/**
 * Prédiction de la prochaine sortie d'une série — logique PURE (ni Nest, ni
 * TypeORM, ni horloge : `today` est un paramètre).
 *
 * ## Entrée
 *
 * Les sorties connues d'une série (`manga_release`) : un numéro de chapitre
 * et une date calendaire (`YYYY-MM-DD`). Plusieurs groupes de traduction
 * publient le MÊME chapitre à des dates différentes, et des groupes
 * retardataires publient de vieux chapitres des mois plus tard (mesuré sur
 * MangaUpdates le 2026-12-07 : « Heartbreak Scans » ajoute le chapitre 113
 * alors que la série officielle en est au 131). Seule la **frontière** compte
 * pour le rythme : une sortie n'est retenue que si son chapitre dépasse tous
 * ceux vus avant elle (`frontierEvents`). Plusieurs chapitres le même jour
 * forment un seul événement.
 *
 * ## Rythme
 *
 * Intervalle médian `m` entre les derniers événements (au plus
 * `MAX_INTERVALS`). Un intervalle est « dans le rythme » s'il vaut `m` à
 * `tolérance` près, « pause » s'il vaut 2× ou 3× `m` (semaine de repos d'un
 * hebdomadaire) — compté pour moitié —, sinon « hors rythme ». La régularité
 * est la part pondérée des intervalles dans le rythme. Si `m` est un multiple
 * de 7 et qu'un même jour de semaine domine (≥ 60 %), la prédiction est
 * recalée sur ce jour.
 *
 * ## Sorties possibles
 *
 * - `completed`          : série terminée (MangaUpdates) — rien à prédire.
 * - `insufficient_data`  : moins de `MIN_EVENTS` événements de frontière.
 * - `hiatus`             : aucune sortie depuis plus de 3 intervalles (et
 *                          plus de 21 jours) — pause longue, pas de date.
 * - `irregular`          : régularité < `MIN_REGULARITY` — pas de date.
 * - `predicted`          : date estimée + niveau de confiance.
 */

/** Une sortie connue d'une série. */
export interface KnownRelease {
  chapter: number;
  /** Date calendaire `YYYY-MM-DD`. */
  releasedOn: string;
}

export type Confidence = 'high' | 'medium' | 'low';
export type RhythmKind = 'weekly' | 'fixed_interval';

export interface PredictedRelease {
  status: 'predicted';
  rhythm: RhythmKind;
  /** Intervalle médian entre deux sorties, en jours. */
  intervalDays: number;
  /** Jour de semaine ISO (1 = lundi … 7 = dimanche) si le rythme y est calé. */
  weekday: number | null;
  /** Chapitre attendu (dernier + pas médian). */
  nextChapter: number;
  /** Date estimée `YYYY-MM-DD` (jamais antérieure à `today`). */
  expectedOn: string;
  /** Fenêtre de tolérance autour de la date estimée. */
  windowStart: string;
  windowEnd: string;
  confidence: Confidence;
  /** Score 0-1 derrière `confidence`. */
  confidenceScore: number;
  /** Nombre de dates attendues déjà dépassées sans sortie (retard). */
  missedSlots: number;
  lastReleaseOn: string;
  lastChapter: number;
}

export interface UnpredictedRelease {
  status: 'completed' | 'insufficient_data' | 'hiatus' | 'irregular';
  lastReleaseOn: string | null;
  lastChapter: number | null;
}

export type ReleasePrediction = PredictedRelease | UnpredictedRelease;

export interface PredictOptions {
  /** Date du jour `YYYY-MM-DD` (fuseau du serveur). */
  today: string;
  /** Série marquée terminée par MangaUpdates. */
  completed?: boolean;
}

/** Événements de frontière minimum (soit 3 intervalles). */
export const MIN_EVENTS = 4;
/** Intervalles récents pris en compte (le rythme d'une série change). */
export const MAX_INTERVALS = 10;
/** Régularité minimale pour oser une date. */
export const MIN_REGULARITY = 0.5;
/** Seuil de confiance « haute » / « moyenne ». */
export const HIGH_CONFIDENCE = 0.75;
export const MEDIUM_CONFIDENCE = 0.5;

const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` → jour absolu (entier, UTC, insensible à l'heure d'été). */
export function toDayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map((p) => Number.parseInt(p, 10));
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** Jour absolu → `YYYY-MM-DD`. */
export function fromDayNumber(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Jour de semaine ISO (1 = lundi … 7 = dimanche) d'un jour absolu. */
export function isoWeekday(day: number): number {
  // 1970-01-01 (jour 0) était un jeudi (ISO 4).
  return ((((day + 3) % 7) + 7) % 7) + 1;
}

/** Date `YYYY-MM-DD` valide (rejette `2026-02-30`, `0001-…` reste valide). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromDayNumber(toDayNumber(value)) === value;
}

interface FrontierEvent {
  day: number;
  chapter: number;
}

/**
 * Événements où la série a réellement AVANCÉ : tri chronologique, une sortie
 * n'est gardée que si son chapitre dépasse le maximum déjà vu ; les sorties
 * du même jour fusionnent (chapitre max).
 */
export function frontierEvents(releases: KnownRelease[]): FrontierEvent[] {
  const sorted = releases
    .filter((r) => Number.isFinite(r.chapter) && isIsoDate(r.releasedOn))
    .map((r) => ({ day: toDayNumber(r.releasedOn), chapter: r.chapter }))
    .sort((a, b) => a.day - b.day || a.chapter - b.chapter);

  const events: FrontierEvent[] = [];
  let maxChapter = -Infinity;
  for (const r of sorted) {
    if (r.chapter <= maxChapter) continue;
    maxChapter = r.chapter;
    const last = events[events.length - 1];
    if (last && last.day === r.day) {
      last.chapter = r.chapter;
    } else {
      events.push({ day: r.day, chapter: r.chapter });
    }
  }
  return events;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Tolérance (jours) autour de l'intervalle médian. */
export function toleranceFor(intervalDays: number): number {
  return Math.max(1, Math.round(intervalDays * 0.2));
}

/** Part pondérée des intervalles qui suivent le rythme `m`. */
export function regularity(intervals: number[], m: number): number {
  if (intervals.length === 0) return 0;
  const tol = toleranceFor(m);
  let score = 0;
  for (const gap of intervals) {
    if (Math.abs(gap - m) <= tol) {
      score += 1;
    } else if ([2, 3].some((k) => Math.abs(gap - k * m) <= tol * k)) {
      // Pause d'un ou deux créneaux (semaine de repos) : le rythme tient,
      // mais on en est moins sûr.
      score += 0.5;
    }
  }
  return score / intervals.length;
}

/** Jour de semaine dominant (≥ 60 % des événements), sinon `null`. */
function dominantWeekday(events: FrontierEvent[]): number | null {
  const counts = new Map<number, number>();
  for (const e of events) {
    const wd = isoWeekday(e.day);
    counts.set(wd, (counts.get(wd) ?? 0) + 1);
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const [wd, count] of counts) {
    if (count > bestCount) {
      best = wd;
      bestCount = count;
    }
  }
  return best !== null && bestCount / events.length >= 0.6 ? best : null;
}

/** Recale `day` sur le jour de semaine `weekday` le plus proche (±3 j). */
function snapToWeekday(day: number, weekday: number): number {
  const diff = weekday - isoWeekday(day);
  const shift = ((diff + 10) % 7) - 3; // ramène dans [-3, 3]
  return day + shift;
}

function confidenceOf(score: number): Confidence {
  if (score >= HIGH_CONFIDENCE) return 'high';
  if (score >= MEDIUM_CONFIDENCE) return 'medium';
  return 'low';
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Prédit la prochaine sortie d'une série. Pure et déterministe. */
export function predictNextRelease(
  releases: KnownRelease[],
  options: PredictOptions,
): ReleasePrediction {
  const events = frontierEvents(releases);
  const last = events[events.length - 1];
  const lastReleaseOn = last ? fromDayNumber(last.day) : null;
  const lastChapter = last ? last.chapter : null;
  const unpredicted = (
    status: UnpredictedRelease['status'],
  ): UnpredictedRelease => ({ status, lastReleaseOn, lastChapter });

  if (options.completed) return unpredicted('completed');
  if (events.length < MIN_EVENTS) return unpredicted('insufficient_data');

  const recent = events.slice(-(MAX_INTERVALS + 1));
  const intervals: number[] = [];
  const steps: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    intervals.push(recent[i].day - recent[i - 1].day);
    steps.push(recent[i].chapter - recent[i - 1].chapter);
  }
  const m = Math.max(1, Math.round(median(intervals)));
  const today = toDayNumber(options.today);
  const sinceLast = today - last.day;

  if (sinceLast > 3 * m && sinceLast > 21) return unpredicted('hiatus');

  const reg = regularity(intervals, m);
  if (reg < MIN_REGULARITY) return unpredicted('irregular');

  const weekday = m % 7 === 0 ? dominantWeekday(recent) : null;
  const tol = toleranceFor(m);
  let expected = last.day + m;
  if (weekday !== null) expected = snapToWeekday(expected, weekday);

  // Date dépassée sans sortie : on passe au créneau suivant, en retirant de
  // la confiance à chaque créneau manqué. Une sortie « en retard » d'un ou
  // deux jours reste attendue aujourd'hui tant qu'on est dans la tolérance.
  let missedSlots = 0;
  while (expected + tol < today) {
    expected += m;
    missedSlots += 1;
  }
  if (expected < today) expected = today;

  const sampleFactor = Math.min(1, intervals.length / 6);
  const score = round2(reg * (0.6 + 0.4 * sampleFactor) * 0.7 ** missedSlots);
  const step = Math.max(1, Math.round(median(steps)));

  return {
    status: 'predicted',
    rhythm: m === 7 ? 'weekly' : 'fixed_interval',
    intervalDays: m,
    weekday,
    nextChapter: last.chapter + step,
    expectedOn: fromDayNumber(expected),
    windowStart: fromDayNumber(Math.max(today, expected - tol)),
    windowEnd: fromDayNumber(expected + tol),
    confidence: confidenceOf(score),
    confidenceScore: score,
    missedSlots,
    lastReleaseOn: fromDayNumber(last.day),
    lastChapter: last.chapter,
  };
}
