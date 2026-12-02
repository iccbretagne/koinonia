/**
 * Paramètres de la librairie (spec 097, lot 1) : origines de stock et boutiques d'éditeurs.
 */
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { OriginInput, OriginUpdate, PublisherSiteInput } from "../schemas";

type OriginRow = { id: string; name: string; kind: "OWN" | "CONSIGNMENT"; reversePct: unknown; priority: number; archivedAt: Date | null };

export function serializeOrigin(o: OriginRow) {
  return { id: o.id, name: o.name, kind: o.kind, reversePct: Number(o.reversePct), priority: o.priority, archived: !!o.archivedAt };
}
export type BookshopOriginView = ReturnType<typeof serializeOrigin>;

const originSelect = { id: true, name: true, kind: true, reversePct: true, priority: true, archivedAt: true } as const;

export async function originChurchId(originId: string): Promise<string | null> {
  const o = await prisma.bookshopOrigin.findUnique({ where: { id: originId }, select: { churchId: true } });
  return o?.churchId ?? null;
}

/** Origines, par priorité (1 = vendue en premier). */
export async function listOrigins(churchId: string, { includeArchived = true } = {}) {
  const rows = await prisma.bookshopOrigin.findMany({
    where: { churchId, ...(includeArchived ? {} : { archivedAt: null }) },
    select: originSelect,
    orderBy: [{ priority: "asc" }, { name: "asc" }],
  });
  return rows.map(serializeOrigin);
}

async function assertNameFree(churchId: string, name: string | undefined, exceptId?: string) {
  if (!name) return;
  const other = await prisma.bookshopOrigin.findFirst({ where: { churchId, name, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
  if (other) throw new ApiError(409, "Une origine porte déjà ce nom");
}

export async function createOrigin(churchId: string, input: OriginInput, userId: string) {
  await assertNameFree(churchId, input.name);
  const row = await prisma.bookshopOrigin.create({ data: { churchId, ...input }, select: originSelect });
  await logAudit({ userId, churchId, action: "CREATE", entityType: "BookshopOrigin", entityId: row.id, details: { after: input } });
  return serializeOrigin(row);
}

/** Modifier la part d'une origine ne change pas les réceptions passées (part figée). */
export async function updateOrigin(churchId: string, originId: string, input: OriginUpdate, userId: string) {
  const before = await prisma.bookshopOrigin.findFirst({ where: { id: originId, churchId }, select: originSelect });
  if (!before) throw new ApiError(404, "Origine introuvable");
  await assertNameFree(churchId, input.name, originId);
  const { archived, ...rest } = input;
  const row = await prisma.bookshopOrigin.update({
    where: { id: originId },
    data: { ...rest, ...(archived === undefined ? {} : { archivedAt: archived ? (before.archivedAt ?? new Date()) : null }) },
    select: originSelect,
  });
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopOrigin", entityId: originId, details: { before: serializeOrigin(before), after: input } });
  return serializeOrigin(row);
}

/** Origine utilisable pour une nouvelle écriture : de l'église et non archivée. */
export async function activeOrigin(churchId: string, originId: string) {
  const o = await prisma.bookshopOrigin.findFirst({ where: { id: originId, churchId }, select: originSelect });
  if (!o) throw new ApiError(400, "Origine introuvable");
  if (o.archivedAt) throw new ApiError(409, "Cette origine est archivée");
  return o;
}

// ─── Boutiques d'éditeurs ─────────────────────────────────────────────────────

const siteSelect = { id: true, publisher: true, url: true, engine: true, active: true } as const;

export async function publisherSiteChurchId(siteId: string): Promise<string | null> {
  const s = await prisma.bookshopPublisherSite.findUnique({ where: { id: siteId }, select: { churchId: true } });
  return s?.churchId ?? null;
}

export function listPublisherSites(churchId: string, { activeOnly = false } = {}) {
  return prisma.bookshopPublisherSite.findMany({ where: { churchId, ...(activeOnly ? { active: true } : {}) }, select: siteSelect, orderBy: { publisher: "asc" } });
}

async function assertPublisherFree(churchId: string, publisher: string | undefined, exceptId?: string) {
  if (!publisher) return;
  const other = await prisma.bookshopPublisherSite.findFirst({ where: { churchId, publisher, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
  if (other) throw new ApiError(409, "Cet éditeur a déjà une boutique");
}

export async function createPublisherSite(churchId: string, input: PublisherSiteInput, userId: string) {
  await assertPublisherFree(churchId, input.publisher);
  const row = await prisma.bookshopPublisherSite.create({ data: { churchId, ...input }, select: siteSelect });
  await logAudit({ userId, churchId, action: "CREATE", entityType: "BookshopPublisherSite", entityId: row.id, details: { after: input } });
  return row;
}

export async function updatePublisherSite(churchId: string, siteId: string, input: Partial<PublisherSiteInput>, userId: string) {
  const before = await prisma.bookshopPublisherSite.findFirst({ where: { id: siteId, churchId }, select: siteSelect });
  if (!before) throw new ApiError(404, "Boutique introuvable");
  await assertPublisherFree(churchId, input.publisher, siteId);
  const row = await prisma.bookshopPublisherSite.update({ where: { id: siteId }, data: input, select: siteSelect });
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopPublisherSite", entityId: siteId, details: { before, after: input } });
  return row;
}

export async function deletePublisherSite(churchId: string, siteId: string, userId: string) {
  const before = await prisma.bookshopPublisherSite.findFirst({ where: { id: siteId, churchId }, select: siteSelect });
  if (!before) throw new ApiError(404, "Boutique introuvable");
  await prisma.bookshopPublisherSite.delete({ where: { id: siteId } });
  await logAudit({ userId, churchId, action: "DELETE", entityType: "BookshopPublisherSite", entityId: siteId, details: { before } });
}
