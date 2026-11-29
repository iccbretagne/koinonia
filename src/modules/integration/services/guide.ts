/**
 * Guide du conseiller d'une église (spec 094) : un brouillon, un instantané publié. Les lecteurs
 * ne reçoivent que l'instantané, sans ses chapitres ni blocs masqués. Aucun accès public, aucun
 * suivi des lectures. Les droits sont vérifiés par l'appelant (`requireGuide…`) ; toute lecture
 * est bornée à `churchId`.
 */
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { contrastIssues } from "@/lib/site-engine/contrast";
import { assetUsagesOf, type SiteDocument } from "@/lib/site-engine/site-schemas";
import { defaultGuideDocument, guideDocumentSchema, readerDocument } from "../guide-schemas";

export interface GuideDraftView {
  draft: SiteDocument;
  published: boolean;
  publishedAt: string | null;
  publishedBy: string | null;
  /** Le brouillon diffère de la version publiée. */
  unpublishedChanges: boolean;
  /** Problèmes de lisibilité du brouillon. */
  issues: string[];
  updatedAt: string;
}

export interface GuidePublishedView {
  document: SiteDocument;
  publishedAt: string | null;
}

export function readGuideDocument(value: unknown): SiteDocument | null {
  const parsed = value ? guideDocumentSchema.safeParse(value) : null;
  return parsed?.success ? (parsed.data as unknown as SiteDocument) : null;
}

const audit = (userId: string, churchId: string, guideId: string, details: Record<string, unknown>, action: "CREATE" | "UPDATE" = "UPDATE") =>
  logAudit({ userId, churchId, action, entityType: "IntegrationGuide", entityId: guideId, details });

/** Crée le guide au premier accès d'un rédacteur. */
export async function ensureGuide(churchId: string, userId: string) {
  const existing = await prisma.integrationGuide.findUnique({ where: { churchId } });
  if (existing) return existing;
  try {
    const created = await prisma.integrationGuide.create({ data: { churchId, draft: defaultGuideDocument() as unknown as Prisma.InputJsonValue } });
    await audit(userId, churchId, created.id, {}, "CREATE");
    return created;
  } catch (error) {
    // Deux premiers accès simultanés : le guide créé par l'autre fait foi.
    const raced = await prisma.integrationGuide.findUnique({ where: { churchId } });
    if (raced) return raced;
    throw error;
  }
}

export async function getGuideDraft(churchId: string, userId: string): Promise<GuideDraftView> {
  const row = await ensureGuide(churchId, userId);
  const draft = guideDocumentSchema.parse(row.draft) as unknown as SiteDocument;
  const published = readGuideDocument(row.published);
  const author = row.publishedById ? await prisma.user.findUnique({ where: { id: row.publishedById }, select: { name: true, displayName: true } }) : null;
  return {
    draft,
    published: !!row.published,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    publishedBy: author?.displayName ?? author?.name ?? null,
    unpublishedChanges: !!row.published && JSON.stringify(draft) !== JSON.stringify(published),
    issues: contrastIssues(draft).map((i) => i.message),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Instantané publié entier (masqués compris), pour le comparer au brouillon : rédacteurs seulement. */
export async function publishedGuideDocument(churchId: string): Promise<SiteDocument | null> {
  const row = await prisma.integrationGuide.findUnique({ where: { churchId }, select: { published: true } });
  return readGuideDocument(row?.published);
}

/** Ce que voit un lecteur, ou `null` (jamais publié ou retiré). Le brouillon n'est jamais lu. */
export async function getPublishedGuide(churchId: string): Promise<GuidePublishedView | null> {
  const row = await prisma.integrationGuide.findUnique({ where: { churchId }, select: { published: true, publishedAt: true } });
  const document = readGuideDocument(row?.published);
  return row && document ? { document: readerDocument(document), publishedAt: row.publishedAt?.toISOString() ?? null } : null;
}

/** Schéma, lisibilité, et fichiers du guide seulement : image là où une image est attendue, PDF pour un document. */
async function validate(guideId: string, input: unknown): Promise<SiteDocument> {
  const doc = guideDocumentSchema.parse(input) as unknown as SiteDocument;
  const issues = contrastIssues(doc);
  if (issues.length) throw new ApiError(400, issues.map((i) => i.message).join(" "));
  const usages = assetUsagesOf(doc);
  if (usages.length) {
    const rows = await prisma.integrationGuideAsset.findMany({
      where: { guideId, id: { in: usages.map((u) => u.assetId) }, key: { not: "pending" } },
      select: { id: true, kind: true },
    });
    const kinds = new Map(rows.map((r) => [r.id, r.kind]));
    if (usages.some((u) => kinds.get(u.assetId) !== (u.pdf ? "PDF" : "IMAGE"))) {
      throw new ApiError(400, "Une image ou un document n'appartient pas à ce guide");
    }
  }
  return doc;
}

const CONFLICT = "Le guide a été modifié entre-temps. Rechargez la page avant de continuer.";

/** `updatedAt` : version lue par l'appelant ; une version périmée est refusée (pas de fusion). */
export async function saveGuideDraft(churchId: string, userId: string, input: unknown, updatedAt: string): Promise<GuideDraftView> {
  const guide = await ensureGuide(churchId, userId);
  const doc = await validate(guide.id, input);
  const { count } = await prisma.integrationGuide.updateMany({
    where: { id: guide.id, updatedAt: new Date(updatedAt) },
    data: { draft: doc as unknown as Prisma.InputJsonValue },
  });
  if (count === 0) throw new ApiError(409, CONFLICT);
  await audit(userId, churchId, guide.id, { draft: true });
  return getGuideDraft(churchId, userId);
}

/** Publie le brouillon lu par l'appelant (`updatedAt`) : jamais une version qu'il n'a pas vue. */
export async function publishGuide(churchId: string, userId: string, updatedAt: string): Promise<GuideDraftView> {
  const guide = await ensureGuide(churchId, userId);
  const doc = await validate(guide.id, guide.draft);
  const { count } = await prisma.integrationGuide.updateMany({
    where: { id: guide.id, updatedAt: new Date(updatedAt) },
    data: { published: doc as unknown as Prisma.InputJsonValue, publishedAt: new Date(), publishedById: userId },
  });
  if (count === 0) throw new ApiError(409, CONFLICT);
  await audit(userId, churchId, guide.id, { published: true });
  return getGuideDraft(churchId, userId);
}

export async function unpublishGuide(churchId: string, userId: string): Promise<GuideDraftView> {
  const guide = await ensureGuide(churchId, userId);
  await prisma.integrationGuide.update({ where: { id: guide.id }, data: { published: Prisma.DbNull, publishedAt: null, publishedById: null } });
  await audit(userId, churchId, guide.id, { published: false });
  return getGuideDraft(churchId, userId);
}
