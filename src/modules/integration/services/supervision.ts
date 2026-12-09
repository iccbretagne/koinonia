import { isRelanceDue, type IntegrationDelays } from "./family-service";

/** Délai sans nouvelle étape au-delà duquel une piste Intégration en cours est en retard (jours). */
export const SUPERVISION_STALE_DAYS = 7;

const OPEN_STEPS = new Set(["ASSIGNED", "CONTACTED", "WHATSAPP_ADDED"]);
const CLOSED = new Set(["INTEGRATED", "ABANDONED", "ACCOMPANIED"]);

/**
 * Retard d'une piste Intégration pour la supervision (spec 100), avec sa raison lisible : attente
 * dont la relance est due, personne reçue sans berger depuis plus de 7 jours, ou étape du berger
 * sans avancée depuis plus de 7 jours. Fonction pure.
 */
export function integrationLateness(
  req: {
    status: string;
    submittedAt: Date;
    updatedAt: Date;
    waitingSince: Date | null;
    lastRelanceAt: Date | null;
    integrationTrack: boolean;
  },
  delays: IntegrationDelays,
  now: Date
): string | null {
  if (!req.integrationTrack || CLOSED.has(req.status)) return null;
  const days = (from: Date) => Math.floor((now.getTime() - from.getTime()) / 86_400_000);
  if (req.status === "WAITING_RECONTACT" || req.status === "WAITING_MISSION")
    return isRelanceDue(req, delays, now) ? "Relance due" : null;
  if (req.status === "SUBMITTED" && days(req.submittedAt) > SUPERVISION_STALE_DAYS)
    return `Sans berger depuis ${days(req.submittedAt)} jours`;
  if (OPEN_STEPS.has(req.status) && days(req.updatedAt) > SUPERVISION_STALE_DAYS)
    return `Pas d'avancée depuis ${days(req.updatedAt)} jours`;
  return null;
}
