import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { Prisma } from "@/generated/prisma/client";
import type { MediaImportItem, MediaImportTicket } from "@/generated/prisma/client";
import { deleteMediaFile, getQuarantineKey } from "@/modules/storage";

/**
 * Tickets d'import de photos (spec 095, ADR-0035) : jeton délégué `kmi_…` borné à un
 * événement médias, expirant, plafonné et révocable. Seule l'empreinte SHA-256 est stockée.
 * Le contrôle des droits de l'auteur est composé dans `src/app` (ce module n'importe pas `mcp`).
 */

export const IMPORT_TICKET_TTL_MS = 6 * 60 * 60 * 1000;
export const IMPORT_TICKET_MAX_FILES = 2000;
/** Script d'import servi en fichier statique (`public/outils/`), hors écrans connectés. */
export const IMPORT_PHOTOS_SCRIPT_PATH = "/outils/koinonia-import-photos.ps1";
/** Élément `RECEIVED` sans confirmation au-delà : « envoi non terminé ». */
const STALE_RECEIVED_MS = 60 * 60 * 1000;
/** Ticket épuisé sans activité depuis : considéré terminé. */
const IDLE_FINISHED_MS = 60 * 60 * 1000;
/** Éléments (noms, motifs) supprimés après la fin du ticket. */
const ITEM_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export const IMPORT_TOKEN_PATTERN = /^kmi_[A-Za-z0-9_-]{43}$/;
export const REJECT_UNFINISHED = "Envoi non terminé";

export type ImportTicketState = "ACTIVE" | "EXPIRED" | "EXHAUSTED" | "REVOKED";

export interface ImportItemCounts {
  received: number;
  processed: number;
  duplicates: number;
  rejected: number;
}

export function hashImportToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Clé de quarantaine d'un élément importé. */
export function importQuarantineKey(mediaEventId: string, itemId: string, ext: string): string {
  return getQuarantineKey(mediaEventId, `import-${itemId}`, ext);
}

/** Crée un ticket. Le jeton n'est rendu qu'ici, une seule fois ; seule son empreinte est stockée. */
export async function createImportTicket(input: {
  churchId: string;
  mediaEventId: string;
  createdById: string;
  mcpGrantId: string | null;
  maxFiles?: number;
  ttlMs?: number;
  now?: Date;
}): Promise<{ token: string; ticket: MediaImportTicket }> {
  const now = input.now ?? new Date();
  const token = `kmi_${randomBytes(32).toString("base64url")}`;
  const maxFiles = Math.min(Math.max(1, input.maxFiles ?? IMPORT_TICKET_MAX_FILES), IMPORT_TICKET_MAX_FILES);
  const ticket = await prisma.mediaImportTicket.create({
    data: {
      hash: hashImportToken(token),
      churchId: input.churchId,
      mediaEventId: input.mediaEventId,
      createdById: input.createdById,
      mcpGrantId: input.mcpGrantId,
      maxFiles,
      expiresAt: new Date(now.getTime() + (input.ttlMs ?? IMPORT_TICKET_TTL_MS)),
    },
  });
  return { token, ticket };
}

/** Ticket désigné par un jeton (forme vérifiée, puis recherche par empreinte). */
export async function findTicketByToken(token: string): Promise<MediaImportTicket | null> {
  if (!IMPORT_TOKEN_PATTERN.test(token)) return null;
  return prisma.mediaImportTicket.findUnique({ where: { hash: hashImportToken(token) } });
}

const EMPTY_COUNTS: ImportItemCounts = { received: 0, processed: 0, duplicates: 0, rejected: 0 };
const COUNT_KEY = {
  RECEIVED: "received",
  PROCESSED: "processed",
  DUPLICATE: "duplicates",
  REJECTED: "rejected",
} as const;

/** Compteurs par état des éléments de chaque ticket. */
export async function countTicketItems(ticketIds: string[]): Promise<Map<string, ImportItemCounts>> {
  const map = new Map<string, ImportItemCounts>(ticketIds.map((id) => [id, { ...EMPTY_COUNTS }]));
  if (ticketIds.length === 0) return map;
  const rows = await prisma.mediaImportItem.groupBy({
    by: ["ticketId", "status"],
    where: { ticketId: { in: ticketIds } },
    _count: { _all: true },
  });
  for (const row of rows) {
    const counts = map.get(row.ticketId);
    if (counts) counts[COUNT_KEY[row.status]] = row._count._all;
  }
  return map;
}

/** Quota consommé : éléments en cours ou traités (doublons et refus ne comptent pas). */
export function quotaUsed(counts: ImportItemCounts): number {
  return counts.received + counts.processed;
}

export function ticketState(
  ticket: Pick<MediaImportTicket, "revokedAt" | "expiresAt" | "maxFiles">,
  counts: ImportItemCounts,
  now: Date = new Date()
): ImportTicketState {
  if (ticket.revokedAt) return "REVOKED";
  if (ticket.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  if (quotaUsed(counts) >= ticket.maxFiles) return "EXHAUSTED";
  return "ACTIVE";
}

export async function touchImportTicket(ticketId: string, now: Date = new Date()): Promise<void> {
  await prisma.mediaImportTicket.update({ where: { id: ticketId }, data: { lastUsedAt: now } });
}

/** Une photo de même contenu existe-t-elle déjà dans l'événement ? */
async function eventHasPhoto(mediaEventId: string, contentHash: string): Promise<boolean> {
  const photo = await prisma.mediaPhoto.findFirst({ where: { mediaEventId, contentHash }, select: { id: true } });
  return photo !== null;
}

export type ReserveResult =
  | { status: "UPLOAD"; item: MediaImportItem }
  | { status: "DUPLICATE" }
  | { status: "EXHAUSTED" };

/**
 * Réserve un élément pour un fichier annoncé : doublon dans l'événement ⇒ `DUPLICATE` ; élément
 * déjà `RECEIVED` pour ce ticket ⇒ reprise (même élément) ; déjà traité ⇒ `DUPLICATE` ; sinon
 * place prise sous le quota, dans une transaction qui verrouille la ligne du ticket.
 */
export async function reserveImportItem(
  ticket: Pick<MediaImportTicket, "id" | "mediaEventId" | "maxFiles">,
  file: { filename: string; mimeType: string; ext: string; contentHash: string }
): Promise<ReserveResult> {
  const contentHash = file.contentHash.toLowerCase();
  const filename = file.filename.normalize("NFC").slice(0, 255);
  const fields = { filename, mimeType: file.mimeType, ext: file.ext };

  const existing = await prisma.mediaImportItem.findUnique({
    where: { ticketId_contentHash: { ticketId: ticket.id, contentHash } },
  });
  if (existing && (existing.status === "PROCESSED" || existing.status === "DUPLICATE")) {
    return { status: "DUPLICATE" };
  }

  if (await eventHasPhoto(ticket.mediaEventId, contentHash)) {
    await prisma.mediaImportItem.upsert({
      where: { ticketId_contentHash: { ticketId: ticket.id, contentHash } },
      create: { ticketId: ticket.id, contentHash, ...fields, status: "DUPLICATE" },
      update: { status: "DUPLICATE", reason: null },
    });
    return { status: "DUPLICATE" };
  }

  if (existing?.status === "RECEIVED") {
    const item = await prisma.mediaImportItem.update({ where: { id: existing.id }, data: fields });
    return { status: "UPLOAD", item };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM media_import_tickets WHERE id = ${ticket.id} FOR UPDATE`;
      const used = await tx.mediaImportItem.count({
        where: { ticketId: ticket.id, status: { in: ["RECEIVED", "PROCESSED"] } },
      });
      if (used >= ticket.maxFiles) return { status: "EXHAUSTED" as const };
      const item = existing
        ? await tx.mediaImportItem.update({
            where: { id: existing.id },
            data: { ...fields, status: "RECEIVED", reason: null },
          })
        : await tx.mediaImportItem.create({ data: { ticketId: ticket.id, contentHash, ...fields } });
      return { status: "UPLOAD" as const, item };
    });
  } catch (error) {
    // Deux envois simultanés du même fichier : l'autre a créé l'élément, on reprend le sien.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const item = await prisma.mediaImportItem.findUnique({
        where: { ticketId_contentHash: { ticketId: ticket.id, contentHash } },
      });
      if (item?.status === "RECEIVED") return { status: "UPLOAD", item };
      return { status: "DUPLICATE" };
    }
    throw error;
  }
}

/** Élément du ticket attendu en confirmation (`null` s'il est d'un autre ticket ou inconnu). */
export async function findTicketItem(ticketId: string, itemId: string): Promise<MediaImportItem | null> {
  const item = await prisma.mediaImportItem.findUnique({ where: { id: itemId } });
  return item && item.ticketId === ticketId ? item : null;
}

/** Une photo de même contenu est-elle déjà dans l'événement ? (exposé pour la confirmation) */
export function mediaEventHasPhoto(mediaEventId: string, contentHash: string): Promise<boolean> {
  return eventHasPhoto(mediaEventId, contentHash);
}

export async function completeImportItem(
  itemId: string,
  result: { photoId: string } | { duplicate: true } | { rejected: string }
): Promise<void> {
  const data =
    "photoId" in result
      ? { status: "PROCESSED" as const, photoId: result.photoId, reason: null }
      : "duplicate" in result
        ? { status: "DUPLICATE" as const, reason: null }
        : { status: "REJECTED" as const, reason: result.rejected.slice(0, 255) };
  await prisma.mediaImportItem.update({ where: { id: itemId }, data });
}

export async function getImportTicket(ticketId: string) {
  return prisma.mediaImportTicket.findUnique({
    where: { id: ticketId },
    include: { mediaEvent: { select: { id: true, name: true, date: true } } },
  });
}

/**
 * Révoque un ticket (idempotent : un ticket déjà révoqué garde sa première révocation).
 * Journalisé. Rend `true` si le ticket vient d'être révoqué.
 */
export async function revokeImportTicket(ticketId: string, byUserId: string, now: Date = new Date()): Promise<boolean> {
  const { count } = await prisma.mediaImportTicket.updateMany({
    where: { id: ticketId, revokedAt: null },
    data: { revokedAt: now, revokedById: byUserId },
  });
  if (count === 0) return false;
  const ticket = await prisma.mediaImportTicket.findUnique({
    where: { id: ticketId },
    select: { churchId: true, mediaEventId: true },
  });
  await logAudit({
    userId: byUserId,
    churchId: ticket?.churchId,
    action: "UPDATE",
    entityType: "MediaImportTicket",
    entityId: ticketId,
    details: { revoked: true, mediaEventId: ticket?.mediaEventId },
  });
  return true;
}

export interface ImportTicketView {
  id: string;
  author: { id: string; name: string | null };
  createdAt: Date;
  expiresAt: Date;
  maxFiles: number;
  received: number;
  processed: number;
  duplicates: number;
  rejected: number;
  state: ImportTicketState;
}

const ticketAuthor = { createdBy: { select: { id: true, name: true, displayName: true } } } as const;

function toView(
  t: MediaImportTicket & { createdBy: { id: string; name: string | null; displayName: string | null } },
  counts: ImportItemCounts,
  now: Date
): ImportTicketView {
  return {
    id: t.id,
    author: { id: t.createdBy.id, name: t.createdBy.displayName ?? t.createdBy.name },
    createdAt: t.createdAt,
    expiresAt: t.expiresAt,
    maxFiles: t.maxFiles,
    ...counts,
    state: ticketState(t, counts, now),
  };
}

/**
 * Tickets actifs (ni révoqués ni expirés, épuisés compris) d'un événement médias, les plus
 * récents d'abord ; `createdById` restreint aux tickets d'un auteur.
 */
export async function listEventImportTickets(
  mediaEventId: string,
  filter: { createdById?: string } = {},
  now: Date = new Date()
): Promise<ImportTicketView[]> {
  const tickets = await prisma.mediaImportTicket.findMany({
    where: {
      mediaEventId,
      revokedAt: null,
      expiresAt: { gt: now },
      ...(filter.createdById ? { createdById: filter.createdById } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: ticketAuthor,
  });
  const counts = await countTicketItems(tickets.map((t) => t.id));
  return tickets.map((t) => toView(t, counts.get(t.id) ?? { ...EMPTY_COUNTS }, now));
}

export interface ImportStatusTicket extends ImportTicketView {
  mediaEvent: { id: string; name: string; date: Date };
  rejections: { filename: string; reason: string | null; at: Date }[];
}

/**
 * État des imports d'une église, par ticket ou par événement (les 20 tickets les plus récents
 * de l'événement) : compteurs, état et 20 derniers refus avec motif. Jamais le jeton.
 */
export async function importStatus(
  query: { churchId: string; ticketId?: string; mediaEventId?: string },
  now: Date = new Date()
): Promise<ImportStatusTicket[]> {
  const tickets = await prisma.mediaImportTicket.findMany({
    where: {
      churchId: query.churchId,
      ...(query.ticketId ? { id: query.ticketId } : {}),
      ...(query.mediaEventId ? { mediaEventId: query.mediaEventId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { ...ticketAuthor, mediaEvent: { select: { id: true, name: true, date: true } } },
  });
  const counts = await countTicketItems(tickets.map((t) => t.id));
  return Promise.all(
    tickets.map(async (t) => {
      const rejections = await prisma.mediaImportItem.findMany({
        where: { ticketId: t.id, status: "REJECTED" },
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: { filename: true, reason: true, updatedAt: true },
      });
      return {
        ...toView(t, counts.get(t.id) ?? { ...EMPTY_COUNTS }, now),
        mediaEvent: t.mediaEvent,
        rejections: rejections.map((r) => ({ filename: r.filename, reason: r.reason, at: r.updatedAt })),
      };
    })
  );
}

/**
 * Tâche cron (toutes les heures) :
 *  - éléments `RECEIVED` sans confirmation depuis 1 h ⇒ `REJECTED` (« envoi non terminé »),
 *    quarantaine supprimée ;
 *  - tickets terminés (révoqués, expirés, ou épuisés sans activité depuis 1 h) non résumés ⇒
 *    une ligne d'historique (qui, quel événement, combien), puis `summarizedAt` ;
 *  - éléments des tickets terminés depuis plus de 30 jours supprimés (les photos restent).
 */
export async function runMediaImportMaintenance(now: Date = new Date()): Promise<{
  staleItems: number;
  summarized: number;
  purgedItems: number;
}> {
  const staleCutoff = new Date(now.getTime() - STALE_RECEIVED_MS);
  const stale = await prisma.mediaImportItem.findMany({
    where: { status: "RECEIVED", updatedAt: { lt: staleCutoff } },
    select: { id: true, ext: true, ticket: { select: { mediaEventId: true } } },
    take: 1000,
  });
  for (const item of stale) {
    const { count } = await prisma.mediaImportItem.updateMany({
      where: { id: item.id, status: "RECEIVED" },
      data: { status: "REJECTED", reason: REJECT_UNFINISHED },
    });
    if (count > 0) {
      await deleteMediaFile(importQuarantineKey(item.ticket.mediaEventId, item.id, item.ext)).catch(() => {});
    }
  }

  const idleCutoff = new Date(now.getTime() - IDLE_FINISHED_MS);
  const candidates = await prisma.mediaImportTicket.findMany({
    where: {
      summarizedAt: null,
      OR: [{ revokedAt: { not: null } }, { expiresAt: { lte: now } }, { lastUsedAt: { lt: idleCutoff } }],
    },
    orderBy: { expiresAt: "asc" },
    take: 200,
  });
  const counts = await countTicketItems(candidates.map((t) => t.id));
  let summarized = 0;
  for (const ticket of candidates) {
    const c = counts.get(ticket.id) ?? { ...EMPTY_COUNTS };
    if (ticketState(ticket, c, now) === "ACTIVE") continue; // simplement inactif, pas terminé
    const { count } = await prisma.mediaImportTicket.updateMany({
      where: { id: ticket.id, summarizedAt: null },
      data: { summarizedAt: now },
    });
    if (count === 0) continue;
    summarized++;
    // L'union d'actions de l'historique n'a pas « IMPORT » : création de photos, détaillée.
    await logAudit({
      userId: ticket.createdById,
      churchId: ticket.churchId,
      action: "CREATE",
      entityType: "MediaEvent",
      entityId: ticket.mediaEventId,
      details: {
        kind: "photo-import",
        ticketId: ticket.id,
        processed: c.processed,
        duplicates: c.duplicates,
        rejected: c.rejected + c.received,
      },
    });
  }

  const retentionCutoff = new Date(now.getTime() - ITEM_RETENTION_MS);
  const { count: purgedItems } = await prisma.mediaImportItem.deleteMany({
    where: {
      ticket: { OR: [{ expiresAt: { lt: retentionCutoff } }, { revokedAt: { lt: retentionCutoff } }] },
    },
  });

  return { staleItems: stale.length, summarized, purgedItems };
}
