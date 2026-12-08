/**
 * Indicateurs d'activité de lecture calculés à partir des compteurs
 * quotidiens du journal `user_manga_chapter_log` — logique PURE (aucune
 * dépendance, `today` en paramètre), testée seule.
 *
 * Les jours sont ceux du serveur PostgreSQL (`DATE(read_at)` sur une colonne
 * `timestamp` sans fuseau, écrite par `now()`) : un chapitre lu à 00 h 30 à
 * Paris peut compter pour la veille si le serveur est en UTC.
 */

export interface ReadingActivity {
  /** Chapitres terminés ces 7 derniers jours (aujourd'hui compris). */
  chaptersLast7Days: number;
  /** Chapitres terminés ces 30 derniers jours (aujourd'hui compris). */
  chaptersLast30Days: number;
  /** Chapitres terminés depuis le 1er du mois courant. */
  chaptersThisMonth: number;
  /** Chapitres terminés le mois précédent (mois entier). */
  chaptersPreviousMonth: number;
  /** Jours avec au moins une lecture parmi les 30 derniers. */
  activeDaysLast30: number;
  /**
   * Série de jours consécutifs avec lecture, finissant aujourd'hui — ou hier
   * (la journée n'est pas finie : ne pas encore avoir lu aujourd'hui ne
   * casse pas la série).
   */
  currentStreakDays: number;
  /** Plus longue série de jours consécutifs sur la période fournie. */
  longestStreakDays: number;
  /** Moyenne de chapitres par jour actif sur 30 jours (1 décimale). */
  averagePerActiveDay: number;
}

export interface ActivityBreakdown {
  activity: ReadingActivity;
  /** Clé `YYYY-MM`, 12 derniers mois (mois vides à 0), du plus ancien au plus récent. */
  chaptersPerMonth: Record<string, number>;
  /** Lectures par jour de semaine sur la période : index 0 = lundi … 6 = dimanche. */
  chaptersByWeekday: number[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map((p) => Number.parseInt(p, 10));
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

function monthKey(year: number, monthIndex: number): string {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return date.toISOString().slice(0, 7);
}

/**
 * @param dailyCounts clé `YYYY-MM-DD` → nombre de chapitres terminés ce
 *                    jour-là (jours sans lecture absents).
 * @param today       `YYYY-MM-DD`.
 */
export function computeReadingActivity(
  dailyCounts: Record<string, number>,
  today: string,
): ActivityBreakdown {
  const todayN = dayNumber(today);
  const [ty, tm] = today.split('-').map((p) => Number.parseInt(p, 10));
  const thisMonth = monthKey(ty, tm - 1);
  const previousMonth = monthKey(ty, tm - 2);

  const chaptersPerMonth: Record<string, number> = {};
  for (let i = 11; i >= 0; i--) chaptersPerMonth[monthKey(ty, tm - 1 - i)] = 0;
  const chaptersByWeekday = [0, 0, 0, 0, 0, 0, 0];

  const activity: ReadingActivity = {
    chaptersLast7Days: 0,
    chaptersLast30Days: 0,
    chaptersThisMonth: 0,
    chaptersPreviousMonth: 0,
    activeDaysLast30: 0,
    currentStreakDays: 0,
    longestStreakDays: 0,
    averagePerActiveDay: 0,
  };

  const activeDays: number[] = [];
  for (const [day, rawCount] of Object.entries(dailyCounts)) {
    const count = Number(rawCount) || 0;
    if (count <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const n = dayNumber(day);
    if (n > todayN) continue;
    activeDays.push(n);
    const age = todayN - n;
    if (age < 7) activity.chaptersLast7Days += count;
    if (age < 30) {
      activity.chaptersLast30Days += count;
      activity.activeDaysLast30 += 1;
    }
    const month = day.slice(0, 7);
    if (month === thisMonth) activity.chaptersThisMonth += count;
    if (month === previousMonth) activity.chaptersPreviousMonth += count;
    if (month in chaptersPerMonth) chaptersPerMonth[month] += count;
    // 1970-01-01 (jour 0) = jeudi → index 3 (lundi = 0).
    chaptersByWeekday[(((n + 3) % 7) + 7) % 7] += count;
  }

  activeDays.sort((a, b) => a - b);
  let run = 0;
  for (let i = 0; i < activeDays.length; i++) {
    run = i > 0 && activeDays[i] === activeDays[i - 1] + 1 ? run + 1 : 1;
    activity.longestStreakDays = Math.max(activity.longestStreakDays, run);
  }
  const active = new Set(activeDays);
  let cursor = active.has(todayN) ? todayN : todayN - 1;
  while (active.has(cursor)) {
    activity.currentStreakDays += 1;
    cursor -= 1;
  }
  if (activity.activeDaysLast30 > 0) {
    activity.averagePerActiveDay =
      Math.round(
        (activity.chaptersLast30Days / activity.activeDaysLast30) * 10,
      ) / 10;
  }

  return { activity, chaptersPerMonth, chaptersByWeekday };
}
