/**
 * Portail d'une église (spec 094) : un brouillon, un instantané publié. Le public ne lit que
 * l'instantané ; l'adresse (`slug`) est copiée de l'église à la création et ne change plus.
 */
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { contrastIssues } from "@/lib/site-engine/contrast";
import { assetIdsOf, type SiteDocument } from "@/lib/site-engine/site-schemas";
import { defaultPortalDocument, portalDocumentSchema } from "../schemas";

export interface PortalView {
  id: string;
  /** Adresse permanente : `/bienvenue/<slug>`. */
  slug: string;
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

const read = (value: unknown): SiteDocument | null => {
  const parsed = value ? portalDocumentSchema.safeParse(value) : null;
  return parsed?.success ? (parsed.data as unknown as SiteDocument) : null;
};

const audit = (userId: string, churchId: string, portalId: string, details: Record<string, unknown>, action: "CREATE" | "UPDATE" = "UPDATE") =>
  logAudit({ userId, churchId, action, entityType: "ChurchPortal", entityId: portalId, details });

/**
 * Adresse en `[a-z0-9-]` seulement : un point la ferait passer pour un fichier statique, que le
 * proxy n'intercepte pas (garde de module contournée).
 */
const portalSlug = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 59)
    .replace(/^-+|-+$/g, "") || "eglise";

/** Crée le portail au premier appel ; l'adresse reprend le nom court de l'église. */
async function ensurePortal(churchId: string, userId: string) {
  const existing = await prisma.churchPortal.findUnique({ where: { churchId } });
  if (existing) return existing;
  const church = await prisma.church.findUniqueOrThrow({ where: { id: churchId }, select: { name: true, slug: true } });
  if (!church.slug) throw new ApiError(409, "L'église n'a pas encore de nom court : demandez-le à l'administrateur de la plateforme.");
  // Une adresse déjà prise (nom court repris après renommage) reçoit un suffixe.
  const base = portalSlug(church.slug);
  let slug = base;
  for (let n = 2; await prisma.churchPortal.findUnique({ where: { slug }, select: { id: true } }); n++) slug = `${base}-${n}`;
  try {
    const created = await prisma.churchPortal.create({ data: { churchId, slug, draft: defaultPortalDocument(church.name) } });
    await audit(userId, churchId, created.id, { slug }, "CREATE");
    return created;
  } catch (error) {
    // Deux premiers accès simultanés : le portail créé par l'autre fait foi.
    const raced = await prisma.churchPortal.findUnique({ where: { churchId } });
    if (raced) return raced;
    throw error;
  }
}

export async function getPortal(churchId: string, userId: string): Promise<PortalView> {
  const row = await ensurePortal(churchId, userId);
  const draft = portalDocumentSchema.parse(row.draft) as unknown as SiteDocument;
  const published = read(row.published);
  const author = row.publishedById ? await prisma.user.findUnique({ where: { id: row.publishedById }, select: { name: true, displayName: true } }) : null;
  return {
    id: row.id,
    slug: row.slug,
    draft,
    published: !!row.published,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    publishedBy: author?.displayName ?? author?.name ?? null,
    unpublishedChanges: !!row.published && JSON.stringify(draft) !== JSON.stringify(published),
    issues: contrastIssues(draft).map((i) => i.message),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Instantané publié de l'église, pour le comparer au brouillon ; `null` s'il n'y en a pas. */
export async function publishedPortalDocument(churchId: string): Promise<SiteDocument | null> {
  const row = await prisma.churchPortal.findUnique({ where: { churchId }, select: { published: true } });
  return read(row?.published);
}

/** Validation commune au brouillon et à la publication : schéma, lisibilité, images du portail. */
async function validate(portalId: string, input: unknown): Promise<SiteDocument> {
  const doc = portalDocumentSchema.parse(input) as unknown as SiteDocument;
  const issues = contrastIssues(doc);
  if (issues.length) throw new ApiError(400, issues.map((i) => i.message).join(" "));
  const ids = [...assetIdsOf(doc)];
  if (ids.length) {
    const own = await prisma.churchPortalAsset.count({ where: { portalId, id: { in: ids }, key: { not: "pending" } } });
    if (own !== ids.length) throw new ApiError(400, "Une image n'appartient pas à ce portail");
  }
  return doc;
}

const CONFLICT = "Le portail a été modifié entre-temps. Rechargez la page avant de continuer.";

/** `updatedAt` : version lue par l'appelant ; une version périmée est refusée (pas de fusion). */
export async function saveDraft(churchId: string, userId: string, input: unknown, updatedAt: string): Promise<PortalView> {
  const portal = await ensurePortal(churchId, userId);
  const doc = await validate(portal.id, input);
  const { count } = await prisma.churchPortal.updateMany({ where: { id: portal.id, updatedAt: new Date(updatedAt) }, data: { draft: doc } });
  if (count === 0) throw new ApiError(409, CONFLICT);
  await audit(userId, churchId, portal.id, { draft: true });
  return getPortal(churchId, userId);
}

/** Publie le brouillon lu par l'appelant (`updatedAt`) : jamais une version qu'il n'a pas vue. */
export async function publish(churchId: string, userId: string, updatedAt: string): Promise<PortalView> {
  const portal = await ensurePortal(churchId, userId);
  const doc = await validate(portal.id, portal.draft);
  const { count } = await prisma.churchPortal.updateMany({
    where: { id: portal.id, updatedAt: new Date(updatedAt) },
    data: { published: doc, publishedAt: new Date(), publishedById: userId },
  });
  if (count === 0) throw new ApiError(409, CONFLICT);
  await audit(userId, churchId, portal.id, { published: true });
  return getPortal(churchId, userId);
}

export async function unpublish(churchId: string, userId: string): Promise<PortalView> {
  const portal = await ensurePortal(churchId, userId);
  await prisma.churchPortal.update({ where: { id: portal.id }, data: { published: Prisma.DbNull, publishedAt: null, publishedById: null } });
  await audit(userId, churchId, portal.id, { published: false });
  return getPortal(churchId, userId);
}

/**
 * Ce que le public peut voir, ou `null` : module inactif, adresse inconnue, portail jamais publié
 * ou retiré — sans distinguer les cas. Le brouillon n'est jamais lu.
 */
export async function publicPortal(slug: string) {
  const { registry } = await import("@/lib/registry");
  if (!registry.has("portal")) return null;
  const portal = await prisma.churchPortal.findUnique({
    where: { slug },
    select: { published: true, churchId: true, church: { select: { name: true, slug: true } } },
  });
  const document = read(portal?.published);
  return portal && document ? { document, churchId: portal.churchId, churchName: portal.church.name, churchSlug: portal.church.slug } : null;
}
