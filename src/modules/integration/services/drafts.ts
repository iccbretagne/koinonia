import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import { Prisma } from "@/generated/prisma/client";
import { FORM_STEPS, type DraftAnswers } from "../schemas";
import { pickWelcomeEvent, welcomeEvents } from "./welcome";

/**
 * Formulaire public enregistré à chaque étape (spec 100), à l'état « non envoyé ». Le navigateur
 * détient un secret dont seule l'empreinte est en base : sans lui, personne n'écrit dans le
 * brouillon d'un autre. L'appel au salut n'y figure jamais. Les réponses sont effacées à l'envoi,
 * et sinon au bout de 7 jours ; la ligne reste, anonyme, pour compter les étapes d'arrêt.
 */

export const DRAFT_RETENTION_DAYS = 7;

function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

function secretMatches(secret: string, hash: string): boolean {
  const a = Buffer.from(hashSecret(secret), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Ouvre un brouillon pour une église existante ; renvoie son identifiant et son secret. */
export async function createDraft(churchId: string, now: Date = new Date()): Promise<{ id: string; secret: string }> {
  const church = await prisma.church.findUnique({ where: { id: churchId }, select: { id: true } });
  if (!church) throw new ApiError(404, "Église introuvable");
  const secret = randomBytes(32).toString("base64url");
  const event = pickWelcomeEvent(await welcomeEvents(churchId, now), now);
  const draft = await prisma.integrationFormDraft.create({
    data: { churchId, secretHash: hashSecret(secret), step: 1, eventId: event?.id ?? null },
    select: { id: true },
  });
  return { id: draft.id, secret };
}

async function writableDraft(id: string, secret: string) {
  const draft = await prisma.integrationFormDraft.findUnique({
    where: { id },
    select: { id: true, churchId: true, secretHash: true, step: true, submittedAt: true, anonymizedAt: true },
  });
  // Même réponse pour un brouillon inconnu, un secret faux ou un brouillon clos.
  if (!draft || !secretMatches(secret, draft.secretHash) || draft.submittedAt || draft.anonymizedAt)
    throw new ApiError(404, "Formulaire introuvable");
  return draft;
}

/** Enregistre l'étape franchie (jamais en arrière) et les réponses saisies. */
export async function updateDraft(params: { id: string; secret: string; step: number; answers: DraftAnswers }): Promise<void> {
  const draft = await writableDraft(params.id, params.secret);
  const step = Math.min(FORM_STEPS, Math.max(draft.step, params.step));
  await prisma.integrationFormDraft.update({
    where: { id: draft.id },
    data: { step, answers: params.answers as Prisma.InputJsonValue },
  });
}

/**
 * Clôt le brouillon à l'envoi du formulaire (dans la transaction de l'envoi) : réponses effacées,
 * étape finale. Un brouillon introuvable ou un secret faux n'empêche pas l'envoi : il est ignoré.
 */
export async function submitDraft(
  tx: Prisma.TransactionClient,
  params: { id: string; secret: string; churchId: string },
  now: Date
): Promise<void> {
  const draft = await tx.integrationFormDraft.findUnique({
    where: { id: params.id },
    select: { id: true, churchId: true, secretHash: true, submittedAt: true },
  });
  if (!draft || draft.churchId !== params.churchId || draft.submittedAt || !secretMatches(params.secret, draft.secretHash)) return;
  await tx.integrationFormDraft.update({
    where: { id: draft.id },
    data: { submittedAt: now, step: FORM_STEPS, answers: Prisma.DbNull },
  });
}


/** Nettoyage (tâche cron quotidienne) : réponses des brouillons non envoyés de plus de 7 jours effacées. */
export async function purgeDrafts(now: Date = new Date()): Promise<number> {
  const limit = new Date(now.getTime() - DRAFT_RETENTION_DAYS * 24 * 3600 * 1000);
  const { count } = await prisma.integrationFormDraft.updateMany({
    where: { submittedAt: null, anonymizedAt: null, createdAt: { lt: limit } },
    data: { answers: Prisma.DbNull, anonymizedAt: now },
  });
  return count;
}

/** Étape d'arrêt des formulaires commencés mais jamais envoyés, sur une période (statistiques). */
export async function draftFunnel(churchId: string, from: Date, to: Date): Promise<{ started: number; submitted: number; stoppedAt: number[] }> {
  const drafts = await prisma.integrationFormDraft.findMany({
    where: { churchId, createdAt: { gte: from, lt: to } },
    select: { step: true, submittedAt: true },
  });
  const stoppedAt = Array.from({ length: FORM_STEPS }, () => 0);
  let submitted = 0;
  for (const d of drafts) {
    if (d.submittedAt) submitted++;
    else stoppedAt[Math.min(FORM_STEPS, Math.max(1, d.step)) - 1]++;
  }
  return { started: drafts.length, submitted, stoppedAt };
}
