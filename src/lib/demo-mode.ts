/**
 * Instance de démonstration (docs/demo.md) : une instance à part, sur sa propre base, remplie
 * par le seed de démo (`SEED_FIXTURE=demo`) avec des personnes fictives.
 *
 * On s'y connecte normalement (Google). Une personne qui a l'accès démo peut ensuite « Voir en
 * tant que… » l'un des comptes fictifs, puis revenir à son compte (`@/lib/demo-session`). Trois
 * verrous, tous côté serveur :
 *
 * 1. `KOINONIA_DEMO=true`, posé seulement dans le `.env` de l'instance de démo ;
 * 2. être opérateur de démo : Super Admin d'office, ou compte désigné par un Super Admin
 *    (`@/lib/demo-operators`) ;
 * 3. seuls les comptes au domaine `demo.invalid` peuvent être ouverts, jamais un Super Admin. Ce
 *    domaine est réservé (RFC 2606) : aucun vrai compte Google ne le porte, et seul le seed de
 *    démo en crée.
 */
import { DEMO_EMAIL_DOMAIN } from "../../prisma/fixtures/demo";

export function isDemoLoginEnabled(env: Partial<Record<string, string>>) {
  return env.KOINONIA_DEMO === "true";
}

export function isDemoAccountEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}

/** Durée d'une session de démo : une séance, pas un mois. */
export const DEMO_SESSION_MS = 12 * 60 * 60 * 1000;
