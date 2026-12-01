import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { Prisma } from "@/generated/prisma/client";
import type { MediaExportItem, MediaExportItemStatus, MediaExportTicket } from "@/generated/prisma/client";

/**
 * Tickets d'export de photos (spec 096, ADR-0035) : jeton délégué `kme_…` borné à un événement
 * médias, expirant, plafonné et révocable. Seule l'empreinte SHA-256 est stockée. Symétrique de
 * l'import (spec 095), dans des tables distinctes : un jeton d'un sens n'est jamais trouvé par
 * l'autre. Le contrôle des droits de l'auteur est composé dans `src/app`.
 */

export const EXPORT_TICKET_TTL_MS = 6 * 60 * 60 * 1000;
export const EXPORT_TICKET_MAX_FILES = 2000;
/** Photos par page de `list`. */
export const EXPORT_LIST_PAGE = 200;
/** Script d'export servi en fichier statique (`public/outils/`), hors écrans connectés. */
export const EXPORT_PHOTOS_SCRIPT_PATH = "/outils/koinonia-export-photos.ps1";
/** Ticket épuisé sans activité depuis : considéré terminé. */
const IDLE_FINISHED_MS = 60 * 60 * 1000;
/** Éléments (noms, motifs) supprimés après la fin du ticket. */
const ITEM_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export const EXPORT_TOKEN_PATTERN = /^kme_[A-Za-z0-9_-]{43}$/;

export type ExportTicketState = "ACTIVE" | "EXPIRED" | "EXHAUSTED" | "REVOKED";

export interface ExportItemCounts {
  /** Photos distinctes servies (quota consommé). */
  served: number;
  written: number;
  present: number;
  errors: number;
}

export function hashExportToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Nom proposé pour une photo servie : l'original stocké est ré-encodé en JPEG à l'envoi, donc
 * l'extension devient `.jpg` si elle en diffère (`.jpeg`/`.jpg` gardées telles quelles).
 */
export function exportFilename(filename: string): string {
  const name = filename.normalize("NFC");
  if (/\.(jpe?g)$/i.test(name)) return name.slice(0, 255);
  const base = name.replace(/\.[^./\\]{1,10}$/, "");
  return `${base.slice(0, 251)}.jpg`;
}

/** Crée un ticket. Le jeton n'est rendu qu'ici, une seule fois ; seule son empreinte est stockée. */
export async function createExportTicket(input: {
  churchId: string;
  mediaEventId: string;
  createdById: string;
  mcpGrantId: string | null;
  maxFiles?: number;
  ttlMs?: number;
  now?: Date;
}): Promise<{ token: string; ticket: MediaExportTicket }> {
  const now = input.now ?? new Date();
  const token = `kme_${randomBytes(32).toString("base64url")}`;
  const maxFiles = Math.min(Math.max(1, input.maxFiles ?? EXPORT_TICKET_MAX_FILES), EXPORT_TICKET_MAX_FILES);
  const ticket = await prisma.mediaExportTicket.create({
    data: {
      hash: hashExportToken(token),
      churchId: input.churchId,
      mediaEventId: input.mediaEventId,
      createdById: input.createdById,
      mcpGrantId: input.mcpGrantId,
      maxFiles,
      expiresAt: new Date(now.getTime() + (input.ttlMs ?? EXPORT_TICKET_TTL_MS)),
    },
  });
  return { token, ticket };
}

/** Ticket désigné par un jeton `kme_` (forme vérifiée, puis recherche par empreinte). */
export async function findExportTicketByToken(token: string): Promise<MediaExportTicket | null> {
  if (!EXPORT_TOKEN_PATTERN.test(token)) return null;
  return prisma.mediaExportTicket.findUnique({ where: { hash: hashExportToken(token) } });
}

const EMPTY_COUNTS: ExportItemCounts = { served: 0, written: 0, present: 0, errors: 0 };
const COUNT_KEY: Record<MediaExportItemStatus, keyof ExportItemCounts | null> = {
  SIGNED: null,
  WRITTEN: "written",
  PRESENT: "present",
  ERROR: "errors",
};

/** Compteurs des éléments de chaque ticket : servies (toutes), écrites, déjà présentes, erreurs. */
export async function countExportItems(ticketIds: string[]): Promise<Map<string, ExportItemCounts>> {
  const map = new Map<string, ExportItemCounts>(ticketIds.map((id) => [id, { ...EMPTY_COUNTS }]));
  if (ticketIds.length === 0) return map;
  const rows = await prisma.mediaExportItem.groupBy({
    by: ["ticketId", "status"],
    where: { ticketId: { in: ticketIds } },
    _count: { _all: true },
  });
  for (const row of rows) {
    const counts = map.get(row.ticketId);
    if (!counts) continue;
    counts.served += row._count._all;
    const key = COUNT_KEY[row.status];
    if (key) counts[key] = row._count._all;
  }
  return map;
}

export function exportTicketState(
  ticket: Pick<MediaExportTicket, "revokedAt" | "expiresAt" | "maxFiles">,
  counts: Pick<ExportItemCounts, "served">,
  now: Date = new Date()
): ExportTicketState {
  if (ticket.revokedAt) return "REVOKED";
  if (ticket.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  if (counts.served >= ticket.maxFiles) return "EXHAUSTED";
  return "ACTIVE";
}

export async function touchExportTicket(ticketId: string, now: Date = new Date()): Promise<void> {
  await prisma.mediaExportTicket.update({ where: { id: ticketId }, data: { lastUsedAt: now } });
}

// ─── Photos exportables ──────────────────────────────────────────────────────

/** Photos validées d'un événement : nombre et taille cumulée déclarée (octets). */
export async function exportablePhotos(mediaEventId: string): Promise<{ count: number; bytes: number }> {
  const agg = await prisma.mediaPhoto.aggregate({
    where: { mediaEventId, status: "APPROVED" },
    _count: { _all: true },
    _sum: { size: true },
  });
  return { count: agg._count._all, bytes: agg._sum.size ?? 0 };
}

function encodeCursor(uploadedAt: Date, id: string): string {
  return Buffer.from(`${uploadedAt.toISOString()}|${id}`).toString("base64url");
}

function decodeCursor(cursor: string): { uploadedAt: Date; id: string } | null {
  const raw = Buffer.from(cursor, "base64url").toString("utf8");
  const sep = raw.indexOf("|");
  if (sep <= 0) return null;
  const uploadedAt = new Date(raw.slice(0, sep));
  const id = raw.slice(sep + 1);
  if (Number.isNaN(uploadedAt.getTime()) || !id) return null;
  return { uploadedAt, id };
}

export interface ExportListPage {
  photos: { photoId: string; filename: string; size: number }[];
  nextCursor?: string;
  total: number;
}

/**
 * Page de photos validées d'un événement, triées par `uploadedAt, id` (curseur opaque).
 * Curseur illisible : `null` (l'appelant répond 400).
 */
export async function listExportPhotos(
  mediaEventId: string,
  cursor?: string,
  take: number = EXPORT_LIST_PAGE
): Promise<ExportListPage | null> {
  const after = cursor ? decodeCursor(cursor) : undefined;
  if (after === null) return null;
  const base = { mediaEventId, status: "APPROVED" as const };
  const [rows, total] = await Promise.all([
    prisma.mediaPhoto.findMany({
      where: after
        ? {
            ...base,
            OR: [{ uploadedAt: { gt: after.uploadedAt } }, { uploadedAt: after.uploadedAt, id: { gt: after.id } }],
          }
        : base,
      orderBy: [{ uploadedAt: "asc" }, { id: "asc" }],
      take: take + 1,
      select: { id: true, filename: true, size: true, uploadedAt: true },
    }),
    prisma.mediaPhoto.count({ where: base }),
  ]);
  const page = rows.slice(0, take);
  const last = page[page.length - 1];
  return {
    photos: page.map((p) => ({ photoId: p.id, filename: exportFilename(p.filename), size: p.size })),
    ...(rows.length > take && last ? { nextCursor: encodeCursor(last.uploadedAt, last.id) } : {}),
    total,
  };
}

/** Photo de l'événement **validée à l'instant** (sinon `null` : « Photo indisponible »). */
export function findExportablePhoto(mediaEventId: string, photoId: string) {
  return prisma.mediaPhoto.findFirst({
    where: { id: photoId, mediaEventId, status: "APPROVED" },
    select: { id: true, filename: true, originalKey: true },
  });
}

// ─── Éléments servis ─────────────────────────────────────────────────────────

export type ReserveExportResult = { status: "OK"; item: MediaExportItem } | { status: "EXHAUSTED" };

/**
 * Réserve l'élément d'une photo servie. Déjà servie par ce ticket ⇒ même élément (reprise, le
 * quota n'est pas consommé). Sinon place prise sous le quota (photos distinctes), dans une
 * transaction qui verrouille la ligne du ticket.
 */
export async function reserveExportItem(
  ticket: Pick<MediaExportTicket, "id" | "maxFiles">,
  photo: { id: string; filename: string }
): Promise<ReserveExportResult> {
  const where = { ticketId_photoId: { ticketId: ticket.id, photoId: photo.id } };
  const existing = await prisma.mediaExportItem.findUnique({ where });
  if (existing) return { status: "OK", item: existing };

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM media_export_tickets WHERE id = ${ticket.id} FOR UPDATE`;
      const used = await tx.mediaExportItem.count({ where: { ticketId: ticket.id } });
      if (used >= ticket.maxFiles) return { status: "EXHAUSTED" as const };
      const item = await tx.mediaExportItem.create({
        data: { ticketId: ticket.id, photoId: photo.id, filename: exportFilename(photo.filename) },
      });
      return { status: "OK" as const, item };
    });
  } catch (error) {
    // Deux demandes simultanées pour la même photo : l'autre a créé l'élément, on le reprend.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const item = await prisma.mediaExportItem.findUnique({ where });
      if (item) return { status: "OK", item };
    }
    throw error;
  }
}

/**
 * Résultat rapporté par le script pour une photo de **ce** ticket. `false` si l'élément n'existe
 * pas pour ce ticket (photo jamais servie, ou servie par un autre ticket).
 */
export async function markExportItem(
  ticketId: string,
  photoId: string,
  result: { status: "WRITTEN" | "PRESENT" | "ERROR"; reason?: string | null }
): Promise<boolean> {
  const { count } = await prisma.mediaExportItem.updateMany({
    where: { ticketId, photoId },
    data: {
      status: result.status,
      reason: result.status === "ERROR" ? (result.reason ?? "").slice(0, 255) || null : null,
    },
  });
  return count > 0;
}

// ─── Gestion ─────────────────────────────────────────────────────────────────

export async function getExportTicket(ticketId: string) {
  return prisma.mediaExportTicket.findUnique({
    where: { id: ticketId },
    include: { mediaEvent: { select: { id: true, name: true, date: true } } },
  });
}

/**
 * Révoque un ticket (idempotent : un ticket déjà révoqué garde sa première révocation).
 * Journalisé. Rend `true` si le ticket vient d'être révoqué.
 */
export async function revokeExportTicket(ticketId: string, byUserId: string, now: Date = new Date()): Promise<boolean> {
  const { count } = await prisma.mediaExportTicket.updateMany({
    where: { id: ticketId, revokedAt: null },
    data: { revokedAt: now, revokedById: byUserId },
  });
  if (count === 0) return false;
  const ticket = await prisma.mediaExportTicket.findUnique({
    where: { id: ticketId },
    select: { churchId: true, mediaEventId: true },
  });
  await logAudit({
    userId: byUserId,
    churchId: ticket?.churchId,
    action: "UPDATE",
    entityType: "MediaExportTicket",
    entityId: ticketId,
    details: { revoked: true, mediaEventId: ticket?.mediaEventId },
  });
  return true;
}

export interface ExportTicketView extends ExportItemCounts {
  id: string;
  author: { id: string; name: string | null };
  createdAt: Date;
  expiresAt: Date;
  maxFiles: number;
  state: ExportTicketState;
}

const ticketAuthor = { createdBy: { select: { id: true, name: true, displayName: true } } } as const;

function toView(
  t: MediaExportTicket & { createdBy: { id: string; name: string | null; displayName: string | null } },
  counts: ExportItemCounts,
  now: Date
): ExportTicketView {
  return {
    id: t.id,
    author: { id: t.createdBy.id, name: t.createdBy.displayName ?? t.createdBy.name },
    createdAt: t.createdAt,
    expiresAt: t.expiresAt,
    maxFiles: t.maxFiles,
    ...counts,
    state: exportTicketState(t, counts, now),
  };
}

/**
 * Tickets d'export actifs (ni révoqués ni expirés, épuisés compris) d'un événement médias, les
 * plus récents d'abord ; `createdById` restreint aux tickets d'un auteur.
 */
export async function listEventExportTickets(
  mediaEventId: string,
  filter: { createdById?: string } = {},
  now: Date = new Date()
): Promise<ExportTicketView[]> {
  const tickets = await prisma.mediaExportTicket.findMany({
    where: {
      mediaEventId,
      revokedAt: null,
      expiresAt: { gt: now },
      ...(filter.createdById ? { createdById: filter.createdById } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: ticketAuthor,
  });
  const counts = await countExportItems(tickets.map((t) => t.id));
  return tickets.map((t) => toView(t, counts.get(t.id) ?? { ...EMPTY_COUNTS }, now));
}

export interface ExportStatusTicket extends ExportTicketView {
  mediaEvent: { id: string; name: string; date: Date };
}

/**
 * État des exports d'une église, par ticket ou par événement (les 20 tickets les plus récents) :
 * compteurs et état ; `createdById` restreint aux tickets d'un auteur. Jamais le jeton ni un nom
 * de fichier.
 */
export async function exportStatus(
  query: { churchId: string; ticketId?: string; mediaEventId?: string; createdById?: string },
  now: Date = new Date()
): Promise<ExportStatusTicket[]> {
  const tickets = await prisma.mediaExportTicket.findMany({
    where: {
      churchId: query.churchId,
      ...(query.createdById ? { createdById: query.createdById } : {}),
      ...(query.ticketId ? { id: query.ticketId } : {}),
      ...(query.mediaEventId ? { mediaEventId: query.mediaEventId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { ...ticketAuthor, mediaEvent: { select: { id: true, name: true, date: true } } },
  });
  const counts = await countExportItems(tickets.map((t) => t.id));
  return tickets.map((t) => ({
    ...toView(t, counts.get(t.id) ?? { ...EMPTY_COUNTS }, now),
    mediaEvent: t.mediaEvent,
  }));
}

/**
 * Tâche cron (toutes les heures, avec celle de l'import) :
 *  - tickets terminés (révoqués, expirés, ou épuisés sans activité depuis 1 h) non résumés ⇒
 *    une ligne d'historique (qui, quel événement, combien), puis `summarizedAt` ;
 *  - éléments des tickets terminés depuis plus de 30 jours supprimés.
 */
export async function runMediaExportMaintenance(now: Date = new Date()): Promise<{
  summarized: number;
  purgedItems: number;
}> {
  const idleCutoff = new Date(now.getTime() - IDLE_FINISHED_MS);
  const candidates = await prisma.mediaExportTicket.findMany({
    where: {
      summarizedAt: null,
      OR: [{ revokedAt: { not: null } }, { expiresAt: { lte: now } }, { lastUsedAt: { lt: idleCutoff } }],
    },
    orderBy: { expiresAt: "asc" },
    take: 200,
  });
  const counts = await countExportItems(candidates.map((t) => t.id));
  let summarized = 0;
  for (const ticket of candidates) {
    const c = counts.get(ticket.id) ?? { ...EMPTY_COUNTS };
    if (exportTicketState(ticket, c, now) === "ACTIVE") continue; // simplement inactif, pas terminé
    const { count } = await prisma.mediaExportTicket.updateMany({
      where: { id: ticket.id, summarizedAt: null },
      data: { summarizedAt: now },
    });
    if (count === 0) continue;
    summarized++;
    // L'union d'actions de l'historique n'a pas « EXPORT » : même forme que le bilan d'import.
    await logAudit({
      userId: ticket.createdById,
      churchId: ticket.churchId,
      action: "CREATE",
      entityType: "MediaEvent",
      entityId: ticket.mediaEventId,
      details: {
        kind: "photo-export",
        ticketId: ticket.id,
        served: c.served,
        written: c.written,
        present: c.present,
        errors: c.errors,
      },
    });
  }

  const retentionCutoff = new Date(now.getTime() - ITEM_RETENTION_MS);
  const { count: purgedItems } = await prisma.mediaExportItem.deleteMany({
    where: {
      ticket: { OR: [{ expiresAt: { lt: retentionCutoff } }, { revokedAt: { lt: retentionCutoff } }] },
    },
  });

  return { summarized, purgedItems };
}
