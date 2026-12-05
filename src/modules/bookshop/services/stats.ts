/**
 * Statistiques de la librairie (spec 097, lot 4) sur une période (jours de Paris, bornes
 * incluses) : chiffre d'affaires net (avoirs déduits), par jour, par livre, par origine, par
 * moyen de paiement, par typologie d'acheteur (sans donnée nominative), et stock dormant.
 */
import type { BookshopBuyerAge, BookshopBuyerGender, BookshopPaymentMethod } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { parisDateTime, parisParts } from "@/lib/paris-time";
import { BUYER_AGE_LABEL, BUYER_GENDER_LABEL, bookFullTitle, buyerAgeGroup, PAYMENT_METHOD_LABEL, type StatsQuery } from "../schemas";
import { fromCents, toCents } from "./allocation";
import { stockOverview } from "./stock";

const c = (v: unknown) => toCents(Number(v ?? 0));
const DORMANT_DAYS = 90;

function addDays(dayKey: string, n: number): string {
  const d = new Date(`${dayKey}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Période résolue : défaut, les 30 derniers jours (aujourd'hui compris). */
export function resolvePeriod(q: StatsQuery, now = new Date()) {
  const today = parisParts(now).day;
  const to = q.au ?? today;
  const from = q.du ?? addDays(to, -29);
  return { from, to, start: parisDateTime(from, "00:00"), end: parisDateTime(addDays(to, 1), "00:00") };
}

interface Bucket {
  key: string;
  label: string;
  count: number;
  revenue: number;
}
const bump = (map: Map<string, Bucket>, key: string, label: string, cents: number, count = 1) => {
  const b = map.get(key) ?? { key, label, count: 0, revenue: 0 };
  b.count += count;
  b.revenue += cents;
  map.set(key, b);
};
const out = (map: Map<string, Bucket>) => [...map.values()].map((b) => ({ ...b, revenue: fromCents(b.revenue) }));

export async function bookshopStats(churchId: string, q: StatsQuery, now = new Date()) {
  const period = resolvePeriod(q, now);
  const range = { gte: period.start, lt: period.end };
  const [sales, origins, allocs, recent, stock, first] = await Promise.all([
    prisma.bookshopSale.findMany({
      where: { churchId, createdAt: range },
      select: {
        createdAt: true,
        total: true,
        refundOfId: true,
        buyerGender: true,
        buyerAge: true,
        buyerStar: true,
        payments: { select: { method: true, amount: true } },
        lines: { select: { bookId: true, quantity: true, total: true, book: { select: { title: true, volume: true, code: true } } } },
      },
    }),
    prisma.bookshopOrigin.findMany({ where: { churchId }, select: { id: true, name: true } }),
    prisma.bookshopSaleAllocation.groupBy({ by: ["originId"], where: { churchId, line: { sale: { createdAt: range } } }, _sum: { revenue: true, due: true, quantity: true } }),
    prisma.bookshopSaleAllocation.groupBy({ by: ["bookId"], where: { churchId, quantity: { gt: 0 }, line: { sale: { createdAt: { gte: new Date(now.getTime() - DORMANT_DAYS * 86_400_000) } } } }, _sum: { quantity: true } }),
    stockOverview(churchId),
    // Raccourci « Depuis le début » (lot 8a) : jour de la première vente, reprise d'eLib comprise.
    prisma.bookshopSale.findFirst({ where: { churchId }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);

  let revenue = 0;
  let refunds = 0;
  let count = 0;
  const byDay = new Map<string, Bucket>();
  const byMethod = new Map<string, Bucket>();
  const byBook = new Map<string, Bucket & { code: string | null; quantity: number }>();
  const gender = new Map<string, Bucket>();
  const age = new Map<string, Bucket>();
  const star = new Map<string, Bucket>();
  for (const s of sales) {
    const cents = c(s.total);
    const isRefund = !!s.refundOfId;
    revenue += cents;
    if (isRefund) refunds -= cents;
    else count += 1;
    const d = parisParts(s.createdAt).day;
    bump(byDay, d, d, cents, isRefund ? 0 : 1);
    for (const p of s.payments) bump(byMethod, p.method, PAYMENT_METHOD_LABEL[p.method as BookshopPaymentMethod], c(p.amount), 0);
    for (const l of s.lines) {
      const b = byBook.get(l.bookId) ?? { key: l.bookId, label: bookFullTitle(l.book), code: l.book.code, count: 0, revenue: 0, quantity: 0 };
      b.quantity += l.quantity;
      b.revenue += c(l.total);
      byBook.set(l.bookId, b);
    }
    if (!isRefund) {
      const g = s.buyerGender as BookshopBuyerGender | null;
      const a = buyerAgeGroup(s.buyerAge as BookshopBuyerAge | null);
      bump(gender, g ?? "NONE", g ? BUYER_GENDER_LABEL[g] : "Non renseigné", cents);
      bump(age, a ?? "NONE", a ? BUYER_AGE_LABEL[a] : "Non renseigné", cents);
      bump(star, s.buyerStar === null ? "NONE" : s.buyerStar ? "YES" : "NO", s.buyerStar === null ? "Non renseigné" : s.buyerStar ? "STAR" : "Pas STAR", cents);
    }
  }
  for (const m of byMethod.values()) m.count = sales.filter((s) => s.payments.some((p) => p.method === m.key)).length;

  const originName = new Map(origins.map((o) => [o.id, o.name]));
  const soldRecently = new Set(recent.filter((r) => (r._sum.quantity ?? 0) > 0).map((r) => r.bookId));

  return {
    period: { from: period.from, to: period.to },
    firstSaleDay: first ? parisParts(first.createdAt).day : null,
    summary: { revenue: fromCents(revenue), refunds: fromCents(refunds), sales: count, basket: count ? fromCents(Math.round(revenue / count)) : 0 },
    byDay: out(byDay).sort((a, b) => a.key.localeCompare(b.key)),
    byMethod: out(byMethod).sort((a, b) => b.revenue - a.revenue),
    books: [...byBook.values()]
      .filter((b) => b.quantity !== 0 || b.revenue !== 0)
      .map((b) => ({ bookId: b.key, title: b.label, code: b.code, quantity: b.quantity, revenue: fromCents(b.revenue) }))
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue),
    byOrigin: allocs
      .map((a) => ({ originId: a.originId, name: originName.get(a.originId) ?? "Origine", quantity: a._sum.quantity ?? 0, revenue: Number(a._sum.revenue ?? 0), due: Number(a._sum.due ?? 0) }))
      .sort((a, b) => b.revenue - a.revenue),
    typology: { gender: out(gender), age: out(age), star: out(star) },
    dormant: stock
      .filter((s) => s.active && !s.isPack && s.total > 0 && !soldRecently.has(s.bookId))
      .map((s) => ({ bookId: s.bookId, title: bookFullTitle(s), code: s.code, stock: s.total }))
      .sort((a, b) => b.stock - a.stock),
    dormantDays: DORMANT_DAYS,
  };
}
export type BookshopStatsView = Awaited<ReturnType<typeof bookshopStats>>;

/** Classeur XLSX : une feuille par rubrique. */
export async function statsWorkbook(stats: BookshopStatsView): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const sheet = (name: string, columns: { header: string; key: string; width?: number }[], rows: Record<string, unknown>[]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = columns.map((col) => ({ width: 18, ...col }));
    ws.getRow(1).font = { bold: true };
    ws.addRows(rows);
    for (const col of columns) if (/€/.test(col.header)) ws.getColumn(col.key).numFmt = "#,##0.00 €";
  };
  const s = stats.summary;
  sheet("Synthèse", [{ header: "Indicateur", key: "k", width: 32 }, { header: "Valeur", key: "v" }], [
    { k: "Période", v: `${stats.period.from} → ${stats.period.to}` },
    { k: "Chiffre d'affaires net (€)", v: s.revenue },
    { k: "Avoirs (€)", v: s.refunds },
    { k: "Ventes", v: s.sales },
    { k: "Panier moyen (€)", v: s.basket },
  ]);
  sheet("Par jour", [{ header: "Jour", key: "label" }, { header: "Ventes", key: "count" }, { header: "CA (€)", key: "revenue" }], stats.byDay);
  sheet("Par livre", [{ header: "Titre", key: "title", width: 40 }, { header: "Code", key: "code" }, { header: "Quantité", key: "quantity" }, { header: "CA (€)", key: "revenue" }], stats.books);
  sheet("Par origine", [{ header: "Origine", key: "name", width: 30 }, { header: "Exemplaires", key: "quantity" }, { header: "CA (€)", key: "revenue" }, { header: "Dû (€)", key: "due" }], stats.byOrigin);
  sheet("Par moyen", [{ header: "Moyen", key: "label" }, { header: "Ventes", key: "count" }, { header: "Montant (€)", key: "revenue" }], stats.byMethod);
  const typo = [
    ...stats.typology.gender.map((b) => ({ axis: "Genre", ...b })),
    ...stats.typology.age.map((b) => ({ axis: "Âge", ...b })),
    ...stats.typology.star.map((b) => ({ axis: "STAR", ...b })),
  ];
  sheet("Typologie", [{ header: "Critère", key: "axis" }, { header: "Valeur", key: "label" }, { header: "Ventes", key: "count" }, { header: "CA (€)", key: "revenue" }], typo);
  sheet("Stock dormant", [{ header: "Titre", key: "title", width: 40 }, { header: "Code", key: "code" }, { header: "En stock", key: "stock" }], stats.dormant);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
