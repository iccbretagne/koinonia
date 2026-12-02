/**
 * Répartition d'une vente entre origines (spec 097, lot 3) — fonctions pures, en centimes.
 *
 * Un livre vendu se prend dans les origines par priorité croissante ; dans une origine, les
 * réceptions les plus anciennes d'abord (leur part `reversePct` fait foi). Un pack se décompose
 * en ses livres, son prix réparti au prorata du prix catalogue des composants. Toute répartition
 * de montant utilise la méthode du plus fort reste : la somme des parts vaut toujours le total.
 */

export const toCents = (euros: number) => Math.round(euros * 100);
export const fromCents = (cents: number) => cents / 100;

/** Répartit `total` centimes au prorata de `weights` (plus fort reste ; somme exacte). */
export function prorateCents(total: number, weights: number[]): number[] {
  if (!weights.length) return [];
  const sum = weights.reduce((a, w) => a + Math.max(0, w), 0);
  const ws = sum > 0 ? weights.map((w) => Math.max(0, w)) : weights.map(() => 1);
  const wsum = sum > 0 ? sum : weights.length;
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const exact = ws.map((w) => (abs * w) / wsum);
  const parts = exact.map(Math.floor);
  let rest = abs - parts.reduce((a, p) => a + p, 0);
  const order = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    parts[i] += 1;
    rest -= 1;
  }
  return parts.map((p) => p * sign);
}

export interface OriginStock {
  originId: string;
  priority: number;
  name: string;
  /** Stock actuel de ce livre dans cette origine. */
  available: number;
  /** Réceptions de ce livre dans cette origine, les plus anciennes d'abord. */
  receipts: { quantity: number; reversePct: number }[];
  /** Part de l'origine, quand aucune réception ne couvre l'exemplaire (ajustement positif). */
  fallbackPct: number;
}

export interface Segment {
  originId: string;
  quantity: number;
  reversePct: number;
}

export class InsufficientStock extends Error {
  constructor(
    readonly bookId: string,
    readonly available: number
  ) {
    super("Stock insuffisant");
  }
}

/**
 * Exemplaires pris pour `want` unités d'un livre : par priorité, puis réceptions les plus
 * anciennes encore en stock (les `received − available` premiers exemplaires sont déjà partis).
 */
export function pickOrigins(bookId: string, want: number, origins: OriginStock[]): Segment[] {
  const sorted = [...origins].sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
  const total = sorted.reduce((a, o) => a + Math.max(0, o.available), 0);
  if (total < want) throw new InsufficientStock(bookId, total);
  const out: Segment[] = [];
  let remaining = want;
  for (const o of sorted) {
    if (remaining <= 0) break;
    let take = Math.min(Math.max(0, o.available), remaining);
    if (take <= 0) continue;
    remaining -= take;
    const received = o.receipts.reduce((a, r) => a + r.quantity, 0);
    let position = Math.max(0, received - o.available);
    const push = (quantity: number, reversePct: number) => {
      const last = out[out.length - 1];
      if (last && last.originId === o.originId && last.reversePct === reversePct) last.quantity += quantity;
      else out.push({ originId: o.originId, quantity, reversePct });
    };
    let cursor = 0;
    for (const r of o.receipts) {
      if (take <= 0) break;
      const end = cursor + r.quantity;
      if (position < end) {
        const n = Math.min(end - position, take);
        push(n, r.reversePct);
        take -= n;
        position += n;
      }
      cursor = end;
    }
    if (take > 0) push(take, o.receipts.length ? o.receipts[o.receipts.length - 1].reversePct : o.fallbackPct);
  }
  return out;
}

export interface Allocation extends Segment {
  bookId: string;
  /** Centimes. */
  revenue: number;
  /** Centimes dus à l'origine. */
  due: number;
}

const dueOf = (revenue: number, pct: number) => Math.round((revenue * pct) / 100) || 0;

/** Prix net d'une ligne, en centimes. */
export function lineTotalCents(unitPrice: number, quantity: number, discountPct: number): number {
  return Math.round((toCents(unitPrice) * quantity * (100 - discountPct)) / 100);
}

/**
 * Répartition d'une ligne : `components` = le livre lui-même (`perUnit` 1, poids indifférent) ou
 * les livres d'un pack (`perUnit` = quantité dans le pack, `weight` = prix catalogue × quantité).
 */
export function allocateLine(
  lineCents: number,
  quantity: number,
  components: { bookId: string; perUnit: number; weight: number }[],
  stock: (bookId: string) => OriginStock[]
): Allocation[] {
  const shares = prorateCents(lineCents, components.map((c) => c.weight));
  return components.flatMap((c, i) => {
    const segments = pickOrigins(c.bookId, c.perUnit * quantity, stock(c.bookId));
    const revenues = prorateCents(shares[i], segments.map((s) => s.quantity));
    return segments.map((s, j) => ({ ...s, bookId: c.bookId, revenue: revenues[j], due: dueOf(revenues[j], s.reversePct) }));
  });
}

/**
 * Avoir de `refund` unités d'une ligne de `quantity` unités : rend, livre par livre, les
 * exemplaires encore non rendus (les derniers pris d'abord), aux mêmes origines et parts.
 * `original` = allocations de la vente ; `remaining` = celles-ci diminuées des avoirs déjà faits.
 */
export function allocateRefund(
  lineCents: number,
  quantity: number,
  refund: number,
  original: (Segment & { bookId: string; revenue: number })[],
  remaining: (Segment & { bookId: string })[]
): Allocation[] {
  const refundCents = -Math.round((lineCents * refund) / quantity);
  const books = [...new Set(original.map((r) => r.bookId))];
  const shares = prorateCents(refundCents, books.map((b) => original.filter((r) => r.bookId === b).reduce((a, r) => a + r.revenue, 0)));
  return books.flatMap((bookId, i) => {
    // Exemplaires par unité de la ligne (1, ou la quantité de ce livre dans le pack).
    const perUnit = original.filter((r) => r.bookId === bookId).reduce((a, r) => a + r.quantity, 0) / quantity;
    let need = refund * perUnit;
    const segs: Segment[] = [];
    for (const r of remaining.filter((x) => x.bookId === bookId).reverse()) {
      if (need <= 0) break;
      const n = Math.min(r.quantity, need);
      if (n > 0) segs.push({ originId: r.originId, quantity: n, reversePct: r.reversePct });
      need -= n;
    }
    const revenues = prorateCents(shares[i], segs.map((s) => s.quantity));
    return segs.map((s, j) => ({ ...s, quantity: -s.quantity, bookId, revenue: revenues[j], due: dueOf(revenues[j], s.reversePct) }));
  });
}
