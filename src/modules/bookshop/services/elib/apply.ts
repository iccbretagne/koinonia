/**
 * Reprise d'eLib dans une église (spec 097, lot 2) : remplacement complet des données de la
 * librairie dans une transaction, puis contrôles relus dans cette même transaction. Rejouable
 * tant que la librairie est en mode reprise (aucune saisie possible) ; refusée après la bascule.
 * Essai à blanc : la transaction est annulée, seul le rapport reste.
 */
import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { parisDateTime, parisParts } from "@/lib/paris-time";
import { toCents } from "../allocation";
import {
  bookTheme,
  receiptBatches,
  adjustmentReason,
  bookVolume,
  bookTitle,
  buyerAge,
  buyerGender,
  codeOwners,
  compareFigures,
  money,
  movementChannel,
  movementType,
  originKind,
  paymentMethod,
  reservationStatus,
  roundingDiffs,
  sessionStatus,
  sourceAnomalies,
  sourceFigures,
  type ControlReport,
  type Figures,
} from "./map";
import type { ElibData } from "./parse";

type Tx = Prisma.TransactionClient;

export interface ImportOptions {
  /** Écrit pour de bon ; sinon essai à blanc (transaction annulée). */
  apply: boolean;
  /** Efface les données de librairie existantes d'une église jamais reprise (recette). */
  purgeExisting?: boolean;
  /** Prénom eLib → compte de l'église (correspondance validée à la main). */
  sellers?: Map<string, string>;
  /** Bascule : passe en mode actif si les contrôles sont conformes. */
  switchBy?: string;
  now?: Date;
}

export interface ImportResult {
  report: ControlReport;
  applied: boolean;
  switched: boolean;
  /** Livres repris qui ont une couverture eLib à télécharger. */
  covers: { bookId: string; url: string }[];
}

export class ImportRefused extends Error {}
class DryRun extends Error {
  constructor(readonly result: ImportResult) {
    super("dry-run");
  }
}

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
const at = (iso: string | null, fallbackDay: string) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d : parisDateTime(fallbackDay.slice(0, 10), "12:00");
};

/** Efface la librairie d'une église (rien d'autre). Ordre imposé par les clés étrangères. */
async function wipe(tx: Tx, churchId: string) {
  const own = { churchId };
  const supplied = { supplierChurchId: churchId };
  await tx.bookshopOrderLine.deleteMany({ where: { bag: { order: supplied } } });
  await tx.bookshopOrderBag.deleteMany({ where: { order: supplied } });
  await tx.bookshopOrder.deleteMany({ where: supplied });
  await tx.bookshopCatalogShare.deleteMany({ where: supplied });
  await tx.bookshopBasket.deleteMany({ where: own });
  await tx.bookshopReservationLine.deleteMany({ where: { reservation: own } });
  await tx.bookshopReservation.deleteMany({ where: own });
  await tx.bookshopSalePayment.deleteMany({ where: { sale: own } });
  await tx.bookshopSaleAllocation.deleteMany({ where: own });
  await tx.bookshopSaleLine.updateMany({ where: { sale: own }, data: { refundOfLineId: null } });
  await tx.bookshopSale.updateMany({ where: own, data: { refundOfId: null } });
  await tx.bookshopSaleLine.deleteMany({ where: { sale: own } });
  await tx.bookshopSale.deleteMany({ where: own });
  await tx.bookshopCashSession.deleteMany({ where: own });
  await tx.bookshopSettlement.deleteMany({ where: own });
  await tx.bookshopCashMovement.deleteMany({ where: own });
  await tx.bookshopDailySync.deleteMany({ where: own });
  await tx.bookshopAdjustment.deleteMany({ where: own });
  await tx.bookshopReceipt.deleteMany({ where: own });
  await tx.bookshopReceiptBatch.deleteMany({ where: own });
  await tx.bookshopPackItem.deleteMany({ where: { pack: own } });
  await tx.bookshopBook.deleteMany({ where: own });
  await tx.bookshopOrigin.deleteMany({ where: own });
  await tx.bookshopPublisherSite.deleteMany({ where: own });
}

async function hasBookshopData(tx: Tx, churchId: string) {
  const [books, origins, sales] = await Promise.all([
    tx.bookshopBook.count({ where: { churchId } }),
    tx.bookshopOrigin.count({ where: { churchId } }),
    tx.bookshopSale.count({ where: { churchId } }),
  ]);
  return books + origins + sales > 0;
}

/** Écrit l'export ; renvoie les correspondances d'identifiants eLib → Koinonia. */
async function write(tx: Tx, churchId: string, data: ElibData, opts: ImportOptions) {
  const ids = { origin: new Map<number, string>(), book: new Map<number, string>(), sale: new Map<number, string>(), line: new Map<number, string>(), session: new Map<number, string>() };
  const sellers = opts.sellers ?? new Map<string, string>();
  const userOf = (name: string | null) => (name ? (sellers.get(name) ?? null) : null);
  const nameOf = (name: string | null) => (name && !sellers.has(name) ? name.slice(0, 120) : null);

  // Origines.
  const usedNames = new Set<string>();
  const origins = data.owners.map((o) => {
    const id = randomUUID();
    ids.origin.set(o.id, id);
    let name = o.name.slice(0, 120);
    while (usedNames.has(name.toLowerCase())) name = `${name} (${o.id})`.slice(0, 120);
    usedNames.add(name.toLowerCase());
    return { id, churchId, name, kind: originKind(o.kind), reversePct: o.reversePct, priority: Math.min(99, Math.max(1, o.priority)) };
  });
  if (origins.length) await tx.bookshopOrigin.createMany({ data: origins });
  const pctOf = new Map(data.owners.map((o) => [o.id, o.reversePct]));

  // Catalogue.
  const { keep } = codeOwners(data);
  const books = data.books.map((b) => {
    const id = randomUUID();
    ids.book.set(b.id, id);
    return {
      id,
      churchId,
      code: keep.get(b.id) ?? null,
      title: b.title.slice(0, 255),
      subtitle: b.subtitle?.slice(0, 255) ?? null,
      series: b.series?.slice(0, 120) ?? null,
      volume: bookVolume(b.volume),
      author: b.author?.slice(0, 255) ?? null,
      publisher: b.publisher?.slice(0, 120) ?? null,
      category: bookTheme(b.category),
      description: b.description,
      price: money(b.price),
      minStock: Math.max(0, b.minStock),
      isPack: b.isPack,
      active: b.active,
    };
  });
  if (books.length) await tx.bookshopBook.createMany({ data: books });
  const packItems = data.packItems.filter((p) => ids.book.has(p.packId) && ids.book.has(p.bookId)).map((p) => ({ packId: ids.book.get(p.packId)!, bookId: ids.book.get(p.bookId)!, quantity: Math.max(1, p.qty) }));
  if (packItems.length) await tx.bookshopPackItem.createMany({ data: packItems });

  // Réceptions et ajustements.
  const lots = new Map(data.lots.map((l) => [l.id, l]));
  const ownerName = new Map(data.owners.map((o) => [o.id, o.name]));
  const batches = receiptBatches(data.lots, (id) => ownerName.get(id) ?? "Origine");
  if (batches.length) {
    const rows = batches.map((g) => ({ ...g, id: randomUUID() }));
    await tx.bookshopReceiptBatch.createMany({
      data: rows.map((g) => ({
        id: g.id,
        churchId,
        originId: ids.origin.get(g.ownerId)!,
        date: day(g.date),
        label: g.label,
        note: g.note?.slice(0, 500) ?? null,
        createdAt: parisDateTime(g.date, "12:00"),
      })),
    });
    await tx.bookshopReceipt.createMany({
      data: rows.flatMap((g) =>
        g.lots.map((l) => ({
          id: randomUUID(),
          churchId,
          bookId: ids.book.get(l.bookId)!,
          originId: ids.origin.get(l.ownerId)!,
          date: day(l.date),
          quantity: l.qty,
          unitCost: l.unitCost === null ? null : money(l.unitCost),
          reversePct: l.reversePct ?? pctOf.get(l.ownerId) ?? 100,
          note: l.note?.slice(0, 500) ?? null,
          batchId: g.id,
          createdAt: parisDateTime(l.date.slice(0, 10), "12:00"),
        }))
      ),
    });
  }
  if (data.adjustments.length)
    await tx.bookshopAdjustment.createMany({
      data: data.adjustments.map((a) => {
        const lot = a.lotId !== null ? lots.get(a.lotId) : undefined;
        return {
          id: randomUUID(),
          churchId,
          bookId: ids.book.get((a.bookId ?? lot?.bookId)!)!,
          originId: ids.origin.get((a.ownerId ?? lot?.ownerId)!)!,
          delta: a.delta,
          reason: adjustmentReason(a.reason),
          note: a.reason?.slice(0, 500) ?? null,
          status: "APPLIED" as const,
          createdAt: parisDateTime(a.date.slice(0, 10), "12:00"),
          reviewedAt: parisDateTime(a.date.slice(0, 10), "12:00"),
        };
      }),
    });

  // Sessions de caisse.
  if (data.sessions.length)
    await tx.bookshopCashSession.createMany({
      data: data.sessions.map((s) => {
        const id = randomUUID();
        ids.session.set(s.id, id);
        const status = sessionStatus(s.status);
        return {
          id,
          churchId,
          status,
          openingCash: money(s.openingCash),
          openedById: userOf(s.openedBy),
          openedByName: nameOf(s.openedBy),
          openedAt: at(s.openedAt, s.date),
          expectedCash: s.expectedCash === null ? null : money(s.expectedCash),
          countedCash: s.countedCash === null ? null : money(s.countedCash),
          discrepancy: s.discrepancy === null ? null : money(s.discrepancy),
          discrepancyReason: s.discrepancyReason?.slice(0, 500) ?? null,
          closedById: userOf(s.closedBy),
          closedByName: nameOf(s.closedBy),
          closedAt: at(s.closedAt, s.date),
          validatedAt: status === "VALIDATED" ? at(s.closedAt, s.date) : null,
        };
      }),
    });

  // Ventes, lignes, allocations, paiements.
  const linesBySale = new Map<number, typeof data.saleLines>();
  for (const l of data.saleLines) linesBySale.set(l.saleId, [...(linesBySale.get(l.saleId) ?? []), l]);
  const momentOfSession = new Map(data.sessions.map((x) => [x.id, x.moment]));
  if (data.sales.length)
    await tx.bookshopSale.createMany({
      data: data.sales.map((s) => {
        const id = randomUUID();
        ids.sale.set(s.id, id);
        const total = (linesBySale.get(s.id) ?? []).reduce((a, l) => a + toCents(l.qty * l.unitPrice), 0) / 100;
        const gender = buyerGender(s.gender) ?? null;
        const age = buyerAge(s.ageGroup) ?? null;
        const note = s.note?.slice(0, 500) || null;
        // Moment de service (lot 8b) : celui de la vente, à défaut celui de sa session eLib.
        const moment = (s.moment ?? (s.sessionId !== null ? momentOfSession.get(s.sessionId) : null))?.trim().slice(0, 60) || null;
        return {
          id,
          churchId,
          sessionId: s.sessionId !== null ? (ids.session.get(s.sessionId) ?? null) : null,
          sellerId: userOf(s.userName),
          sellerName: nameOf(s.userName),
          total,
          idempotencyKey: `elib:${s.id}`,
          buyerGender: gender,
          buyerAge: age,
          buyerStar: s.isStar ? true : gender || age ? false : null,
          moment,
          note,
          createdAt: parisDateTime(s.date.slice(0, 10), "12:00"),
        };
      }),
    });
  if (data.saleLines.length)
    await tx.bookshopSaleLine.createMany({
      data: data.saleLines.map((l) => {
        const id = randomUUID();
        ids.line.set(l.id, id);
        return { id, saleId: ids.sale.get(l.saleId)!, bookId: ids.book.get(l.bookId)!, quantity: l.qty, unitPrice: money(l.unitPrice), discountPct: 0, total: toCents(l.qty * l.unitPrice) / 100 };
      }),
    });
  if (data.allocations.length)
    await tx.bookshopSaleAllocation.createMany({
      data: data.allocations.map((a) => {
        const lot = a.lotId !== null ? lots.get(a.lotId) : undefined;
        const owner = (a.ownerId ?? lot?.ownerId)!;
        return {
          id: randomUUID(),
          churchId,
          lineId: ids.line.get(a.lineId)!,
          bookId: ids.book.get(a.bookId)!,
          originId: ids.origin.get(owner)!,
          quantity: a.qty,
          revenue: money(a.revenue),
          reversePct: lot?.reversePct ?? pctOf.get(owner) ?? 100,
          due: money(a.due),
        };
      }),
    });
  if (data.payments.length)
    await tx.bookshopSalePayment.createMany({ data: data.payments.map((p) => ({ id: randomUUID(), saleId: ids.sale.get(p.saleId)!, method: paymentMethod(p.method), amount: money(p.amount) })) });

  // Trésorerie de la librairie.
  if (data.settlements.length)
    await tx.bookshopSettlement.createMany({
      data: data.settlements.map((s) => ({ id: randomUUID(), churchId, originId: ids.origin.get(s.ownerId)!, date: day(s.date), amount: money(s.amount), method: "CASH" as const, note: s.note })),
    });
  if (data.movements.length)
    await tx.bookshopCashMovement.createMany({
      data: data.movements.map((m) => ({
        id: randomUUID(),
        churchId,
        date: day(m.date),
        type: movementType(m.type)!,
        channel: movementChannel(m.channel)!,
        amount: money(m.amount),
        note: m.note,
        createdById: userOf(m.userName),
        createdByName: nameOf(m.userName),
      })),
    });
  if (data.syncs.length)
    await tx.bookshopDailySync.createMany({
      data: data.syncs.map((s) => ({ id: randomUUID(), churchId, date: day(s.date), externalRef: s.externalId === null ? null : String(s.externalId), externalUrl: s.externalUrl?.slice(0, 500) ?? null, note: s.note })),
    });

  // Réservations au comptoir.
  for (const r of data.reservations) {
    const status = reservationStatus(r.status) ?? "PENDING";
    const createdAt = at(r.createdAt, r.date);
    const bookId = r.bookId !== null ? ids.book.get(r.bookId) : undefined;
    const note = [bookId ? null : `${r.qty} × ${r.title}`, r.note].filter(Boolean).join(" — ").slice(0, 1000) || null;
    await tx.bookshopReservation.create({
      data: {
        churchId,
        source: "COUNTER",
        status,
        customerName: r.name.slice(0, 120),
        phone: r.phone?.slice(0, 40) ?? null,
        note,
        createdAt,
        readyAt: status === "READY" ? createdAt : null,
        closedAt: status === "SERVED" || status === "CANCELLED" ? createdAt : null,
        ...(bookId ? { lines: { create: [{ bookId, quantity: Math.max(1, r.qty) }] } } : {}),
      },
    });
  }

  if (data.publisherSites.length)
    await tx.bookshopPublisherSite.createMany({
      data: data.publisherSites.map((p) => ({ id: randomUUID(), churchId, publisher: p.publisher.slice(0, 120), url: p.url.slice(0, 255), engine: p.engine.slice(0, 20), active: p.active })),
      skipDuplicates: true,
    });
  return ids;
}

/** Chiffres relus dans Koinonia, ramenés aux identifiants eLib. */
async function targetFigures(tx: Tx, churchId: string, ids: { origin: Map<number, string>; book: Map<number, string> }): Promise<Figures> {
  const bookBack = new Map([...ids.book].map(([e, k]) => [k, String(e)]));
  const originBack = new Map([...ids.origin].map(([e, k]) => [k, String(e)]));
  const b = (id: string) => bookBack.get(id) ?? `?${id}`;
  const o = (id: string) => originBack.get(id) ?? `?${id}`;
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  const own = { churchId };
  const [receipts, adjustments, allocs, sales, settlements, counts] = await Promise.all([
    tx.bookshopReceipt.groupBy({ by: ["bookId", "originId"], where: own, _sum: { quantity: true } }),
    tx.bookshopAdjustment.groupBy({ by: ["bookId", "originId"], where: { ...own, status: "APPLIED" }, _sum: { delta: true } }),
    tx.bookshopSaleAllocation.findMany({ where: own, select: { bookId: true, originId: true, quantity: true, due: true, line: { select: { sale: { select: { createdAt: true } } } } } }),
    tx.bookshopSale.findMany({ where: own, select: { createdAt: true, total: true } }),
    tx.bookshopSettlement.groupBy({ by: ["originId"], where: { ...own, deletedAt: null }, _sum: { amount: true } }),
    Promise.all([
      tx.bookshopOrigin.count({ where: own }),
      tx.bookshopBook.count({ where: own }),
      tx.bookshopPackItem.count({ where: { pack: own } }),
      tx.bookshopReceipt.count({ where: own }),
      tx.bookshopAdjustment.count({ where: own }),
      tx.bookshopCashSession.count({ where: own }),
      tx.bookshopSale.count({ where: own }),
      tx.bookshopSaleLine.count({ where: { sale: own } }),
      tx.bookshopSaleAllocation.count({ where: own }),
      tx.bookshopSalePayment.count({ where: { sale: own } }),
      tx.bookshopSettlement.count({ where: own }),
      tx.bookshopCashMovement.count({ where: own }),
      tx.bookshopDailySync.count({ where: own }),
      tx.bookshopReservation.count({ where: own }),
      tx.bookshopPublisherSite.count({ where: own }),
    ]),
  ]);
  const stock = new Map<string, number>();
  for (const r of receipts) add(stock, `${b(r.bookId)}|${o(r.originId)}`, r._sum.quantity ?? 0);
  for (const a of adjustments) add(stock, `${b(a.bookId)}|${o(a.originId)}`, a._sum.delta ?? 0);
  const dueByDay = new Map<string, number>();
  const dueTotal = new Map<string, number>();
  for (const a of allocs) {
    add(stock, `${b(a.bookId)}|${o(a.originId)}`, -a.quantity);
    add(dueByDay, `${parisParts(a.line.sale.createdAt).day}|${o(a.originId)}`, toCents(Number(a.due)));
    add(dueTotal, o(a.originId), toCents(Number(a.due)));
  }
  for (const [k, v] of stock) if (v === 0) stock.delete(k);
  const revenueByDay = new Map<string, number>();
  for (const s of sales) add(revenueByDay, parisParts(s.createdAt).day, toCents(Number(s.total)));
  const settled = new Map<string, number>();
  for (const s of settlements) add(settled, o(s.originId), toCents(Number(s._sum.amount ?? 0)));
  const remaining = new Map<string, number>();
  for (const id of originBack.values()) remaining.set(id, (dueTotal.get(id) ?? 0) - (settled.get(id) ?? 0));
  const labels = ["origines", "livres", "composants de packs", "réceptions", "ajustements", "sessions de caisse", "ventes", "lignes de vente", "allocations", "paiements", "reversements", "mouvements de caisse", "liens Metanoia", "réservations", "sites d'éditeurs"];
  return { counts: Object.fromEntries(labels.map((l, i) => [l, counts[i]])), stock, revenueByDay, dueByDay, settled, remaining };
}

/** Un passage de reprise pour `churchId`. */
export async function importElib(db: PrismaClient, churchId: string, data: ElibData, opts: ImportOptions): Promise<ImportResult> {
  const now = opts.now ?? new Date();
  const anomalies = [...codeOwners(data).anomalies, ...sourceAnomalies(data)];
  const rounding = roundingDiffs(data);
  const source = sourceFigures(data);
  for (const [k, v] of source.stock) if (v === 0) source.stock.delete(k);
  const bookName = new Map(data.books.map((x) => [String(x.id), bookTitle(x.title, x.volume)]));
  const originName = new Map(data.owners.map((x) => [String(x.id), x.name]));
  const names = { book: (id: string) => bookName.get(id) ?? `livre eLib n°${id}`, origin: (id: string) => originName.get(id) ?? `origine eLib n°${id}` };

  try {
    return await db.$transaction(
      async (tx) => {
        const settings = await tx.bookshopSettings.findUnique({ where: { churchId }, select: { importStatus: true } });
        if (settings?.importStatus === "SWITCHED") throw new ImportRefused("La bascule a déjà été prononcée pour cette église : la reprise est verrouillée.");
        if (!settings?.importStatus && !opts.purgeExisting && (await hasBookshopData(tx, churchId))) {
          throw new ImportRefused("La librairie de cette église contient déjà des données (hors reprise). Relancez avec --purge-existing pour les effacer.");
        }
        const previousCovers = await tx.bookshopBook.findMany({ where: { churchId, coverKey: { not: null } }, select: { code: true, title: true, coverKey: true } });
        await wipe(tx, churchId);
        const ids = await write(tx, churchId, data, opts);

        // Couvertures déjà téléchargées : rattachées au même livre (code et titre).
        const coverOf = new Map(previousCovers.map((c) => [`${c.code ?? ""}|${c.title}`, c.coverKey!]));
        const covers: ImportResult["covers"] = [];
        for (const x of data.books) {
          const id = ids.book.get(x.id)!;
          const key = coverOf.get(`${codeOwners(data).keep.get(x.id) ?? ""}|${bookTitle(x.title, x.volume)}`);
          if (key) await tx.bookshopBook.update({ where: { id }, data: { coverKey: key } });
          else if (x.imageUrl && /^https:\/\//.test(x.imageUrl)) covers.push({ bookId: id, url: x.imageUrl });
        }

        const report = compareFigures(source, await targetFigures(tx, churchId, ids), anomalies, rounding, names);
        const switching = !!opts.switchBy;
        if (switching && !report.ok) throw new DryRun({ report, applied: false, switched: false, covers: [] });
        const summary = { at: now.toISOString(), ok: report.ok, differences: report.differences.length, blocking: report.anomalies.filter((a) => a.blocking).length, warnings: report.anomalies.filter((a) => !a.blocking).length };
        await tx.bookshopSettings.upsert({
          where: { churchId },
          create: { churchId, importStatus: switching ? "SWITCHED" : "IMPORTING", importedAt: now, importReport: summary, ...(switching ? { switchedAt: now, switchedById: opts.switchBy } : {}) },
          update: { importStatus: switching ? "SWITCHED" : "IMPORTING", importedAt: now, importReport: summary, ...(switching ? { switchedAt: now, switchedById: opts.switchBy } : {}) },
        });
        const result = { report, applied: opts.apply, switched: switching, covers };
        if (!opts.apply) throw new DryRun(result);
        return result;
      },
      { timeout: 300_000, maxWait: 30_000 }
    );
  } catch (e) {
    if (e instanceof DryRun) return e.result;
    throw e;
  }
}
