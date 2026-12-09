/**
 * Correspondances eLib → Koinonia (spec 097, lot 2) et chiffres de contrôle côté source. Pur :
 * aucune base, aucune date courante. Les identifiants eLib servent de clés jusqu'à l'écriture.
 */
import type {
  BookshopAdjustmentReason,
  BookshopBuyerAge,
  BookshopBuyerGender,
  BookshopCashChannel,
  BookshopCashMovementType,
  BookshopOriginKind,
  BookshopPaymentMethod,
  BookshopReservationStatus,
  BookshopSessionStatus,
} from "@/generated/prisma/client";
import { toCents } from "../allocation";
import type { ElibData } from "./parse";

const norm = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

export const originKind = (kind: string): BookshopOriginKind => (norm(kind) === "locale" ? "OWN" : "CONSIGNMENT");

export function paymentMethod(label: string): BookshopPaymentMethod {
  const n = norm(label);
  if (n === "cb" || n.startsWith("carte") || n === "tpe") return "CARD";
  if (n.startsWith("espece") || n === "cash") return "CASH";
  if (n === "wero") return "WERO";
  if (n.startsWith("cheque")) return "CHECK";
  if (n.startsWith("virement")) return "TRANSFER";
  return "OTHER";
}

export function buyerGender(label: string | null): BookshopBuyerGender | null | undefined {
  if (!label) return null;
  const n = norm(label);
  if (n === "femme" || n === "f") return "FEMALE";
  if (n === "homme" || n === "h") return "MALE";
  if (n === "couple" || n === "c" || n === "famille") return "COUPLE";
  return undefined;
}

/**
 * Tranches d'eLib rangées dans les tranches de Koinonia (lot 8f) : « Senior » d'eLib (« 60+ »)
 * devient « Plus de 65 ans », la seule tranche senior tenue désormais.
 */
export function buyerAge(label: string | null): BookshopBuyerAge | null | undefined {
  if (!label) return null;
  const n = norm(label);
  if (n === "jeune adulte" || n.includes("18-25") || n.includes("18-29")) return "YOUNG_ADULT";
  if (n === "adulte") return "ADULT";
  if (n.includes("enfant") || n.startsWith("ado")) return "UNDER_18";
  if (n === "senior" || n.includes("60+")) return "OVER_65";
  return undefined;
}

export function adjustmentReason(text: string | null): BookshopAdjustmentReason {
  const n = norm(text);
  if (/abim|dechir|cass|endommag|defect/.test(n)) return "DAMAGE";
  if (/perdu|perte|vol\b|vole/.test(n)) return "LOSS";
  if (/\bdon\b|offert|cadeau/.test(n)) return "GIFT";
  if (/invent/.test(n)) return "INVENTORY";
  return "CORRECTION";
}

export function movementType(type: string): BookshopCashMovementType | undefined {
  const n = norm(type);
  if (["deposit", "withdrawal", "remit", "remise", "depot"].includes(n)) return "REMIT";
  if (["top_up", "topup", "fund", "float", "apport"].includes(n)) return "TOP_UP";
  return undefined;
}

export function movementChannel(channel: string): BookshopCashChannel | undefined {
  const n = norm(channel);
  return n === "especes" || n === "cash" ? "CASH" : n === "wero" ? "WERO" : undefined;
}

export function reservationStatus(status: string): BookshopReservationStatus | undefined {
  const n = norm(status);
  if (n === "en attente") return "PENDING";
  if (n.startsWith("disponible") || n.startsWith("pret")) return "READY";
  if (n.startsWith("remis") || n.startsWith("recuper") || n.startsWith("livre") || n.startsWith("servi")) return "SERVED";
  if (n.startsWith("annul")) return "CANCELLED";
  return undefined;
}

export function sessionStatus(status: string): BookshopSessionStatus {
  const n = norm(status);
  return n === "validated" ? "VALIDATED" : "CLOSED";
}

/** Code-barres comme le catalogue le range : chiffres et lettres, sans espace ni tiret. */
export const normalizeCode = (code: string | null) => {
  const c = (code ?? "").replace(/[\s-]/g, "").toUpperCase().slice(0, 32);
  return c || null;
};

/** Libellé d'un livre dans le rapport de reprise : titre suivi du tome (« — Tome 2 », « — AT+NT »). */
export function bookTitle(title: string, volume: string | null): string {
  if (!volume) return title.slice(0, 255);
  const suffix = /^\d+$/.test(volume) ? `Tome ${volume}` : volume;
  return `${title} — ${suffix}`.slice(0, 255);
}

/** Tome d'eLib repris dans son champ (lot 8e) : « Tome 2 » ⇒ « 2 », une édition telle quelle. */
export function bookVolume(volume: string | null): string | null {
  const v = volume?.trim().replace(/^tome\s+(?=\d+$)/i, "");
  return v ? v.slice(0, 20) : null;
}

/**
 * Thème (lot 8c) : eLib mêlait le type du livre et son thème. « Pack » est porté par le livre et
 * « Standard » ne dit rien : les deux sont vidés, les vrais thèmes gardés.
 */
export function bookTheme(category: string | null): string | null {
  const c = category?.trim() ?? "";
  if (!c || /^(standard|pack)$/i.test(c)) return null;
  return c.slice(0, 60);
}

/**
 * Lots de réception (lot 8c) : les réceptions eLib de même date (jour), même origine et même note
 * forment un lot. Nom : la note, à défaut « origine — date ». Ordre des lots : première réception.
 */
export function receiptBatches<L extends { date: string; ownerId: number; note: string | null }>(lots: readonly L[], ownerName: (id: number) => string) {
  const groups = new Map<string, { date: string; ownerId: number; note: string | null; label: string; lots: L[] }>();
  for (const l of lots) {
    const date = l.date.slice(0, 10);
    const note = l.note?.trim() || null;
    const key = JSON.stringify([date, l.ownerId, note]);
    let g = groups.get(key);
    if (!g) {
      const [y, m, d] = date.split("-");
      g = { date, ownerId: l.ownerId, note, label: (note ?? `${ownerName(l.ownerId)} — ${d}/${m}/${y}`).slice(0, 120), lots: [] };
      groups.set(key, g);
    }
    g.lots.push(l);
  }
  return [...groups.values()];
}

/** Montant en euros arrondi au centime. */
export const money = (v: number) => toCents(v) / 100;
/** Un montant eLib qui a plus de deux décimales (écart d'arrondi Float → centimes). */
export const hasRounding = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) > 1e-6;

// ─── Anomalies ────────────────────────────────────────────────────────────────

export interface Anomaly {
  /** Bloquante : la bascule est refusée tant qu'elle existe. */
  blocking: boolean;
  code: string;
  message: string;
}

/**
 * Code repris pour chaque livre. Un code peut être partagé par plusieurs livres (erreur ou choix
 * d'éditeur, accepté par eLib comme par Koinonia) : chacun le garde, et le rapport le signale sans
 * bloquer la bascule — la caisse et le scanner demandent alors lequel.
 */
export function codeOwners(data: ElibData): { keep: Map<number, string | null>; anomalies: Anomaly[] } {
  const keep = new Map<number, string | null>();
  const groups = new Map<string, ElibData["books"]>();
  for (const b of [...data.books].sort((a, z) => a.id - z.id)) {
    const code = normalizeCode(b.code);
    keep.set(b.id, code);
    if (code) groups.set(code, [...(groups.get(code) ?? []), b]);
  }
  const anomalies: Anomaly[] = [];
  for (const [code, books] of groups) {
    if (books.length < 2) continue;
    anomalies.push({
      blocking: false,
      code: "SHARED_CODE",
      message: `Code ${code} partagé par ${books.map((b) => `« ${bookTitle(b.title, b.volume)} » (eLib n°${b.id})`).join(", ")} : chacun le garde, la caisse demandera lequel`,
    });
  }
  return { keep, anomalies };
}

/** Cohérence interne de l'export : références, valeurs inconnues, paiements. */
export function sourceAnomalies(data: ElibData): Anomaly[] {
  const out: Anomaly[] = [];
  const books = new Set(data.books.map((b) => b.id));
  const owners = new Set(data.owners.map((o) => o.id));
  const lots = new Map(data.lots.map((l) => [l.id, l]));
  const sales = new Set(data.sales.map((s) => s.id));
  const lines = new Set(data.saleLines.map((l) => l.id));
  const block = (code: string, message: string) => out.push({ blocking: true, code, message });
  const warn = (code: string, message: string) => out.push({ blocking: false, code, message });

  for (const p of data.packItems) if (!books.has(p.packId) || !books.has(p.bookId)) block("BROKEN_REF", `Pack eLib n°${p.packId} : livre n°${p.bookId} introuvable`);
  for (const l of data.lots) if (!books.has(l.bookId) || !owners.has(l.ownerId)) block("BROKEN_REF", `Réception eLib n°${l.id} : livre ou origine introuvable`);
  for (const a of data.adjustments) {
    const lot = a.lotId !== null ? lots.get(a.lotId) : undefined;
    if (!(a.bookId ?? lot?.bookId) || !(a.ownerId ?? lot?.ownerId)) block("BROKEN_REF", `Ajustement eLib n°${a.id} : livre ou origine introuvable`);
  }
  for (const s of data.sales) {
    if (buyerGender(s.gender) === undefined) warn("UNKNOWN_VALUE", `Vente eLib n°${s.id} : genre « ${s.gender} » inconnu, repris « Non renseigné »`);
    if (buyerAge(s.ageGroup) === undefined) warn("UNKNOWN_VALUE", `Vente eLib n°${s.id} : âge « ${s.ageGroup} » inconnu, repris « Non renseigné »`);
  }
  for (const l of data.saleLines) if (!sales.has(l.saleId) || !books.has(l.bookId)) block("BROKEN_REF", `Ligne de vente eLib n°${l.id} : vente ou livre introuvable`);
  for (const a of data.allocations) {
    const ownerId = a.ownerId ?? (a.lotId !== null ? lots.get(a.lotId)?.ownerId : undefined);
    if (!lines.has(a.lineId) || !books.has(a.bookId) || !ownerId || !owners.has(ownerId)) block("BROKEN_REF", `Allocation eLib n°${a.id} : ligne, livre ou origine introuvable`);
  }
  for (const p of data.payments) {
    if (!sales.has(p.saleId)) block("BROKEN_REF", `Paiement eLib n°${p.id} : vente introuvable`);
    if (paymentMethod(p.method) === "OTHER") warn("UNKNOWN_VALUE", `Paiement eLib n°${p.id} : moyen « ${p.method} » repris en « Autre »`);
  }
  for (const s of data.settlements) if (!owners.has(s.ownerId)) block("BROKEN_REF", `Reversement eLib n°${s.id} : origine introuvable`);
  for (const m of data.movements) {
    if (!movementType(m.type)) block("UNKNOWN_VALUE", `Mouvement eLib n°${m.id} : type « ${m.type} » inconnu`);
    if (!movementChannel(m.channel)) block("UNKNOWN_VALUE", `Mouvement eLib n°${m.id} : canal « ${m.channel} » inconnu`);
  }
  for (const r of data.reservations) if (!reservationStatus(r.status)) warn("UNKNOWN_VALUE", `Réservation eLib n°${r.id} : état « ${r.status} » repris « En attente »`);
  for (const s of data.sessions) if (s.status.toUpperCase() === "OPEN") block("OPEN_SESSION", `Session de caisse eLib n°${s.id} du ${s.date} encore ouverte : à clôturer dans eLib`);

  // Paiements et lignes de chaque vente.
  const linesTotal = new Map<number, number>();
  for (const l of data.saleLines) linesTotal.set(l.saleId, (linesTotal.get(l.saleId) ?? 0) + toCents(l.qty * l.unitPrice));
  const paid = new Map<number, number>();
  for (const p of data.payments) paid.set(p.saleId, (paid.get(p.saleId) ?? 0) + toCents(p.amount));
  for (const s of data.sales) {
    const t = linesTotal.get(s.id) ?? 0;
    const p = paid.get(s.id) ?? 0;
    if (t !== p) block("PAYMENT_MISMATCH", `Vente eLib n°${s.id} du ${s.date} : lignes ${(t / 100).toFixed(2)} €, paiements ${(p / 100).toFixed(2)} €`);
  }
  // Allocations de chaque ligne.
  const allocated = new Map<number, number>();
  for (const a of data.allocations) allocated.set(a.lineId, (allocated.get(a.lineId) ?? 0) + toCents(a.revenue));
  for (const l of data.saleLines) {
    const t = toCents(l.qty * l.unitPrice);
    const a = allocated.get(l.id) ?? 0;
    if (t !== a) out.push({ blocking: false, code: "ALLOCATION_MISMATCH", message: `Ligne de vente eLib n°${l.id} : ${(t / 100).toFixed(2)} € vendus, ${(a / 100).toFixed(2)} € répartis entre origines` });
  }

  // Arrondi d'un total : la somme des montants eLib (flottants) et celle des centimes repris.
  const ownerName = new Map(data.owners.map((o) => [o.id, o.name]));
  const dueFloat = new Map<number, number>();
  const dueCents = new Map<number, number>();
  for (const a of data.allocations) {
    const o = a.ownerId ?? (a.lotId !== null ? lots.get(a.lotId)?.ownerId : undefined);
    if (o === undefined) continue;
    dueFloat.set(o, (dueFloat.get(o) ?? 0) + a.due);
    dueCents.set(o, (dueCents.get(o) ?? 0) + toCents(a.due));
  }
  for (const [o, f] of dueFloat) {
    if (toCents(f) !== dueCents.get(o)) warn("ROUNDING_TOTAL", `Dû total à ${ownerName.get(o) ?? o} : eLib ${f.toFixed(2)} €, centimes repris ${((dueCents.get(o) ?? 0) / 100).toFixed(2)} €`);
  }

  if (data.pendingReviews) block("PENDING_REVIEW", `${data.pendingReviews} demande(s) de relecture en attente dans eLib : à traiter avant la bascule`);
  for (const [table, n] of Object.entries(data.ignored)) if (n) warn("NOT_IMPORTED", `Table ${table} : ${n} ligne(s) sans équivalent, non reprises`);
  return out;
}

/** Montants eLib à plus de deux décimales, un par un. */
export function roundingDiffs(data: ElibData): string[] {
  const out: string[] = [];
  const check = (what: string, v: number | null) => {
    if (v !== null && hasRounding(v)) out.push(`${what} : ${v} → ${money(v).toFixed(2)}`);
  };
  for (const b of data.books) check(`Prix du livre eLib n°${b.id}`, b.price);
  for (const l of data.lots) check(`Coût de la réception eLib n°${l.id}`, l.unitCost);
  for (const l of data.saleLines) check(`Prix de la ligne eLib n°${l.id}`, l.unitPrice);
  for (const a of data.allocations) {
    check(`Recette de l'allocation eLib n°${a.id}`, a.revenue);
    check(`Dû de l'allocation eLib n°${a.id}`, a.due);
  }
  for (const p of data.payments) check(`Paiement eLib n°${p.id}`, p.amount);
  for (const s of data.settlements) check(`Reversement eLib n°${s.id}`, s.amount);
  for (const m of data.movements) check(`Mouvement eLib n°${m.id}`, m.amount);
  return out;
}

// ─── Chiffres de contrôle (source) ────────────────────────────────────────────

/** Chiffres comparés entre eLib et Koinonia ; clés en identifiants eLib, montants en centimes. */
export interface Figures {
  counts: Record<string, number>;
  /** `livre|origine` → exemplaires en stock. */
  stock: Map<string, number>;
  /** jour → chiffre d'affaires. */
  revenueByDay: Map<string, number>;
  /** `jour|origine` → dû. */
  dueByDay: Map<string, number>;
  /** origine → reversé. */
  settled: Map<string, number>;
  /** origine → dû total − reversé. */
  remaining: Map<string, number>;
}

const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

export function sourceFigures(data: ElibData): Figures {
  const lots = new Map(data.lots.map((l) => [l.id, l]));
  const ownerOf = (a: { ownerId: number | null; lotId: number | null }) => a.ownerId ?? (a.lotId !== null ? lots.get(a.lotId)?.ownerId : undefined);
  const stock = new Map<string, number>();
  for (const l of data.lots) add(stock, `${l.bookId}|${l.ownerId}`, l.qty);
  for (const a of data.adjustments) {
    const lot = a.lotId !== null ? lots.get(a.lotId) : undefined;
    add(stock, `${a.bookId ?? lot?.bookId}|${a.ownerId ?? lot?.ownerId}`, a.delta);
  }
  for (const a of data.allocations) add(stock, `${a.bookId}|${ownerOf(a)}`, -a.qty);

  const saleDay = new Map(data.sales.map((s) => [s.id, s.date.slice(0, 10)]));
  const lineSale = new Map(data.saleLines.map((l) => [l.id, l.saleId]));
  const revenueByDay = new Map<string, number>();
  for (const l of data.saleLines) add(revenueByDay, saleDay.get(l.saleId) ?? "?", toCents(l.qty * l.unitPrice));
  const dueByDay = new Map<string, number>();
  const dueTotal = new Map<string, number>();
  for (const a of data.allocations) {
    const owner = String(ownerOf(a));
    add(dueByDay, `${saleDay.get(lineSale.get(a.lineId) ?? -1) ?? "?"}|${owner}`, toCents(a.due));
    add(dueTotal, owner, toCents(a.due));
  }
  const settled = new Map<string, number>();
  for (const s of data.settlements) add(settled, String(s.ownerId), toCents(s.amount));
  const remaining = new Map<string, number>();
  for (const o of data.owners) remaining.set(String(o.id), (dueTotal.get(String(o.id)) ?? 0) - (settled.get(String(o.id)) ?? 0));

  return {
    counts: {
      origines: data.owners.length,
      livres: data.books.length,
      "composants de packs": data.packItems.length,
      réceptions: data.lots.length,
      ajustements: data.adjustments.length,
      "sessions de caisse": data.sessions.length,
      ventes: data.sales.length,
      "lignes de vente": data.saleLines.length,
      allocations: data.allocations.length,
      paiements: data.payments.length,
      reversements: data.settlements.length,
      "mouvements de caisse": data.movements.length,
      "liens Metanoia": data.syncs.length,
      réservations: data.reservations.length,
      "sites d'éditeurs": data.publisherSites.length,
    },
    stock,
    revenueByDay,
    dueByDay,
    settled,
    remaining,
  };
}

// ─── Comparaison ──────────────────────────────────────────────────────────────

export interface ControlReport {
  ok: boolean;
  /** Écarts entre eLib et Koinonia, un par ligne. */
  differences: string[];
  anomalies: Anomaly[];
  rounding: string[];
  totals: { revenue: number; due: Record<string, number>; settled: Record<string, number>; remaining: Record<string, number> };
  counts: Record<string, { elib: number; koinonia: number }>;
}

/**
 * Compare les chiffres de la source et ceux relus dans Koinonia (déjà ramenés aux clés eLib).
 * Tout écart, toute anomalie bloquante ⇒ `ok: false`.
 */
export function compareFigures(source: Figures, target: Figures, anomalies: Anomaly[], rounding: string[], names: { book: (id: string) => string; origin: (id: string) => string }): ControlReport {
  const differences: string[] = [];
  const eur = (c: number) => `${(c / 100).toFixed(2)} €`;
  const diffMap = (label: string, a: Map<string, number>, b: Map<string, number>, fmt: (k: string) => string, unit: (v: number) => string) => {
    for (const k of [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x.localeCompare(y))) {
      const x = a.get(k) ?? 0;
      const y = b.get(k) ?? 0;
      if (x !== y) differences.push(`${label} ${fmt(k)} : eLib ${unit(x)}, Koinonia ${unit(y)}`);
    }
  };
  const counts: ControlReport["counts"] = {};
  for (const [k, v] of Object.entries(source.counts)) {
    const t = target.counts[k] ?? 0;
    counts[k] = { elib: v, koinonia: t };
    if (v !== t) differences.push(`Nombre de ${k} : eLib ${v}, Koinonia ${t}`);
  }
  const pair = (k: string) => {
    const [a, b] = k.split("|");
    return [a, b] as const;
  };
  diffMap("Stock", source.stock, target.stock, (k) => `de « ${names.book(pair(k)[0])} » (${names.origin(pair(k)[1])})`, String);
  diffMap("Chiffre d'affaires du", source.revenueByDay, target.revenueByDay, (k) => k, eur);
  diffMap("Dû du", source.dueByDay, target.dueByDay, (k) => `${pair(k)[0]} à ${names.origin(pair(k)[1])}`, eur);
  diffMap("Reversé à", source.settled, target.settled, names.origin, eur);
  diffMap("Solde dû à", source.remaining, target.remaining, names.origin, eur);

  const byOrigin = (m: Map<string, number>) => Object.fromEntries([...m].map(([k, v]) => [names.origin(k), v / 100]));
  const due = new Map<string, number>();
  for (const [k, v] of source.dueByDay) add(due, pair(k)[1], v);
  return {
    ok: differences.length === 0 && !anomalies.some((a) => a.blocking),
    differences,
    anomalies,
    rounding,
    totals: {
      revenue: [...source.revenueByDay.values()].reduce((a, v) => a + v, 0) / 100,
      due: byOrigin(due),
      settled: byOrigin(source.settled),
      remaining: byOrigin(source.remaining),
    },
    counts,
  };
}

/** Rapport lisible (Markdown) d'un passage. */
export function reportMarkdown(r: ControlReport, meta: { church: string; at: string; mode: string }): string {
  const lines = [
    `# Reprise eLib — ${meta.church}`,
    "",
    `Passage du ${meta.at} (${meta.mode}). Contrôles : **${r.ok ? "conformes" : "en écart"}**.`,
    "",
    "## Totaux eLib",
    "",
    `- Chiffre d'affaires : ${r.totals.revenue.toFixed(2)} €`,
    ...Object.keys(r.totals.remaining).map((o) => `- ${o} : dû ${(r.totals.due[o] ?? 0).toFixed(2)} €, reversé ${(r.totals.settled[o] ?? 0).toFixed(2)} €, solde ${r.totals.remaining[o].toFixed(2)} €`),
    "",
    "## Nombre d'éléments",
    "",
    "| Élément | eLib | Koinonia |",
    "|---|---:|---:|",
    ...Object.entries(r.counts).map(([k, v]) => `| ${k} | ${v.elib} | ${v.koinonia} |`),
    "",
    `## Écarts (${r.differences.length})`,
    "",
    ...(r.differences.length ? r.differences.map((d) => `- ${d}`) : ["Aucun."]),
    "",
    `## Anomalies (${r.anomalies.length})`,
    "",
    ...(r.anomalies.length ? r.anomalies.map((a) => `- ${a.blocking ? "**Bloquant** — " : ""}${a.message}`) : ["Aucune."]),
    "",
    `## Arrondis au centime (${r.rounding.length})`,
    "",
    ...(r.rounding.length ? r.rounding.map((d) => `- ${d}`) : ["Aucun."]),
    "",
  ];
  return lines.join("\n");
}
