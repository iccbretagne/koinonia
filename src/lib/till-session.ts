/**
 * Session de caisse (ADR-0037) : ouverte par la connexion rapide sur l'ordinateur **partagé** de
 * la librairie, au nom du vendeur qui a confirmé sur son téléphone. Elle n'ouvre que la
 * librairie, quels que soient les autres rôles du vendeur, et s'éteint à l'heure prévue.
 * Appliqué par `auth()` (`@/lib/auth`), seule lecture de la session côté serveur.
 */
import type { Adapter } from "next-auth/adapters";
import { paths } from "./paths";

export const TILL_SCOPE = "TILL";

/** Espace d'adresses d'une session de caisse : écrans et API de la librairie, vitrine, lien de démarrage. */
const TILL_PREFIXES = [paths.bookshop(), "/api/bookshop", "/librairie", "/caisse"] as const;

export const isTillPath = (pathname: string): boolean =>
  TILL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

/**
 * Que faire d'une session de caisse à cette adresse ? `null` (adresse inconnue) refuse. Une page
 * ramène à la caisse ; une API répond comme sans session.
 */
export function tillVerdict(pathname: string | null): "allow" | "redirect" | "deny" {
  if (!pathname) return "deny";
  if (isTillPath(pathname)) return "allow";
  return pathname.startsWith("/api/") ? "deny" : "redirect";
}

type StoredSession = { sessionToken: string; userId: string; expires: Date; scope: string | null };

/**
 * Auth.js prolonge à 30 jours, dès sa première lecture, toute session qui expire plus tôt. Une
 * session de caisse garde son échéance : la prolongation est ignorée.
 */
export function keepTillExpiry(adapter: Adapter, load: (sessionToken: string) => Promise<StoredSession | null>): Adapter {
  return {
    ...adapter,
    async updateSession(data) {
      const stored = await load(data.sessionToken);
      if (stored?.scope === TILL_SCOPE) return stored;
      return adapter.updateSession!(data);
    },
  };
}
