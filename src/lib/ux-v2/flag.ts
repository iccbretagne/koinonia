/**
 * Interface 2.0 (spec 108, ADR-0041) : drapeau d'instance, **coupé par défaut**. Actif si
 * `NEXT_PUBLIC_UX_V2=true` (posé au build par le déploiement de la démo) ou `UX_V2=true` (fichier
 * `.env` du serveur). Sur une instance où il est actif, chacun peut revenir à l'interface actuelle
 * sur son appareil (cookie `koinonia-ui`) : mêmes adresses, mêmes droits, seule la présentation change.
 */
export const UI_COOKIE = "koinonia-ui";
export const UI_CLASSIC = "classic";

export function uxV2Available(env: Partial<Record<string, string>> = process.env): boolean {
  // `process.env.NEXT_PUBLIC_*` est remplacé au build : il se lit par son nom complet.
  if (env === process.env) return process.env.NEXT_PUBLIC_UX_V2 === "true" || process.env.UX_V2 === "true";
  return env.NEXT_PUBLIC_UX_V2 === "true" || env.UX_V2 === "true";
}

/** L'interface 2.0 s'affiche-t-elle pour ce navigateur ? */
export function uxV2Active(available: boolean, cookie: string | undefined): boolean {
  return available && cookie !== UI_CLASSIC;
}
