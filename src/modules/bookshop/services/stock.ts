/**
 * Stock de la librairie (spec 097, lot 1). Le stock **se constate** : par livre et par origine,
 * Σ réceptions + Σ ajustements appliqués − Σ ventes (avoirs déduits). Rien n'est stocké ;
 * une erreur se corrige par un ajustement, jamais en réécrivant une réception.
 */
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { bookFullTitle, type AdjustmentInput, type AdjustmentReview, type InventoryInput, type ReceiptBatchInput, type ReceiptBatchUpdate, type ReceiptInput } from "../schemas";
import { activeOrigin } from "./settings";

export interface StockActor {
  id: string;
  /** Capacité `manage` : ses ajustements s'appliquent d'office. */
  manage: boolean;
}

type Db = Pick<typeof prisma, "bookshopReceipt" | "bookshopAdjustment" | "bookshopSaleAllocation">;

const key = (bookId: string, originId: string) => `${bookId}:${originId}`;

/** Quantités en stock par `livre:origine`. */
export async function stockLevels(churchId: string, bookIds?: string[], db: Db = prisma): Promise<Map<string, number>> {
  const scope = { churchId, ...(bookIds ? { bookId: { in: bookIds } } : {}) };
  const [receipts, adjustments, sold] = await Promise.all([
    db.bookshopReceipt.groupBy({ by: ["bookId", "originId"], where: scope, _sum: { quantity: true } }),
    db.bookshopAdjustment.groupBy({ by: ["bookId", "originId"], where: { ...scope, status: "APPLIED" }, _sum: { delta: true } }),
    // Ventes (positives) et avoirs (négatifs).
    db.bookshopSaleAllocation.groupBy({ by: ["bookId", "originId"], where: scope, _sum: { quantity: true } }),
  ]);
  const levels = new Map<string, number>();
  for (const r of receipts) levels.set(key(r.bookId, r.originId), (levels.get(key(r.bookId, r.originId)) ?? 0) + (r._sum.quantity ?? 0));
  for (const a of adjustments) levels.set(key(a.bookId, a.originId), (levels.get(key(a.bookId, a.originId)) ?? 0) + (a._sum.delta ?? 0));
  for (const v of sold ?? []) levels.set(key(v.bookId, v.originId), (levels.get(key(v.bookId, v.originId)) ?? 0) - (v._sum.quantity ?? 0));
  return levels;
}

/** Vue du stock : par livre, détail par origine, repère « stock faible » ; packs par composants. */
export async function stockOverview(churchId: string, filters: { q?: string; low?: boolean } = {}) {
  const q = filters.q?.trim();
  const [books, origins, levels] = await Promise.all([
    prisma.bookshopBook.findMany({
      where: { churchId, ...(q ? { OR: [{ title: { contains: q } }, { series: { contains: q } }, { author: { contains: q } }, { code: { contains: q.replace(/[\s-]/g, "").toUpperCase() } }] } : {}) },
      select: { id: true, code: true, title: true, series: true, volume: true, author: true, minStock: true, isPack: true, active: true, packItems: { select: { bookId: true, quantity: true } } },
      orderBy: [{ title: "asc" }, { volume: "asc" }],
      take: 2000,
    }),
    prisma.bookshopOrigin.findMany({ where: { churchId }, select: { id: true, name: true }, orderBy: [{ priority: "asc" }, { name: "asc" }] }),
    stockLevels(churchId),
  ]);
  const totalOf = (bookId: string) => origins.reduce((sum, o) => sum + (levels.get(key(bookId, o.id)) ?? 0), 0);
  const rows = books.map((b) => {
    const byOrigin = origins.map((o) => ({ originId: o.id, name: o.name, quantity: levels.get(key(b.id, o.id)) ?? 0 })).filter((o) => o.quantity !== 0);
    const total = b.isPack
      ? b.packItems.length
        ? Math.min(...b.packItems.map((i) => Math.floor(totalOf(i.bookId) / i.quantity)))
        : 0
      : totalOf(b.id);
    return { bookId: b.id, code: b.code, title: b.title, series: b.series, volume: b.volume, author: b.author, isPack: b.isPack, active: b.active, minStock: b.minStock, total, low: b.active && total <= b.minStock, byOrigin };
  });
  return filters.low ? rows.filter((r) => r.low) : rows;
}

async function stockableBook(churchId: string, bookId: string) {
  const book = await prisma.bookshopBook.findFirst({ where: { id: bookId, churchId }, select: { id: true, title: true, isPack: true } });
  if (!book) throw new ApiError(400, "Livre introuvable dans le catalogue");
  if (book.isPack) throw new ApiError(400, "Un pack n'a pas de stock propre : réceptionnez ses livres");
  return book;
}

// ─── Réceptions ───────────────────────────────────────────────────────────────

const receiptSelect = {
  id: true,
  date: true,
  quantity: true,
  unitCost: true,
  reversePct: true,
  note: true,
  createdAt: true,
  book: { select: { id: true, title: true, volume: true, code: true } },
  origin: { select: { id: true, name: true } },
  batch: { select: { id: true, label: true } },
  createdBy: { select: { name: true } },
} as const;

type ReceiptRow = Prisma.BookshopReceiptGetPayload<{ select: typeof receiptSelect }>;
const serializeReceipt = (r: ReceiptRow) => ({
  id: r.id,
  date: r.date.toISOString().slice(0, 10),
  quantity: r.quantity,
  unitCost: r.unitCost === null ? null : Number(r.unitCost),
  reversePct: Number(r.reversePct),
  note: r.note,
  createdAt: r.createdAt.toISOString(),
  book: { id: r.book.id, code: r.book.code, title: bookFullTitle(r.book) },
  origin: r.origin,
  batch: r.batch,
  createdBy: r.createdBy?.name ?? null,
});

export async function listReceipts(churchId: string, { bookId, take = 200 }: { bookId?: string; take?: number } = {}) {
  const rows = await prisma.bookshopReceipt.findMany({ where: { churchId, ...(bookId ? { bookId } : {}) }, select: receiptSelect, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take });
  return rows.map(serializeReceipt);
}

/** Réception : la part due à l'origine est figée au moment de la réception. */
export async function createReceipt(churchId: string, input: ReceiptInput, actor: StockActor) {
  await stockableBook(churchId, input.bookId);
  const origin = await activeOrigin(churchId, input.originId);
  const row = await prisma.bookshopReceipt.create({
    data: {
      churchId,
      bookId: input.bookId,
      originId: input.originId,
      date: new Date(`${input.date}T00:00:00Z`),
      quantity: input.quantity,
      unitCost: input.unitCost,
      reversePct: origin.reversePct as Prisma.Decimal,
      note: input.note,
      createdById: actor.id,
    },
    select: receiptSelect,
  });
  await logAudit({ userId: actor.id, churchId, action: "CREATE", entityType: "BookshopReceipt", entityId: row.id, details: { after: input } });
  return serializeReceipt(row);
}

// ─── Lots de réception (lot 8c) ───────────────────────────────────────────────

const batchSelect = {
  id: true,
  date: true,
  label: true,
  externalRef: true,
  externalUrl: true,
  note: true,
  createdAt: true,
  origin: { select: { id: true, name: true } },
  createdBy: { select: { name: true } },
  receipts: { select: { id: true, quantity: true, unitCost: true, reversePct: true, book: { select: { id: true, title: true, volume: true, code: true } } }, orderBy: { createdAt: "asc" } },
} as const;

type BatchRow = Prisma.BookshopReceiptBatchGetPayload<{ select: typeof batchSelect }>;
const serializeBatch = (b: BatchRow) => ({
  id: b.id,
  date: b.date.toISOString().slice(0, 10),
  label: b.label,
  externalRef: b.externalRef,
  externalUrl: b.externalUrl,
  note: b.note,
  createdAt: b.createdAt.toISOString(),
  origin: b.origin,
  createdBy: b.createdBy?.name ?? null,
  quantity: b.receipts.reduce((a, r) => a + r.quantity, 0),
  lines: b.receipts.map((r) => ({ id: r.id, book: { id: r.book.id, code: r.book.code, title: bookFullTitle(r.book) }, quantity: r.quantity, unitCost: r.unitCost === null ? null : Number(r.unitCost), reversePct: Number(r.reversePct) })),
});
export type BookshopReceiptBatchView = ReturnType<typeof serializeBatch>;

export async function receiptBatchChurchId(id: string): Promise<string | null> {
  const b = await prisma.bookshopReceiptBatch.findUnique({ where: { id }, select: { churchId: true } });
  return b?.churchId ?? null;
}

export async function listReceiptBatches(churchId: string, { take = 200 }: { take?: number } = {}) {
  const rows = await prisma.bookshopReceiptBatch.findMany({ where: { churchId }, select: batchSelect, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take });
  return rows.map(serializeBatch);
}

/** Réceptions à l'unité ou au scanner, hors de tout lot. */
export async function listLooseReceipts(churchId: string, { take = 200 }: { take?: number } = {}) {
  const rows = await prisma.bookshopReceipt.findMany({ where: { churchId, batchId: null }, select: receiptSelect, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take });
  return rows.map(serializeReceipt);
}

/** Lot de réapprovisionnement : ses réceptions sont créées ensemble, part due figée par réception. */
export async function createReceiptBatch(churchId: string, input: ReceiptBatchInput, actor: StockActor) {
  const origin = await activeOrigin(churchId, input.originId);
  for (const l of input.lines) await stockableBook(churchId, l.bookId);
  const date = new Date(`${input.date}T00:00:00Z`);
  const row = await prisma.$transaction(async (tx) => {
    const batch = await tx.bookshopReceiptBatch.create({
      data: { churchId, originId: input.originId, date, label: input.label, externalRef: input.externalRef, externalUrl: input.externalUrl, note: input.note, createdById: actor.id },
      select: { id: true },
    });
    await tx.bookshopReceipt.createMany({
      data: input.lines.map((l) => ({
        churchId,
        bookId: l.bookId,
        originId: input.originId,
        date,
        quantity: l.quantity,
        unitCost: l.unitCost,
        reversePct: origin.reversePct as Prisma.Decimal,
        batchId: batch.id,
        createdById: actor.id,
      })),
    });
    return tx.bookshopReceiptBatch.findUniqueOrThrow({ where: { id: batch.id }, select: batchSelect });
  });
  await logAudit({ userId: actor.id, churchId, action: "CREATE", entityType: "BookshopReceiptBatch", entityId: row.id, details: { after: input } });
  return serializeBatch(row);
}

export async function updateReceiptBatch(churchId: string, id: string, input: ReceiptBatchUpdate, actor: StockActor) {
  const before = await prisma.bookshopReceiptBatch.findFirst({ where: { id, churchId }, select: { label: true, externalRef: true, externalUrl: true, note: true } });
  if (!before) throw new ApiError(404, "Lot introuvable");
  const row = await prisma.bookshopReceiptBatch.update({ where: { id }, data: input, select: batchSelect });
  await logAudit({ userId: actor.id, churchId, action: "UPDATE", entityType: "BookshopReceiptBatch", entityId: id, details: { before, after: input } });
  return serializeBatch(row);
}

// ─── Ajustements ──────────────────────────────────────────────────────────────

const adjustmentSelect = {
  id: true,
  delta: true,
  reason: true,
  note: true,
  status: true,
  createdAt: true,
  reviewedAt: true,
  reviewNote: true,
  book: { select: { id: true, title: true, volume: true, code: true } },
  origin: { select: { id: true, name: true } },
  declaredBy: { select: { name: true } },
  reviewedBy: { select: { name: true } },
} as const;

type AdjustmentRow = Prisma.BookshopAdjustmentGetPayload<{ select: typeof adjustmentSelect }>;
const serializeAdjustment = (a: AdjustmentRow) => ({
  id: a.id,
  delta: a.delta,
  reason: a.reason,
  note: a.note,
  status: a.status,
  createdAt: a.createdAt.toISOString(),
  reviewedAt: a.reviewedAt?.toISOString() ?? null,
  reviewNote: a.reviewNote,
  book: { id: a.book.id, code: a.book.code, title: bookFullTitle(a.book) },
  origin: a.origin,
  declaredBy: a.declaredBy?.name ?? null,
  reviewedBy: a.reviewedBy?.name ?? null,
});

export async function adjustmentChurchId(adjustmentId: string): Promise<string | null> {
  const a = await prisma.bookshopAdjustment.findUnique({ where: { id: adjustmentId }, select: { churchId: true } });
  return a?.churchId ?? null;
}

export async function listAdjustments(churchId: string, { status, take = 200 }: { status?: "PENDING" | "APPLIED" | "REJECTED"; take?: number } = {}) {
  const rows = await prisma.bookshopAdjustment.findMany({ where: { churchId, ...(status ? { status } : {}) }, select: adjustmentSelect, orderBy: { createdAt: "desc" }, take });
  return rows.map(serializeAdjustment);
}

/**
 * Applique des écarts sous verrou des livres concernés : aucun stock (livre, origine) ne peut
 * devenir négatif. Renvoie les quantités avant application.
 */
async function assertNotNegative(tx: Prisma.TransactionClient, churchId: string, changes: { bookId: string; originId: string; delta: number }[]) {
  const bookIds = [...new Set(changes.map((c) => c.bookId))].sort((x, y) => x.localeCompare(y));
  for (const id of bookIds) await tx.$queryRaw`SELECT id FROM bookshop_books WHERE id = ${id} FOR UPDATE`;
  const levels = await stockLevels(churchId, bookIds, tx);
  const totals = new Map<string, number>();
  for (const c of changes) totals.set(key(c.bookId, c.originId), (totals.get(key(c.bookId, c.originId)) ?? levels.get(key(c.bookId, c.originId)) ?? 0) + c.delta);
  for (const qty of totals.values()) if (qty < 0) throw new ApiError(409, `Stock insuffisant pour retirer ces exemplaires (il en resterait ${qty})`);
}

async function adjustmentOrigin(churchId: string, originId: string) {
  const o = await prisma.bookshopOrigin.findFirst({ where: { id: originId, churchId }, select: { id: true } });
  if (!o) throw new ApiError(400, "Origine introuvable");
}

/** Déclaration : appliquée d'office pour `manage`, sinon en attente de relecture. */
export async function declareAdjustment(churchId: string, input: AdjustmentInput, actor: StockActor) {
  await stockableBook(churchId, input.bookId);
  await adjustmentOrigin(churchId, input.originId);
  const status = actor.manage ? "APPLIED" : "PENDING";
  const row = await prisma.$transaction(async (tx) => {
    if (status === "APPLIED") await assertNotNegative(tx, churchId, [input]);
    return tx.bookshopAdjustment.create({
      data: { churchId, ...input, status, declaredById: actor.id, ...(status === "APPLIED" ? { reviewedById: actor.id, reviewedAt: new Date() } : {}) },
      select: adjustmentSelect,
    });
  });
  await logAudit({ userId: actor.id, churchId, action: "CREATE", entityType: "BookshopAdjustment", entityId: row.id, details: { after: { ...input, status } } });
  return serializeAdjustment(row);
}

/** Relecture d'un ajustement en attente (`manage`). */
export async function reviewAdjustment(churchId: string, adjustmentId: string, review: AdjustmentReview, actor: StockActor) {
  if (!actor.manage) throw new ApiError(403, "Relecture réservée aux responsables");
  const row = await prisma.$transaction(async (tx) => {
    const current = await tx.bookshopAdjustment.findFirst({ where: { id: adjustmentId, churchId }, select: { status: true, bookId: true, originId: true, delta: true } });
    if (!current) throw new ApiError(404, "Ajustement introuvable");
    if (current.status !== "PENDING") throw new ApiError(409, "Cet ajustement a déjà été relu");
    if (review.decision === "apply") await assertNotNegative(tx, churchId, [current]);
    const updated = await tx.bookshopAdjustment.updateMany({
      where: { id: adjustmentId, status: "PENDING" },
      data: { status: review.decision === "apply" ? "APPLIED" : "REJECTED", reviewedById: actor.id, reviewedAt: new Date(), reviewNote: review.note },
    });
    if (updated.count !== 1) throw new ApiError(409, "Cet ajustement a déjà été relu");
    return tx.bookshopAdjustment.findUniqueOrThrow({ where: { id: adjustmentId }, select: adjustmentSelect });
  });
  await logAudit({ userId: actor.id, churchId, action: "UPDATE", entityType: "BookshopAdjustment", entityId: adjustmentId, details: { review } });
  return serializeAdjustment(row);
}

/** Inventaire : un ajustement `INVENTORY` par écart entre stock constaté et stock compté. */
export async function applyInventory(churchId: string, input: InventoryInput, actor: StockActor) {
  const keys = new Set<string>();
  for (const c of input.counts) {
    if (keys.has(key(c.bookId, c.originId))) throw new ApiError(400, "Un livre et une origine sont comptés deux fois");
    keys.add(key(c.bookId, c.originId));
  }
  const bookIds = [...new Set(input.counts.map((c) => c.bookId))];
  const originIds = [...new Set(input.counts.map((c) => c.originId))];
  const [books, origins] = await Promise.all([
    prisma.bookshopBook.findMany({ where: { id: { in: bookIds }, churchId, isPack: false }, select: { id: true } }),
    prisma.bookshopOrigin.findMany({ where: { id: { in: originIds }, churchId }, select: { id: true } }),
  ]);
  if (books.length !== bookIds.length) throw new ApiError(400, "Livre introuvable dans le catalogue (ou pack)");
  if (origins.length !== originIds.length) throw new ApiError(400, "Origine introuvable");
  const status = actor.manage ? "APPLIED" : "PENDING";
  const created = await prisma.$transaction(async (tx) => {
    for (const id of [...bookIds].sort((x, y) => x.localeCompare(y))) await tx.$queryRaw`SELECT id FROM bookshop_books WHERE id = ${id} FOR UPDATE`;
    const levels = await stockLevels(churchId, bookIds, tx);
    const changes = input.counts.map((c) => ({ ...c, delta: c.counted - (levels.get(key(c.bookId, c.originId)) ?? 0) })).filter((c) => c.delta !== 0);
    if (changes.length) {
      await tx.bookshopAdjustment.createMany({
        data: changes.map((c) => ({
          churchId,
          bookId: c.bookId,
          originId: c.originId,
          delta: c.delta,
          reason: "INVENTORY" as const,
          note: input.note,
          status,
          declaredById: actor.id,
          ...(status === "APPLIED" ? { reviewedById: actor.id, reviewedAt: new Date() } : {}),
        })),
      });
    }
    return changes;
  });
  await logAudit({ userId: actor.id, churchId, action: "CREATE", entityType: "BookshopInventory", entityId: churchId, details: { counted: input.counts.length, gaps: created.map((c) => ({ bookId: c.bookId, originId: c.originId, delta: c.delta })), status } });
  return { adjustments: created.length, status };
}
