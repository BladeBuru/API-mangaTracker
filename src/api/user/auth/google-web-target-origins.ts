/**
 * Origines auxquelles la page de retour Google web a le droit d'envoyer les
 * jetons par `window.opener.postMessage`.
 *
 * Avant : `postMessage(payload, '*')`. Si la fenêtre d'origine avait changé de
 * site entre-temps (onglet réutilisé, page tierce ayant ouvert la popup), les
 * jetons partaient vers ce site. On ne les envoie plus qu'aux origines du
 * client web, celles déjà autorisées par CORS (`CORS_ORIGINS`).
 *
 * En développement, sans liste, on garde `'*'` (émulateur, port variable).
 * Ailleurs, une liste vide ne renvoie rien : la connexion échoue visiblement
 * au lieu de fuir.
 *
 * Fonction pure : testée sans serveur.
 */
export function googleWebTargetOrigins(
  corsOrigins: string | undefined,
  nodeEnv: string | undefined,
): string[] {
  const origins = (corsOrigins ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => /^https?:\/\/[^/\s]+$/i.test(o));
  if (origins.length > 0) return Array.from(new Set(origins));
  return nodeEnv === 'development' ? ['*'] : [];
}
