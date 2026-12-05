/**
 * Caisse de la librairie (spec 097, lot 3) : sessions, ventes et avoirs. Une vente est
 * immuable ; une erreur se corrige par un avoir. Le stock et la part due à chaque origine
 * viennent des allocations (`services/allocation.ts`), calculées sous verrou des livres.
 */
import { Prisma, type BookshopPaymentMethod } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { parisDateTime, parisParts } from "@/lib/paris-time";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { bookFullTitle, type RefundInput, type SaleInput, type SessionCloseInput, type SessionOpenInput } from "../schemas";
import { allocateLine, allocateRefund, fromCents, InsufficientStock, lineTotalCents, toCents, type Allocation, type OriginStock } from "./allocation";
import { stockLevels } from "./stock";
import type { StockActor } from "./stock";

const n = (v: unknown) => Number(v ?? 0);
const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

// ─── Sessions ─────────────────────────────────────────────────────────────────

const sessionSelect = {
  id: true,
  status: true,
  openingCash: true,
  openedAt: true,
  expectedCash: true,
  countedCash: true,
  discrepancy: true,
  discrepancyReason: true,
  closedAt: true,
  validatedAt: true,
  event: { select: { id: true, title: true, date: true } },
  openedBy: { select: { name: true } },
  openedByName: true,
  closedByName: true,
  closedBy: { select: { name: true } },
  validatedBy: { select: { name: true } },
} as const;

type SessionRow = Prisma.BookshopCashSessionGetPayload<{ select: typeof sessionSelect }>;

async function sessionTotals(sessionIds: string[]) {
  if (!sessionIds.length) return new Map<string, { sales: number; revenue: number; byMethod: Record<string, number> }>();
  const [sales, payments] = await Promise.all([
    prisma.bookshopSale.groupBy({ by: ["sessionId"], where: { sessionId: { in: sessionIds } }, _sum: { total: true }, _count: { _all: true } }),
    prisma.bookshopSalePayment.findMany({ where: { sale: { sessionId: { in: sessionIds } } }, select: { method: true, amount: true, sale: { select: { sessionId: true } } } }),
  ]);
  const out = new Map<string, { sales: number; revenue: number; byMethod: Record<string, number> }>();
  for (const id of sessionIds) out.set(id, { sales: 0, revenue: 0, byMethod: {} });
  for (const s of sales) Object.assign(out.get(s.sessionId!)!, { sales: s._count._all, revenue: n(s._sum.total) });
  for (const p of payments) {
    const t = out.get(p.sale.sessionId!)!;
    t.byMethod[p.method] = fromCents(toCents(t.byMethod[p.method] ?? 0) + toCents(n(p.amount)));
  }
  return out;
}

function serializeSession(s: SessionRow, totals?: { sales: number; revenue: number; byMethod: Record<string, number> }) {
  return {
    id: s.id,
    status: s.status,
    openingCash: n(s.openingCash),
    openedAt: s.openedAt.toISOString(),
    openedBy: s.openedBy?.name ?? s.openedByName ?? null,
    event: s.event ? { id: s.event.id, title: s.event.title, date: s.event.date.toISOString() } : null,
    expectedCash: s.expectedCash === null ? null : n(s.expectedCash),
    countedCash: s.countedCash === null ? null : n(s.countedCash),
    discrepancy: s.discrepancy === null ? null : n(s.discrepancy),
    discrepancyReason: s.discrepancyReason,
    closedAt: s.closedAt?.toISOString() ?? null,
    closedBy: s.closedBy?.name ?? s.closedByName ?? null,
    validatedAt: s.validatedAt?.toISOString() ?? null,
    validatedBy: s.validatedBy?.name ?? null,
    sales: totals?.sales ?? 0,
    revenue: totals?.revenue ?? 0,
    byMethod: totals?.byMethod ?? {},
    /** Espèces attendues en caisse à cet instant. */
    cashNow: fromCents(toCents(n(s.openingCash)) + toCents(totals?.byMethod.CASH ?? 0)),
  };
}
export type BookshopSessionView = ReturnType<typeof serializeSession>;

export async function sessionChurchId(id: string): Promise<string | null> {
  const s = await prisma.bookshopCashSession.findUnique({ where: { id }, select: { churchId: true } });
  return s?.churchId ?? null;
}

export async function currentSession(churchId: string) {
  const s = await prisma.bookshopCashSession.findFirst({ where: { churchId, status: "OPEN" }, select: sessionSelect });
  if (!s) return null;
  return serializeSession(s, (await sessionTotals([s.id])).get(s.id));
}

export async function listSessions(churchId: string, { take = 60 } = {}) {
  const rows = await prisma.bookshopCashSession.findMany({ where: { churchId }, select: sessionSelect, orderBy: { openedAt: "desc" }, take });
  const totals = await sessionTotals(rows.map((r) => r.id));
  return rows.map((r) => serializeSession(r, totals.get(r.id)));
}

export async function getSession(churchId: string, id: string) {
  const s = await prisma.bookshopCashSession.findFirst({ where: { id, churchId }, select: sessionSelect });
  if (!s) throw new ApiError(404, "Session introuvable");
  return serializeSession(s, (await sessionTotals([s.id])).get(s.id));
}

/** Moments de service déjà employés par l'église, du plus fréquent au moins fréquent (12 au plus). */
export async function usedMoments(churchId: string): Promise<string[]> {
  const rows = await prisma.bookshopSale.groupBy({
    by: ["moment"],
    where: { churchId, moment: { not: null } },
    _count: { _all: true },
    orderBy: { _count: { moment: "desc" } },
    take: 12,
  });
  return rows.map((r) => r.moment).filter((m): m is string => !!m);
}

/** Événements de l'église autour d'aujourd'hui, proposés à l'ouverture d'une session. */
export async function sessionEventChoices(churchId: string, now = new Date()) {
  const day = 24 * 3600 * 1000;
  const rows = await prisma.event.findMany({
    where: { churchId, date: { gte: new Date(now.getTime() - day), lte: new Date(now.getTime() + day) } },
    select: { id: true, title: true, date: true },
    orderBy: { date: "asc" },
    take: 20,
  });
  return rows.map((e) => ({ id: e.id, title: e.title, date: e.date.toISOString() }));
}

export async function openSession(churchId: string, input: SessionOpenInput, userId: string) {
  if (input.eventId) {
    const ev = await prisma.event.findFirst({ where: { id: input.eventId, churchId }, select: { id: true } });
    if (!ev) throw new ApiError(400, "Événement introuvable");
  }
  try {
    const row = await prisma.bookshopCashSession.create({
      data: { churchId, openChurchId: churchId, eventId: input.eventId, openingCash: input.openingCash, openedById: userId },
      select: sessionSelect,
    });
    await logAudit({ userId, churchId, action: "CREATE", entityType: "BookshopCashSession", entityId: row.id, details: { after: input } });
    return serializeSession(row);
  } catch (e) {
    if (isUnique(e)) throw new ApiError(409, "Une session de caisse est déjà ouverte");
    throw e;
  }
}

/** Clôture : espèces comptées, écart calculé ; un écart exige un motif. */
export async function closeSession(churchId: string, id: string, input: SessionCloseInput, userId: string) {
  const s = await getSession(churchId, id);
  if (s.status !== "OPEN") throw new ApiError(409, "Cette session n'est pas ouverte");
  const expected = s.cashNow;
  const discrepancy = fromCents(toCents(input.countedCash) - toCents(expected));
  if (discrepancy !== 0 && !input.reason) throw new ApiError(400, "Indiquez le motif de l'écart de caisse");
  const updated = await prisma.bookshopCashSession.updateMany({
    where: { id, churchId, status: "OPEN" },
    data: { status: "CLOSED", openChurchId: null, expectedCash: expected, countedCash: input.countedCash, discrepancy, discrepancyReason: discrepancy !== 0 ? input.reason : null, closedById: userId, closedAt: new Date() },
  });
  if (updated.count !== 1) throw new ApiError(409, "Cette session n'est pas ouverte");
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopCashSession", entityId: id, details: { close: { expected, counted: input.countedCash, discrepancy, reason: input.reason } } });
  return getSession(churchId, id);
}

/** Validation de la journée par un responsable. */
export async function validateSession(churchId: string, id: string, userId: string) {
  const updated = await prisma.bookshopCashSession.updateMany({ where: { id, churchId, status: "CLOSED" }, data: { status: "VALIDATED", validatedById: userId, validatedAt: new Date() } });
  if (updated.count !== 1) {
    await getSession(churchId, id);
    throw new ApiError(409, "Seule une session clôturée se valide");
  }
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopCashSession", entityId: id, details: { validated: true } });
  return getSession(churchId, id);
}

// ─── Ventes ───────────────────────────────────────────────────────────────────

const saleSelect = {
  id: true,
  sessionId: true,
  total: true,
  buyerGender: true,
  buyerAge: true,
  buyerStar: true,
  moment: true,
  refundOfId: true,
  note: true,
  createdAt: true,
  seller: { select: { name: true } },
  sellerName: true,
  lines: { select: { id: true, bookId: true, quantity: true, unitPrice: true, discountPct: true, total: true, refundOfLineId: true, book: { select: { title: true, volume: true, isPack: true } } } },
  payments: { select: { method: true, amount: true } },
} as const;
type SaleRow = Prisma.BookshopSaleGetPayload<{ select: typeof saleSelect }>;

function serializeSale(s: SaleRow, refunded: Map<string, number> = new Map()) {
  return {
    id: s.id,
    sessionId: s.sessionId,
    createdAt: s.createdAt.toISOString(),
    // Vendeur historique d'eLib quand aucun compte ne correspond (lot 2).
    seller: s.seller?.name ?? s.sellerName ?? null,
    total: n(s.total),
    refundOfId: s.refundOfId,
    buyerGender: s.buyerGender,
    buyerAge: s.buyerAge,
    buyerStar: s.buyerStar,
    moment: s.moment,
    note: s.note,
    lines: s.lines.map((l) => ({
      id: l.id,
      bookId: l.bookId,
      title: bookFullTitle(l.book),
      isPack: l.book.isPack,
      quantity: l.quantity,
      unitPrice: n(l.unitPrice),
      discountPct: n(l.discountPct),
      total: n(l.total),
      /** Unités déjà rendues par avoir (ligne de vente). */
      refunded: refunded.get(l.id) ?? 0,
    })),
    payments: s.payments.map((p) => ({ method: p.method, amount: n(p.amount) })),
  };
}
export type BookshopSaleView = ReturnType<typeof serializeSale>;

async function refundedByLine(lineIds: string[]) {
  if (!lineIds.length) return new Map<string, number>();
  const rows = await prisma.bookshopSaleLine.groupBy({ by: ["refundOfLineId"], where: { refundOfLineId: { in: lineIds } }, _sum: { quantity: true } });
  return new Map(rows.map((r) => [r.refundOfLineId!, -(r._sum.quantity ?? 0)]));
}

export async function saleChurchId(id: string): Promise<string | null> {
  const s = await prisma.bookshopSale.findUnique({ where: { id }, select: { churchId: true } });
  return s?.churchId ?? null;
}

export async function getSale(churchId: string, id: string) {
  const s = await prisma.bookshopSale.findFirst({ where: { id, churchId }, select: saleSelect });
  if (!s) throw new ApiError(404, "Vente introuvable");
  return serializeSale(s, await refundedByLine(s.lines.map((l) => l.id)));
}

/** `sessionId: null` = ventes hors session (reprise d'eLib, commandes entre églises). */
/** Bornes d'une journée de Paris (AAAA-MM-JJ). */
function parisDay(day: string) {
  const next = new Date(`${day}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return { gte: parisDateTime(day, "00:00"), lt: parisDateTime(next.toISOString().slice(0, 10), "00:00") };
}

/** `day` (lot 8c) : les ventes de cette journée de Paris. */
export async function listSales(churchId: string, { sessionId, day, take = 300 }: { sessionId?: string | null; day?: string; take?: number } = {}) {
  const rows = await prisma.bookshopSale.findMany({
    where: { churchId, ...(sessionId !== undefined ? { sessionId } : {}), ...(day ? { createdAt: parisDay(day) } : {}) },
    select: saleSelect,
    orderBy: { createdAt: "desc" },
    take,
  });
  const refunded = await refundedByLine(rows.flatMap((r) => r.lines.map((l) => l.id)));
  return rows.map((r) => serializeSale(r, refunded));
}

export function countSalesOutsideSession(churchId: string) {
  return prisma.bookshopSale.count({ where: { churchId, sessionId: null } });
}

/**
 * Ventes hors session (historique d'eLib, commandes entre églises), journée par journée (lot 8c) :
 * nombre, recette, règlements et lien Metanoia de la journée. Plus récentes d'abord.
 */
export async function outsideSessionDays(churchId: string) {
  const [sales, syncs] = await Promise.all([
    prisma.bookshopSale.findMany({ where: { churchId, sessionId: null }, select: { createdAt: true, total: true, payments: { select: { method: true, amount: true } } } }),
    prisma.bookshopDailySync.findMany({ where: { churchId }, select: { date: true, externalRef: true, externalUrl: true, note: true } }),
  ]);
  const syncOf = new Map(syncs.map((s) => [s.date.toISOString().slice(0, 10), { externalRef: s.externalRef, externalUrl: s.externalUrl, note: s.note }]));
  const days = new Map<string, { count: number; cents: number; byMethod: Partial<Record<BookshopPaymentMethod, number>> }>();
  for (const s of sales) {
    const day = parisParts(s.createdAt).day;
    const d = days.get(day) ?? { count: 0, cents: 0, byMethod: {} };
    d.count += 1;
    d.cents += toCents(n(s.total));
    for (const p of s.payments) d.byMethod[p.method] = fromCents(toCents(d.byMethod[p.method] ?? 0) + toCents(n(p.amount)));
    days.set(day, d);
  }
  return [...days]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([date, d]) => ({ date, count: d.count, revenue: fromCents(d.cents), byMethod: d.byMethod, sync: syncOf.get(date) ?? null }));
}
export type BookshopSalesDayView = Awaited<ReturnType<typeof outsideSessionDays>>[number];

/** Lien Metanoia d'une journée (AAAA-MM-JJ), s'il a été noté. */
export async function dailySyncOf(churchId: string, date: string) {
  const s = await prisma.bookshopDailySync.findUnique({ where: { churchId_date: { churchId, date: new Date(`${date}T00:00:00Z`) } }, select: { externalRef: true, externalUrl: true, note: true } });
  return s;
}

async function openSessionOf(churchId: string) {
  const s = await prisma.bookshopCashSession.findFirst({ where: { churchId, status: "OPEN" }, select: { id: true } });
  if (!s) throw new ApiError(409, "Aucune session de caisse ouverte");
  return s;
}

async function existingSale(churchId: string, idempotencyKey: string) {
  const s = await prisma.bookshopSale.findUnique({ where: { churchId_idempotencyKey: { churchId, idempotencyKey } }, select: { id: true } });
  return s ? getSale(churchId, s.id) : null;
}

/** Stock par origine pour la répartition, lu dans la transaction (livres déjà verrouillés). */
async function originStock(tx: Prisma.TransactionClient, churchId: string, bookIds: string[]) {
  const [levels, origins, receipts] = await Promise.all([
    stockLevels(churchId, bookIds, tx),
    tx.bookshopOrigin.findMany({ where: { churchId }, select: { id: true, name: true, priority: true, reversePct: true } }),
    tx.bookshopReceipt.findMany({ where: { churchId, bookId: { in: bookIds } }, select: { bookId: true, originId: true, quantity: true, reversePct: true }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }),
  ]);
  const available = new Map(levels);
  const stock = (bookId: string): OriginStock[] =>
    origins.map((o) => ({
      originId: o.id,
      name: o.name,
      priority: o.priority,
      fallbackPct: n(o.reversePct),
      available: available.get(`${bookId}:${o.id}`) ?? 0,
      receipts: receipts.filter((r) => r.bookId === bookId && r.originId === o.id).map((r) => ({ quantity: r.quantity, reversePct: n(r.reversePct) })),
    }));
  /** Retire du stock disponible ce qu'une ligne vient de prendre (deux lignes du même livre). */
  const consume = (allocs: Allocation[]) => {
    for (const a of allocs) available.set(`${a.bookId}:${a.originId}`, (available.get(`${a.bookId}:${a.originId}`) ?? 0) - a.quantity);
  };
  return { stock, consume };
}

async function lockBooks(tx: Prisma.TransactionClient, ids: string[]) {
  for (const id of [...new Set(ids)].sort((x, y) => x.localeCompare(y))) await tx.$queryRaw`SELECT id FROM bookshop_books WHERE id = ${id} FOR UPDATE`;
}

const allocationData = (churchId: string, a: Allocation) => ({
  churchId,
  bookId: a.bookId,
  originId: a.originId,
  quantity: a.quantity,
  revenue: fromCents(a.revenue),
  reversePct: a.reversePct,
  due: fromCents(a.due),
});

/** Lignes d'une vente : livres actifs de l'église, prix catalogue, composants d'un pack. */
async function prepareLines(churchId: string, input: { bookId: string; quantity: number; discountPct: number }[]) {
  const ids = [...new Set(input.map((l) => l.bookId))];
  const books = await prisma.bookshopBook.findMany({
    where: { id: { in: ids }, churchId },
    select: { id: true, title: true, volume: true, price: true, isPack: true, active: true, packItems: { select: { bookId: true, quantity: true, book: { select: { price: true } } } } },
  });
  const byId = new Map(books.map((b) => [b.id, b]));
  const lines = input.map((l) => {
    const b = byId.get(l.bookId);
    if (!b) throw new ApiError(400, "Livre introuvable dans le catalogue");
    if (!b.active) throw new ApiError(409, `« ${bookFullTitle(b)} » est retiré du catalogue`);
    if (b.isPack && !b.packItems.length) throw new ApiError(409, `Le pack « ${bookFullTitle(b)} » n'a pas de composition`);
    const components = b.isPack
      ? b.packItems.map((i) => ({ bookId: i.bookId, perUnit: i.quantity, weight: toCents(n(i.book.price)) * i.quantity }))
      : [{ bookId: b.id, perUnit: 1, weight: 1 }];
    return { ...l, book: b, unitPrice: n(b.price), cents: lineTotalCents(n(b.price), l.quantity, l.discountPct), components };
  });
  return { books, lines, totalCents: lines.reduce((a, l) => a + l.cents, 0) };
}
type Prepared = Awaited<ReturnType<typeof prepareLines>>;

/**
 * Écrit une vente sous verrou des livres : exemplaires pris par priorité d'origine, part due
 * figée par allocation. `data` porte le reste (session, vendeur, règlements, client…).
 */
async function writeSale(
  tx: Prisma.TransactionClient,
  churchId: string,
  { books, lines, totalCents }: Prepared,
  data: Omit<Prisma.BookshopSaleUncheckedCreateInput, "churchId" | "total" | "lines">
) {
  const componentIds = lines.flatMap((l) => l.components.map((c) => c.bookId));
  await lockBooks(tx, componentIds);
  const { stock, consume } = await originStock(tx, churchId, [...new Set(componentIds)]);
  const planned = lines.map((l) => {
    try {
      const allocs = allocateLine(l.cents, l.quantity, l.components, stock);
      consume(allocs);
      return allocs;
    } catch (e) {
      if (e instanceof InsufficientStock) {
        const found = books.find((b) => b.id === e.bookId);
        const title = found ? bookFullTitle(found) : l.book.title;
        throw new ApiError(409, `Stock insuffisant : « ${title} » (${Math.max(0, e.available)} en stock)`);
      }
      throw e;
    }
  });
  return tx.bookshopSale.create({
    data: {
      ...data,
      churchId,
      total: fromCents(totalCents),
      lines: {
        create: lines.map((l, i) => ({
          bookId: l.bookId,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPct: l.discountPct,
          total: fromCents(l.cents),
          allocations: { create: planned[i].map((a) => allocationData(churchId, a)) },
        })),
      },
    },
    select: { id: true },
  });
}

/**
 * Vente : vendeur = compte connecté, session ouverte de l'église, règlements = total au centime.
 * Renvoyée deux fois (même `idempotencyKey`), elle n'est enregistrée qu'une fois.
 */
export async function createSale(churchId: string, input: SaleInput, actor: StockActor) {
  const already = await existingSale(churchId, input.idempotencyKey);
  if (already) return already;
  const session = await openSessionOf(churchId);

  const prepared = await prepareLines(churchId, input.lines);
  const { totalCents } = prepared;
  const paid = input.payments.reduce((a, p) => a + toCents(p.amount), 0);
  if (paid !== totalCents) throw new ApiError(400, `Les règlements (${fromCents(paid).toFixed(2)} €) ne font pas le total (${fromCents(totalCents).toFixed(2)} €)`);

  let saleId: string;
  try {
    saleId = await prisma.$transaction(async (tx) => {
      const sale = await writeSale(tx, churchId, prepared, {
        sessionId: session.id,
        sellerId: actor.id,
        idempotencyKey: input.idempotencyKey,
        buyerGender: input.buyerGender,
        buyerAge: input.buyerAge,
        buyerStar: input.buyerStar,
        moment: input.moment,
        note: input.note,
        payments: { create: input.payments.map((p) => ({ method: p.method, amount: p.amount })) },
      });
      if (input.reservationId) {
        // Remise d'une réservation (lot 5) : prise conditionnelle, sinon rien n'est vendu.
        const served = await tx.bookshopReservation.updateMany({
          where: { id: input.reservationId, churchId, status: { in: ["PENDING", "READY"] } },
          data: { status: "SERVED", saleId: sale.id, closedAt: new Date() },
        });
        if (served.count !== 1) throw new ApiError(409, "Réservation déjà remise ou annulée");
      }
      return sale.id;
    });
  } catch (e) {
    if (isUnique(e)) {
      const again = await existingSale(churchId, input.idempotencyKey);
      if (again) return again;
    }
    throw e;
  }
  await logAudit({ userId: actor.id, churchId, action: "CREATE", entityType: "BookshopSale", entityId: saleId, details: { total: fromCents(totalCents), lines: input.lines, payments: input.payments, reservationId: input.reservationId } });
  return getSale(churchId, saleId);
}

/**
 * Remise d'une commande d'église (lot 7, ADR-0036) : une vente dans l'église fournisseur, sans
 * session ni règlement (le règlement vient à « Réglée »), l'église cliente en client. Même
 * allocation et mêmes sommes dues que toute vente. `inTx` passe la commande « Remise » dans la
 * même transaction ; idempotente par `order:<id>`.
 */
export async function createOrderSale(
  churchId: string,
  order: { id: string; clientChurchId: string; clientName: string; lines: { bookId: string; quantity: number }[] },
  userId: string,
  inTx: (tx: Prisma.TransactionClient, saleId: string) => Promise<void>
) {
  const prepared = await prepareLines(churchId, order.lines.map((l) => ({ ...l, discountPct: 0 })));
  const saleId = await prisma.$transaction(async (tx) => {
    const sale = await writeSale(tx, churchId, prepared, {
      sellerId: userId,
      clientChurchId: order.clientChurchId,
      idempotencyKey: `order:${order.id}`,
      note: `Commande d'église — ${order.clientName}`.slice(0, 500),
    });
    await inTx(tx, sale.id);
    return sale.id;
  });
  await logAudit({ userId, churchId, action: "CREATE", entityType: "BookshopSale", entityId: saleId, details: { total: fromCents(prepared.totalCents), orderId: order.id, clientChurchId: order.clientChurchId } });
  return { saleId, total: fromCents(prepared.totalCents) };
}

/** Règlement d'une vente de commande (lot 7) : un règlement égal au total. */
export async function settleOrderSale(tx: Prisma.TransactionClient, saleId: string, method: Prisma.BookshopSalePaymentCreateManyInput["method"]) {
  const sale = await tx.bookshopSale.findUnique({ where: { id: saleId }, select: { total: true, _count: { select: { payments: true } } } });
  if (!sale) throw new ApiError(404, "Vente introuvable");
  if (sale._count.payments) throw new ApiError(409, "Vente déjà réglée");
  await tx.bookshopSalePayment.create({ data: { saleId, method, amount: sale.total } });
}

/**
 * Avoir : rend tout ou partie des lignes d'une vente, aux mêmes origines et parts, dans la
 * session ouverte. `manage`, ou l'équipe si la vente appartient à la session ouverte.
 */
export async function refundSale(churchId: string, saleId: string, input: RefundInput, actor: StockActor) {
  const already = await existingSale(churchId, input.idempotencyKey);
  if (already) return already;
  const session = await openSessionOf(churchId);
  const original = await prisma.bookshopSale.findFirst({ where: { id: saleId, churchId }, select: { id: true, sessionId: true, refundOfId: true } });
  if (!original) throw new ApiError(404, "Vente introuvable");
  if (original.refundOfId) throw new ApiError(409, "Un avoir ne se rembourse pas");
  if (!actor.manage && original.sessionId !== session.id) throw new ApiError(403, "Seul un responsable fait un avoir sur une vente d'une session passée");
  if (new Set(input.lines.map((l) => l.lineId)).size !== input.lines.length) throw new ApiError(400, "Une ligne apparaît deux fois");

  let refundId: string;
  let totalCents = 0;
  try {
    refundId = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM bookshop_sales WHERE id = ${saleId} FOR UPDATE`;
      const lines = await tx.bookshopSaleLine.findMany({
        where: { saleId, id: { in: input.lines.map((l) => l.lineId) } },
        select: { id: true, bookId: true, quantity: true, unitPrice: true, discountPct: true, total: true, allocations: { select: { bookId: true, originId: true, quantity: true, reversePct: true, revenue: true } } },
      });
      if (lines.length !== input.lines.length) throw new ApiError(400, "Ligne introuvable dans cette vente");
      const previous = await tx.bookshopSaleLine.findMany({
        where: { refundOfLineId: { in: lines.map((l) => l.id) } },
        select: { refundOfLineId: true, quantity: true, allocations: { select: { bookId: true, originId: true, quantity: true, reversePct: true } } },
      });
      const planned = input.lines.map((req) => {
        const line = lines.find((l) => l.id === req.lineId)!;
        const prior = previous.filter((p) => p.refundOfLineId === line.id);
        const left = line.quantity + prior.reduce((a, p) => a + p.quantity, 0);
        if (req.quantity > left) throw new ApiError(409, `Il ne reste que ${left} exemplaire(s) à rendre sur cette ligne`);
        const original = line.allocations.map((a) => ({ bookId: a.bookId, originId: a.originId, quantity: a.quantity, reversePct: n(a.reversePct), revenue: toCents(n(a.revenue)) }));
        // Ce qui reste à rendre par allocation : une allocation par (livre, origine, part) et par ligne.
        const back = prior.flatMap((p) => p.allocations);
        const net = original.map((a) => ({
          ...a,
          quantity: a.quantity + back.filter((r) => r.bookId === a.bookId && r.originId === a.originId && n(r.reversePct) === a.reversePct).reduce((s, r) => s + r.quantity, 0),
        }));
        const allocs = allocateRefund(toCents(n(line.total)), line.quantity, req.quantity, original, net);
        const cents = allocs.reduce((a, x) => a + x.revenue, 0);
        totalCents += cents;
        return { line, quantity: req.quantity, cents, allocs };
      });
      const refund = await tx.bookshopSale.create({
        data: {
          churchId,
          sessionId: session.id,
          sellerId: actor.id,
          total: fromCents(totalCents),
          idempotencyKey: input.idempotencyKey,
          refundOfId: saleId,
          note: input.note,
          lines: {
            create: planned.map((p) => ({
              bookId: p.line.bookId,
              quantity: -p.quantity,
              unitPrice: n(p.line.unitPrice),
              discountPct: n(p.line.discountPct),
              total: fromCents(p.cents),
              refundOfLineId: p.line.id,
              allocations: { create: p.allocs.map((a) => allocationData(churchId, a)) },
            })),
          },
          payments: { create: [{ method: input.method, amount: fromCents(totalCents) }] },
        },
        select: { id: true },
      });
      return refund.id;
    });
  } catch (e) {
    if (isUnique(e)) {
      const again = await existingSale(churchId, input.idempotencyKey);
      if (again) return again;
    }
    throw e;
  }
  await logAudit({ userId: actor.id, churchId, action: "CREATE", entityType: "BookshopSale", entityId: refundId, details: { refundOf: saleId, total: fromCents(totalCents), lines: input.lines, method: input.method } });
  return getSale(churchId, refundId);
}
