/**
 * En-tête posé par `src/proxy.ts` sur chaque requête de page ou d'API : l'adresse demandée, que
 * les layouts et `auth()` ne reçoivent pas autrement. Toujours écrasé par le proxy (une valeur
 * envoyée par le navigateur n'arrive jamais). Il sert à choisir la garde d'adresse de
 * `(auth)/page-gates.ts` et à limiter une session de caisse à la librairie
 * (`@/lib/till-session`, absent = refus) ; il ne donne aucun droit.
 */
export const PATHNAME_HEADER = "x-koinonia-pathname";
