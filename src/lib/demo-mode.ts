/**
 * Instance de démonstration (docs/demo.md) : une instance à part, sur sa propre base, remplie
 * par le seed de démo (`SEED_FIXTURE=demo`) avec des personnes fictives.
 *
 * Elle ouvre l'écran « Entrer en tant que… » (`POST /api/auth/demo-login`) : on entre avec l'un
 * des comptes fictifs sans compte Google, pour comparer les profils en séance. Contrairement à
 * la connexion de développement, il tourne sur un build de production : la garde ne peut donc
 * pas s'appuyer sur `NODE_ENV`. Elle tient à deux verrous indépendants :
 *
 * 1. `KOINONIA_DEMO=true`, posé seulement dans le `.env` de l'instance de démo ;
 * 2. seuls les comptes au domaine `demo.invalid` peuvent être ouverts. Ce domaine est réservé
 *    (RFC 2606) : aucun vrai compte Google ne le porte, et seul le seed de démo en crée. Même si
 *    la variable fuitait ailleurs, il n'y aurait donc aucun compte à ouvrir.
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
