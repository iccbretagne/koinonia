/**
 * Tableau de bord de la librairie (spec 097, lot 8b), repris d'eLib : un jeu de faits sans
 * donnée nominative, croisé côté navigateur (filtres par clic, matrice croisée).
 *
 * - `sales` : une ligne par vente de la période (attributs d'acheteur, moment, moyen de paiement
 *   principal) ; un avoir reprend les attributs de la vente qu'il corrige.
 * - `facts` : une ligne par allocation (livre vendu × livre sorti du stock × origine), en
 *   centimes : chiffre d'affaires, part due ; un avoir donne des quantités et montants négatifs.
 * - `lines` : quantité de chaque ligne telle qu'encaissée (un pack compte pour un).
 * - `stockSeries` : stock (exemplaires et valeur au prix de vente actuel) à la fin de chaque jour
 *   de la période, reconstitué à rebours depuis le stock courant.
 * - `pulse` : dernière réception de chaque livre et ventes depuis, ventes sur 30 jours.
 * - `monthly` : chiffre d'affaires de chaque mois depuis la première vente (saisonnalité de la
 *   prévision, comme dans eLib).
 */
import type { BookshopBuyerAge, BookshopPaymentMethod } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { parisParts } from "@/lib/paris-time";
import { bookFullTitle, buyerAgeGroup, type StatsQuery } from "../schemas";
import { toCents } from "./allocation";
import { resolvePeriod } from "./stats";
import { stockOverview } from "./stock";

const c = (v: unknown) => toCents(Number(v ?? 0));
const DAY = 86_400_000;

function addDays(dayKey: string, n: number): string {
  const d = new Date(`${dayKey}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Moyen principal : celui du plus gros règlement (« Mixte » n'existe pas dans eLib). */
function mainMethod(payments: { method: BookshopPaymentMethod; amount: unknown }[]): BookshopPaymentMethod | null {
  let best: { method: BookshopPaymentMethod; cents: number } | null = null;
  for (const p of payments) {
    const cents = Math.abs(c(p.amount));
    if (!best || cents > best.cents) best = { method: p.method, cents };
  }
  return best?.method ?? null;
}

export async function bookshopDashboard(churchId: string, q: StatsQuery, now = new Date()) {
  const period = resolvePeriod(q, now);
  const range = { gte: period.start, lt: period.end };
  const saleAttrs = { buyerGender: true, buyerAge: true, buyerStar: true, moment: true, payments: { select: { method: true, amount: true } } } as const;
  const since30 = new Date(now.getTime() - 30 * DAY);

  const [rows, books, origins, overview, receiptsAfter, adjustmentsAfter, soldAfter, lastReceipts, allSales] = await Promise.all([
    prisma.bookshopSale.findMany({
      where: { churchId, createdAt: range },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        createdAt: true,
        refundOfId: true,
        ...saleAttrs,
        refundOf: { select: saleAttrs },
        lines: { select: { bookId: true, quantity: true, total: true, allocations: { select: { bookId: true, originId: true, quantity: true, revenue: true, due: true } } } },
      },
    }),
    prisma.bookshopBook.findMany({
      where: { churchId },
      select: { id: true, title: true, volume: true, code: true, category: true, publisher: true, isPack: true, price: true, minStock: true, active: true, coverKey: true, updatedAt: true },
    }),
    prisma.bookshopOrigin.findMany({ where: { churchId }, select: { id: true, name: true, priority: true }, orderBy: [{ priority: "asc" }, { name: "asc" }] }),
    stockOverview(churchId),
    // Mouvements depuis le début de la période : stock reconstitué à rebours.
    prisma.bookshopReceipt.findMany({ where: { churchId, date: { gte: new Date(`${period.from}T00:00:00.000Z`) } }, select: { bookId: true, date: true, quantity: true } }),
    prisma.bookshopAdjustment.findMany({ where: { churchId, status: "APPLIED", createdAt: { gte: period.start } }, select: { bookId: true, createdAt: true, delta: true } }),
    prisma.bookshopSaleAllocation.findMany({ where: { churchId, line: { sale: { createdAt: { gte: period.start } } } }, select: { bookId: true, quantity: true, line: { select: { sale: { select: { createdAt: true } } } } } }),
    prisma.bookshopReceipt.findMany({ where: { churchId }, orderBy: { date: "desc" }, distinct: ["bookId"], select: { bookId: true, date: true, quantity: true } }),
    prisma.bookshopSale.findMany({ where: { churchId }, orderBy: { createdAt: "asc" }, select: { createdAt: true, total: true } }),
  ]);
  const monthlyMap = new Map<string, number>();
  for (const s of allSales) {
    const ym = parisParts(s.createdAt).day.slice(0, 7);
    monthlyMap.set(ym, (monthlyMap.get(ym) ?? 0) + c(s.total));
  }

  const sales = rows.map((s) => {
    const attrs = s.refundOf ?? s;
    const day = parisParts(s.createdAt).day;
    return {
      id: s.id,
      day,
      refund: !!s.refundOfId,
      gender: attrs.buyerGender,
      age: buyerAgeGroup(attrs.buyerAge as BookshopBuyerAge | null),
      star: attrs.buyerStar,
      moment: attrs.moment,
      payment: mainMethod(attrs.payments),
    };
  });
  const facts: { s: number; l: number; sold: string; b: string; o: string; q: number; r: number; d: number }[] = [];
  const lines: { s: number; b: string; q: number; r: number }[] = [];
  rows.forEach((s, si) => {
    for (const line of s.lines) {
      const li = lines.length;
      lines.push({ s: si, b: line.bookId, q: line.quantity, r: c(line.total) });
      for (const a of line.allocations) facts.push({ s: si, l: li, sold: line.bookId, b: a.bookId, o: a.originId, q: a.quantity, r: c(a.revenue), d: c(a.due) });
    }
  });

  // Stock courant par livre (hors packs, qui n'ont pas de stock propre) et prix actuel.
  const price = new Map(books.map((b) => [b.id, c(b.price)]));
  const units = new Map(overview.filter((s) => !s.isPack).map((s) => [s.bookId, s.total]));
  let curUnits = 0;
  let curValue = 0;
  for (const [id, u] of units) {
    curUnits += u;
    curValue += u * (price.get(id) ?? 0);
  }
  // Variation de stock par jour (Paris) depuis le début de la période.
  const delta = new Map<string, { u: number; v: number }>();
  const move = (day: string, bookId: string, qty: number) => {
    const d = delta.get(day) ?? { u: 0, v: 0 };
    d.u += qty;
    d.v += qty * (price.get(bookId) ?? 0);
    delta.set(day, d);
  };
  for (const r of receiptsAfter) move(r.date.toISOString().slice(0, 10), r.bookId, r.quantity);
  for (const a of adjustmentsAfter) move(parisParts(a.createdAt).day, a.bookId, a.delta);
  for (const a of soldAfter) move(parisParts(a.line.sale.createdAt).day, a.bookId, -a.quantity);
  const today = parisParts(now).day;
  const stockSeries: { day: string; units: number; value: number }[] = [];
  // À rebours : stock en fin de jour J = stock en fin de jour J+1 − mouvements de J+1.
  let u = curUnits;
  let v = curValue;
  for (let day = today; day > period.to; day = addDays(day, -1)) {
    const d = delta.get(day);
    if (d) {
      u -= d.u;
      v -= d.v;
    }
  }
  for (let day = period.to; day >= period.from; day = addDays(day, -1)) {
    stockSeries.push({ day, units: u, value: v });
    const d = delta.get(day);
    if (d) {
      u -= d.u;
      v -= d.v;
    }
  }
  stockSeries.reverse();

  // Pouls des réceptions : ventes depuis la dernière réception, et sur 30 jours.
  const receiptOf = new Map(lastReceipts.map((r) => [r.bookId, { day: r.date.toISOString().slice(0, 10), qty: r.quantity }]));
  const oldest = lastReceipts.reduce<Date>((m, r) => (r.date < m ? r.date : m), since30);
  const recentSold = await prisma.bookshopSaleAllocation.findMany({
    where: { churchId, line: { sale: { createdAt: { gte: oldest } } } },
    select: { bookId: true, quantity: true, line: { select: { sale: { select: { createdAt: true } } } } },
  });
  const pulse = new Map<string, { sinceRestock: number; sold30: number }>();
  for (const a of recentSold) {
    const p = pulse.get(a.bookId) ?? { sinceRestock: 0, sold30: 0 };
    const at = a.line.sale.createdAt;
    const r = receiptOf.get(a.bookId);
    if (r && parisParts(at).day >= r.day) p.sinceRestock += a.quantity;
    if (at >= since30) p.sold30 += a.quantity;
    pulse.set(a.bookId, p);
  }
  const stockOf = new Map(overview.map((s) => [s.bookId, s.total]));

  return {
    period: { from: period.from, to: period.to },
    today,
    firstSaleDay: allSales.length ? parisParts(allSales[0].createdAt).day : null,
    monthly: [...monthlyMap].map(([month, revenue]) => ({ month, revenue })),
    sales,
    facts,
    lines,
    origins: origins.map((o) => ({ id: o.id, name: o.name })),
    books: books.map((b) => ({
      id: b.id,
      title: bookFullTitle(b),
      code: b.code,
      category: b.category,
      publisher: b.publisher,
      isPack: b.isPack,
      active: b.active,
      price: c(b.price),
      minStock: b.minStock,
      stock: stockOf.get(b.id) ?? 0,
      cover: b.coverKey ? `/api/bookshop/books/${b.id}/cover?v=${encodeURIComponent(b.updatedAt.toISOString())}` : null,
      restock: receiptOf.get(b.id) ?? null,
      soldSinceRestock: pulse.get(b.id)?.sinceRestock ?? 0,
      sold30: pulse.get(b.id)?.sold30 ?? 0,
    })),
    stock: { units: curUnits, value: curValue, low: overview.filter((s) => s.low).length },
    stockSeries,
  };
}
export type BookshopDashboardView = Awaited<ReturnType<typeof bookshopDashboard>>;
