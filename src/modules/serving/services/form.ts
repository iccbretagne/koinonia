import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import type { ServingActor } from "../auth";
import { allQuestions, definitionErrors, servingFormDefinitionSchema, type ServingFormDefinition } from "../form-schema";
import { DEFAULT_FORM_VERSION_NUMBER, DEFAULT_SERVING_FORM } from "./default-form";

/**
 * Formulaire de candidature d'une église (spec 103) : version en ligne, brouillon, mise en ligne.
 * Une version mise en ligne est immuable ; une candidature garde celle qu'elle a remplie.
 */

export const SERVING_FORM_ENTITY = "ServingForm";

/** Identifiant public de la version par défaut (aucune ligne en base). */
export const DEFAULT_VERSION_REF = "0";

/** Un candidat dont la version a été remplacée depuis moins longtemps peut encore l'envoyer. */
export const SUPERSEDED_GRACE_MS = 24 * 60 * 60 * 1000;

/** Définition d'une version (null = formulaire par défaut). Les versions sont validées à la mise en ligne. */
export function definitionOf(version: { definition: Prisma.JsonValue } | null | undefined): ServingFormDefinition {
  return version ? (version.definition as unknown as ServingFormDefinition) : DEFAULT_SERVING_FORM;
}

export type PublishedForm = {
  /** Identifiant de version ou « 0 » pour le formulaire par défaut. */
  ref: string;
  number: number;
  definition: ServingFormDefinition;
  publishedAt: string | null;
};

/** Formulaire en ligne d'une église. */
export async function loadPublishedForm(churchId: string): Promise<PublishedForm> {
  const form = await prisma.servingForm.findUnique({
    where: { churchId },
    select: { publishedVersion: { select: { id: true, number: true, definition: true, publishedAt: true } } },
  });
  const v = form?.publishedVersion;
  return v
    ? { ref: v.id, number: v.number, definition: definitionOf(v), publishedAt: v.publishedAt.toISOString() }
    : { ref: DEFAULT_VERSION_REF, number: DEFAULT_FORM_VERSION_NUMBER, definition: DEFAULT_SERVING_FORM, publishedAt: null };
}

/** Le formulaire vu par le candidat n'est plus accepté : il doit recharger le nouveau. */
export class FormChangedError extends Error {
  constructor(readonly current: PublishedForm) {
    super("Le formulaire vient d'être mis à jour : vérifie les nouvelles questions avant d'envoyer ta fiche.");
  }
}

/**
 * Version à laquelle rattacher un envoi : celle que le candidat a vue si elle est en ligne, ou
 * remplacée depuis moins de 24 h ; sinon `FormChangedError` avec le formulaire en ligne.
 */
export async function resolveSubmissionVersion(
  churchId: string,
  seenRef: string,
  now = new Date()
): Promise<{ versionId: string | null; definition: ServingFormDefinition }> {
  const current = await loadPublishedForm(churchId);
  if (seenRef === current.ref) {
    return { versionId: current.ref === DEFAULT_VERSION_REF ? null : current.ref, definition: current.definition };
  }
  const recent = (supersededAt: Date | null) => !!supersededAt && now.getTime() - supersededAt.getTime() < SUPERSEDED_GRACE_MS;
  if (seenRef === DEFAULT_VERSION_REF) {
    // Le formulaire par défaut est remplacé quand la première version est mise en ligne.
    const first = await prisma.servingFormVersion.findUnique({
      where: { churchId_number: { churchId, number: 1 } },
      select: { publishedAt: true },
    });
    if (first && recent(first.publishedAt)) return { versionId: null, definition: DEFAULT_SERVING_FORM };
  } else {
    const seen = await prisma.servingFormVersion.findFirst({
      where: { id: seenRef, churchId },
      select: { id: true, definition: true, supersededAt: true },
    });
    if (seen && recent(seen.supersededAt)) return { versionId: seen.id, definition: definitionOf(seen) };
  }
  throw new FormChangedError(current);
}

// ── Construction (spec 103, lot 5) ─────────────────────────────────────────

export type ServingFormView = {
  published: PublishedForm;
  draft: { definition: ServingFormDefinition; updatedAt: string | null; updatedBy: string | null } | null;
  revision: number;
  canEdit: boolean;
};

export async function getServingForm(actor: ServingActor): Promise<ServingFormView> {
  if (!actor.canManage) throw new Error("FORBIDDEN");
  const [published, row] = await Promise.all([
    loadPublishedForm(actor.churchId),
    prisma.servingForm.findUnique({
      where: { churchId: actor.churchId },
      select: { draft: true, draftRevision: true, draftUpdatedAt: true, draftUpdatedById: true },
    }),
  ]);
  let updatedBy: string | null = null;
  if (row?.draft && row.draftUpdatedById) {
    const u = await prisma.user.findUnique({ where: { id: row.draftUpdatedById }, select: { name: true, displayName: true } });
    updatedBy = u?.displayName || u?.name || null;
  }
  return {
    published,
    draft: row?.draft
      ? { definition: row.draft as unknown as ServingFormDefinition, updatedAt: row.draftUpdatedAt?.toISOString() ?? null, updatedBy }
      : null,
    revision: row?.draftRevision ?? 0,
    canEdit: actor.canEditForm,
  };
}

/** Définition validée (forme puis règles structurelles), ou 400 nommant le problème. */
export function validateDefinition(input: unknown): ServingFormDefinition {
  const def = servingFormDefinitionSchema.parse(input);
  const errors = definitionErrors(def);
  if (errors.length > 0) throw new ApiError(400, errors.join(" · "));
  return def;
}

function requireEditor(actor: ServingActor) {
  if (!actor.canEditForm) throw new Error("FORBIDDEN");
}

/** Verrou de la ligne du formulaire (créée au besoin) et contrôle de la révision attendue. */
async function lockForm(tx: Prisma.TransactionClient, churchId: string, baseRevision: number) {
  await tx.servingForm.upsert({ where: { churchId }, create: { churchId }, update: {} });
  const rows = await tx.$queryRaw<{ id: string; draftRevision: number; draft: unknown; publishedVersionId: string | null }[]>`
    SELECT id, draftRevision, draft, publishedVersionId FROM serving_forms WHERE churchId = ${churchId} FOR UPDATE`;
  const row = rows[0];
  if (Number(row.draftRevision) !== baseRevision) {
    throw new ApiError(409, "Le formulaire a été modifié entre-temps : recharge la page pour voir la dernière version.");
  }
  return row;
}

export async function saveServingFormDraft(
  actor: ServingActor,
  input: unknown,
  baseRevision: number
): Promise<{ revision: number }> {
  requireEditor(actor);
  const def = validateDefinition(input);
  const revision = await prisma.$transaction(async (tx) => {
    await lockForm(tx, actor.churchId, baseRevision);
    const saved = await tx.servingForm.update({
      where: { churchId: actor.churchId },
      data: {
        draft: def as unknown as Prisma.InputJsonValue,
        draftRevision: { increment: 1 },
        draftUpdatedAt: new Date(),
        draftUpdatedById: actor.userId,
      },
      select: { draftRevision: true },
    });
    return saved.draftRevision;
  });
  await logAudit({
    userId: actor.userId,
    churchId: actor.churchId,
    action: "UPDATE",
    entityType: SERVING_FORM_ENTITY,
    entityId: actor.churchId,
    details: { action: "save-draft", sections: def.sections.length, questions: allQuestions(def).length },
  });
  return { revision };
}

export async function publishServingForm(
  actor: ServingActor,
  baseRevision: number,
  now = new Date()
): Promise<{ versionId: string; number: number; revision: number }> {
  requireEditor(actor);
  const result = await prisma.$transaction(async (tx) => {
    const row = await lockForm(tx, actor.churchId, baseRevision);
    if (!row.draft) throw new ApiError(409, "Aucun brouillon à mettre en ligne.");
    const draft = typeof row.draft === "string" ? JSON.parse(row.draft) : row.draft;
    const def = validateDefinition(draft);
    const last = await tx.servingFormVersion.findFirst({
      where: { churchId: actor.churchId },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    const number = (last?.number ?? 0) + 1;
    const version = await tx.servingFormVersion.create({
      data: {
        churchId: actor.churchId,
        number,
        definition: def as unknown as Prisma.InputJsonValue,
        publishedAt: now,
        publishedById: actor.userId,
      },
      select: { id: true },
    });
    if (row.publishedVersionId) {
      await tx.servingFormVersion.update({ where: { id: row.publishedVersionId }, data: { supersededAt: now } });
    }
    const saved = await tx.servingForm.update({
      where: { churchId: actor.churchId },
      data: {
        publishedVersionId: version.id,
        draft: Prisma.DbNull,
        draftRevision: { increment: 1 },
        draftUpdatedAt: null,
        draftUpdatedById: null,
      },
      select: { draftRevision: true },
    });
    return { versionId: version.id, number, revision: saved.draftRevision, questions: allQuestions(def).length };
  });
  await logAudit({
    userId: actor.userId,
    churchId: actor.churchId,
    action: "UPDATE",
    entityType: SERVING_FORM_ENTITY,
    entityId: actor.churchId,
    details: { action: "publish", version: result.number, questions: result.questions },
  });
  return { versionId: result.versionId, number: result.number, revision: result.revision };
}

export async function discardServingFormDraft(actor: ServingActor, baseRevision: number): Promise<{ revision: number }> {
  requireEditor(actor);
  const revision = await prisma.$transaction(async (tx) => {
    const row = await lockForm(tx, actor.churchId, baseRevision);
    if (!row.draft) throw new ApiError(409, "Aucun brouillon à abandonner.");
    const saved = await tx.servingForm.update({
      where: { churchId: actor.churchId },
      data: { draft: Prisma.DbNull, draftRevision: { increment: 1 }, draftUpdatedAt: null, draftUpdatedById: null },
      select: { draftRevision: true },
    });
    return saved.draftRevision;
  });
  await logAudit({
    userId: actor.userId,
    churchId: actor.churchId,
    action: "UPDATE",
    entityType: SERVING_FORM_ENTITY,
    entityId: actor.churchId,
    details: { action: "discard-draft" },
  });
  return { revision };
}
