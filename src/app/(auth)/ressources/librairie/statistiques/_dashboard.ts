/**
 * Calculs du tableau de bord de la librairie (spec 097, lot 8b), repris d'eLib : filtres
 * croisés par clic, indicateurs, évolution avec tendance et prévision, pouls des réceptions,
 * stock faible et matrice croisée (« Data Studio »). Pur : aucun accès réseau ni base ; tous les
 * montants sont en centimes.
 */
import type { BookshopDashboardView } from "@/modules/bookshop";
import { BUYER_AGE_LABEL, BUYER_AGES, BUYER_GENDER_LABEL, BUYER_GENDERS, NO_MOMENT, PAYMENT_METHOD_LABEL, SERVICE_MOMENTS } from "@/modules/bookshop/schemas";

export type DashboardData = BookshopDashboardView;
type Sale = DashboardData["sales"][number];
type Book = DashboardData["books"][number];

export const DIMENSIONS = {
  moment: "Moment",
  age: "Âge",
  gender: "Genre",
  star: "S.T.A.R.",
  category: "Thème",
  publisher: "Maison d'édition",
  payment: "Paiement",
  origin: "Origine",
  weekday: "Jour",
  month: "Mois",
  book: "Livre",
} as const;
export type Dim = keyof typeof DIMENSIONS;
export type Filters = Partial<Record<Dim, string>>;
/** Dimensions proposées par la matrice (le livre y serait illisible). */
export const STUDIO_DIMS = (Object.keys(DIMENSIONS) as Dim[]).filter((d) => d !== "book");

export const METRICS = {
  revenue: "Chiffre d'affaires",
  qty: "Exemplaires",
  margin: "Marge église",
  tickets: "Tickets",
  avgBasket: "Panier moyen",
  pct: "Part du CA",
  marginRate: "Taux de marge",
  starPct: "Part S.T.A.R.",
  booksPerBasket: "Livres par panier",
} as const;
export type Metric = keyof typeof METRICS;
/** Format d'affichage d'une mesure. */
export const METRIC_KIND: Record<Metric, "money" | "count" | "percent" | "decimal"> = {
  revenue: "money",
  qty: "count",
  margin: "money",
  tickets: "count",
  avgBasket: "money",
  pct: "percent",
  marginRate: "percent",
  starPct: "percent",
  booksPerBasket: "decimal",
};

export const STUDIO_PRESETS: { label: string; rows: Dim; cols: Dim; metric: Metric }[] = [
  { label: "Moment × Âge", rows: "moment", cols: "age", metric: "revenue" },
  { label: "Thème × Genre", rows: "category", cols: "gender", metric: "qty" },
  { label: "Moment × Paiement", rows: "moment", cols: "payment", metric: "tickets" },
  { label: "Origine × Moment", rows: "origin", cols: "moment", metric: "revenue" },
  { label: "Jour × Moment", rows: "weekday", cols: "moment", metric: "revenue" },
  { label: "S.T.A.R. × Thème", rows: "star", cols: "category", metric: "qty" },
];

const NONE = "—";
export const WEEKDAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Ligne d'analyse : une allocation, livre vu comme vendu (pack entier) ou éclaté. */
export interface Row {
  sale: Sale;
  book: string;
  origin: string;
  qty: number;
  revenue: number;
  due: number;
}

export interface Context {
  data: DashboardData;
  books: Map<string, Book>;
  origins: Map<string, string>;
}

export function context(data: DashboardData): Context {
  return { data, books: new Map(data.books.map((b) => [b.id, b])), origins: new Map(data.origins.map((o) => [o.id, o.name])) };
}

/**
 * `explode` : un pack compte pour ses livres composants (comme « Éclater les packs » d'eLib) ;
 * sinon il compte pour un, son chiffre d'affaires restant réparti par origine.
 */
export function buildRows(data: DashboardData, explode: boolean): Row[] {
  const seenLine = new Set<number>();
  return data.facts.map((f) => {
    const line = data.lines[f.l];
    const sameBook = f.sold === f.b;
    let qty = f.q;
    if (!explode && !sameBook) {
      // Pack non éclaté : sa quantité est portée par la première allocation de la ligne.
      qty = seenLine.has(f.l) ? 0 : line.q;
      seenLine.add(f.l);
    }
    return { sale: data.sales[f.s], book: explode ? f.b : f.sold, origin: f.o, qty, revenue: f.r, due: f.d };
  });
}

function weekday(day: string): number {
  return (new Date(`${day}T12:00:00.000Z`).getUTCDay() + 6) % 7;
}

/** Clé d'une ligne pour une dimension (« — » = non renseigné). */
export function keyOf(row: Row, dim: Dim, ctx: Context): string {
  const s = row.sale;
  switch (dim) {
    case "moment":
      return s.moment?.trim() || NO_MOMENT;
    case "age":
      return s.age ?? NONE;
    case "gender":
      return s.gender ?? NONE;
    case "star":
      return s.star === true ? "STAR" : s.star === false ? "NON_STAR" : NONE;
    case "payment":
      return s.payment ?? NONE;
    case "origin":
      return row.origin;
    case "category":
      return ctx.books.get(row.book)?.category?.trim() || NONE;
    case "publisher":
      return ctx.books.get(row.book)?.publisher?.trim() || NONE;
    case "weekday":
      return String(weekday(s.day));
    case "month":
      return s.day.slice(0, 7);
    case "book":
      return row.book;
  }
}

export function labelOf(dim: Dim, key: string, ctx: Context): string {
  if (key === NONE) return dim === "category" ? "Sans thème" : dim === "publisher" ? "Éditeur inconnu" : "Non renseigné";
  switch (dim) {
    case "age":
      return BUYER_AGE_LABEL[key as keyof typeof BUYER_AGE_LABEL] ?? key;
    case "gender":
      return BUYER_GENDER_LABEL[key as keyof typeof BUYER_GENDER_LABEL] ?? key;
    case "star":
      return key === "STAR" ? "S.T.A.R." : "Non S.T.A.R.";
    case "payment":
      return PAYMENT_METHOD_LABEL[key as keyof typeof PAYMENT_METHOD_LABEL] ?? key;
    case "origin":
      return ctx.origins.get(key) ?? "Origine supprimée";
    case "weekday":
      return WEEKDAYS[Number(key)] ?? key;
    case "month":
      return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
    case "book":
      return ctx.books.get(key)?.title ?? "Livre supprimé";
    default:
      return key;
  }
}

/** Ordre naturel des valeurs d'une dimension (sinon : CA décroissant). */
function naturalOrder(dim: Dim): string[] | null {
  switch (dim) {
    case "moment":
      return [...SERVICE_MOMENTS];
    case "age":
      return [...BUYER_AGES, NONE];
    case "gender":
      // « Couple » n'est plus proposé (lot 8f) mais reste lisible sur les ventes passées.
      return [...BUYER_GENDERS, "COUPLE", NONE];
    case "star":
      return ["STAR", "NON_STAR", NONE];
    case "weekday":
      return ["0", "1", "2", "3", "4", "5", "6"];
    default:
      return null;
  }
}

export function applyFilters(rows: Row[], filters: Filters, ctx: Context, except?: Dim): Row[] {
  const active = (Object.entries(filters) as [Dim, string | undefined][]).filter(([d, v]) => v !== undefined && d !== except);
  if (!active.length) return rows;
  return rows.filter((r) => active.every(([d, v]) => keyOf(r, d, ctx) === v));
}

export interface Agg {
  revenue: number;
  due: number;
  qty: number;
  tickets: number;
  starTickets: number;
}

export function aggregate(rows: Row[]): Agg {
  let revenue = 0;
  let due = 0;
  let qty = 0;
  const tickets = new Set<string>();
  const star = new Set<string>();
  for (const r of rows) {
    revenue += r.revenue;
    due += r.due;
    qty += r.qty;
    if (!r.sale.refund) {
      tickets.add(r.sale.id);
      if (r.sale.star) star.add(r.sale.id);
    }
  }
  return { revenue, due, qty, tickets: tickets.size, starTickets: star.size };
}

/** Valeur d'une mesure ; `total` = CA de référence pour « Part du CA ». */
export function metricValue(a: Agg, metric: Metric, total: number): number {
  switch (metric) {
    case "revenue":
      return a.revenue;
    case "qty":
      return a.qty;
    case "margin":
      return a.revenue - a.due;
    case "tickets":
      return a.tickets;
    case "avgBasket":
      return a.tickets ? a.revenue / a.tickets : 0;
    case "pct":
      return total ? a.revenue / total : 0;
    case "marginRate":
      return a.revenue ? (a.revenue - a.due) / a.revenue : 0;
    case "starPct":
      return a.tickets ? a.starTickets / a.tickets : 0;
    case "booksPerBasket":
      return a.tickets ? a.qty / a.tickets : 0;
  }
}

export interface Slice extends Agg {
  key: string;
  label: string;
}

/** Répartition selon une dimension, dans l'ordre naturel ou par CA décroissant. */
export function breakdown(rows: Row[], dim: Dim, ctx: Context): Slice[] {
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = keyOf(r, dim, ctx);
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  const slices = [...groups].map(([key, g]) => ({ key, label: labelOf(dim, key, ctx), ...aggregate(g) }));
  const order = naturalOrder(dim);
  if (order) {
    const rank = (k: string) => (order.indexOf(k) === -1 ? order.length : order.indexOf(k));
    return slices.sort((a, b) => rank(a.key) - rank(b.key) || b.revenue - a.revenue);
  }
  if (dim === "month") return slices.sort((a, b) => a.key.localeCompare(b.key));
  return slices.sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label));
}

// ─── Indicateurs ────────────────────────────────────────────────────────────

export function kpis(rows: Row[], data: DashboardData) {
  const a = aggregate(rows);
  return {
    revenue: a.revenue,
    sales: a.tickets,
    qty: a.qty,
    due: a.due,
    margin: a.revenue - a.due,
    marginRate: a.revenue ? (a.revenue - a.due) / a.revenue : 0,
    basket: a.tickets ? a.revenue / a.tickets : 0,
    pricePerBook: a.qty ? a.revenue / a.qty : 0,
    booksPerBasket: a.tickets ? a.qty / a.tickets : 0,
    stockValue: data.stock.value,
    stockUnits: data.stock.units,
    lowStock: data.stock.low,
  };
}

// ─── Évolution, tendance et prévision ───────────────────────────────────────

export type Granularity = "day" | "week" | "month";
const MAX_BUCKETS: Record<Granularity, number> = { day: 45, week: 52, month: 24 };

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Granularité « Auto » d'eLib : jour jusqu'à 14 jours, semaine jusqu'à 90, mois au-delà. */
export function autoGranularity(from: string, to: string): Granularity {
  const span = daysBetween(from, to) + 1;
  return span <= 14 ? "day" : span <= 90 ? "week" : "month";
}

function bucketOf(day: string, g: Granularity): string {
  if (g === "day") return day;
  if (g === "month") return day.slice(0, 7);
  return addDays(day, -weekday(day)); // lundi de la semaine
}

export function bucketLabel(key: string, g: Granularity): string {
  if (g === "month") return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`;
  const [, m, d] = key.split("-");
  return g === "week" ? `sem. ${d}/${m}` : `${d}/${m}`;
}

export interface Bucket {
  key: string;
  label: string;
  revenue: number;
  qty: number;
  byOrigin: Record<string, number>;
  /** Valeur du stock en fin de période (prix de vente actuel). */
  stockValue: number | null;
  stockUnits: number | null;
  /** Moyenne mobile sur trois périodes. */
  trend: number;
}
export interface Forecast {
  label: string;
  revenue: number;
  low: number;
  high: number;
  note: string;
}

export function evolution(rows: Row[], data: DashboardData, g: Granularity): { buckets: Bucket[]; forecast: Forecast | null } {
  const keys: string[] = [];
  for (let day = data.period.from; day <= data.period.to; day = addDays(day, 1)) {
    const k = bucketOf(day, g);
    if (keys[keys.length - 1] !== k) keys.push(k);
  }
  const visible = keys.slice(-MAX_BUCKETS[g]);
  const map = new Map<string, Bucket>(visible.map((key) => [key, { key, label: bucketLabel(key, g), revenue: 0, qty: 0, byOrigin: {}, stockValue: null, stockUnits: null, trend: 0 }]));
  for (const r of rows) {
    const b = map.get(bucketOf(r.sale.day, g));
    if (!b) continue;
    b.revenue += r.revenue;
    b.qty += r.qty;
    b.byOrigin[r.origin] = (b.byOrigin[r.origin] ?? 0) + r.revenue;
  }
  for (const s of data.stockSeries) {
    const b = map.get(bucketOf(s.day, g));
    if (b) {
      // Série croissante : la dernière valeur du seau est celle de son dernier jour.
      b.stockValue = s.value;
      b.stockUnits = s.units;
    }
  }
  const buckets = [...map.values()];
  buckets.forEach((b, i) => {
    const slice = buckets.slice(Math.max(0, i - 2), i + 1);
    b.trend = Math.round(slice.reduce((a, x) => a + x.revenue, 0) / slice.length);
  });
  return { buckets, forecast: forecastNext(buckets, data, g, rows) };
}

/**
 * Prévision de la période suivante, mêmes étapes qu'eLib : moyenne pondérée des quatre dernières
 * périodes et pente, corrélation stock en début de période → CA, vélocité par livre × stock
 * disponible, saisonnalité du même mois les années passées, plafond du stock, fourchette tirée de
 * la volatilité des huit dernières périodes.
 */
export function forecastNext(buckets: Bucket[], data: DashboardData, g: Granularity, rows: Row[]): Forecast | null {
  if (buckets.length < 2) return null;
  const tail = buckets.slice(-4);
  const weightSum = tail.reduce((a, _, i) => a + i + 1, 0);
  const weighted = tail.reduce((a, b, i) => a + b.revenue * (i + 1), 0) / weightSum;
  const slope = (tail[tail.length - 1].revenue - tail[0].revenue) / (tail.length - 1);
  const base = Math.max(0, weighted + slope * 0.25);
  const notes: string[] = [];

  const pairs = buckets.filter((b) => b.stockValue !== null).map((b) => ({ sStart: b.stockValue! + b.revenue, r: b.revenue }));
  const currentStock = data.stock.value;
  let macro = base;
  if (pairs.length >= 3) {
    const n = pairs.length;
    const mS = pairs.reduce((a, p) => a + p.sStart, 0) / n;
    const mR = pairs.reduce((a, p) => a + p.r, 0) / n;
    let cov = 0;
    let vS = 0;
    let vR = 0;
    for (const p of pairs) {
      cov += (p.sStart - mS) * (p.r - mR);
      vS += (p.sStart - mS) ** 2;
      vR += (p.r - mR) ** 2;
    }
    const pearson = vS > 0 && vR > 0 ? cov / Math.sqrt(vS * vR) : 0;
    if (pearson > 0.15) {
      const beta = cov / vS;
      const predicted = Math.max(0, mR - beta * mS + beta * currentStock);
      const w = Math.min(0.55, pearson * pearson);
      macro = (1 - w) * base + w * predicted;
      notes.push(`Corr. +${Math.round(pearson * 100)} %`);
    }
  }

  const periodDays = g === "day" ? 1 : g === "week" ? 7 : 30.4;
  const fast = new Map(restockPulse(data).map((p) => [p.bookId, p.velocityPerWeek / 7]));
  let bottomUp = 0;
  for (const b of data.books) {
    if (b.isPack || !b.active || b.stock <= 0) continue;
    const daily = fast.get(b.id) ?? b.sold30 / 30;
    if (daily > 0) bottomUp += Math.min(b.stock, daily * periodDays) * b.price;
  }
  let value = macro;
  if (bottomUp > 0) {
    value = 0.6 * macro + 0.4 * bottomUp;
    notes.push("Vélocité stock");
  }

  const nextDay = addDays(data.period.to, Math.ceil(periodDays));
  const nextYear = Number(nextDay.slice(0, 4));
  const nextMonth = nextDay.slice(5, 7);
  const prior = data.monthly.filter((m) => Number(m.month.slice(0, 4)) < nextYear && m.revenue > 0);
  const same = prior.filter((m) => m.month.slice(5, 7) === nextMonth);
  if (same.length && prior.length >= 6) {
    const avgAll = prior.reduce((a, m) => a + m.revenue, 0) / prior.length;
    const avgSame = same.reduce((a, m) => a + m.revenue, 0) / same.length;
    if (avgAll > 0) {
      const idx = Math.min(1.35, Math.max(0.7, avgSame / avgAll));
      value *= 0.65 + 0.35 * idx;
      notes.push(`Saison ×${idx.toFixed(2).replace(".", ",")}`);
    }
  }

  if (currentStock > 0 && value > currentStock) {
    value = currentStock;
    notes.push("Plafonné au stock");
  } else if (currentStock <= 0 && data.stock.units <= 0) {
    value = 0;
    notes.push("Stock épuisé");
  }

  const vol = buckets.slice(-8).map((b) => b.revenue);
  const mean = vol.reduce((a, v) => a + v, 0) / vol.length;
  const half = Math.sqrt(vol.reduce((a, v) => a + (v - mean) ** 2, 0) / vol.length) * 0.75;
  value = Math.max(0, Math.round(value));
  if (value <= 0 && !rows.length) return null;
  const high = Math.round(value + half);
  return {
    label: "Prév. +1",
    revenue: value,
    low: Math.max(0, Math.round(value - half)),
    high: currentStock > 0 ? Math.min(currentStock, high) : high,
    note: notes.length ? notes.join(" · ") : "Tendance pondérée",
  };
}

// ─── Stock ──────────────────────────────────────────────────────────────────

export interface Pulse {
  bookId: string;
  title: string;
  stock: number;
  restockDay: string;
  restockQty: number;
  sold: number;
  days: number;
  sellThroughPct: number;
  velocityPerWeek: number;
}

/** « Pouls des restocks » d'eLib : vélocité depuis la dernière réception. */
export function restockPulse(data: DashboardData): Pulse[] {
  const out: Pulse[] = [];
  for (const b of data.books) {
    if (b.isPack || !b.active || !b.restock || b.soldSinceRestock <= 0) continue;
    // Une réception d'un exemplaire vendu une fois gonflerait la vélocité (règle d'eLib).
    if (b.restock.qty < 2 && b.soldSinceRestock < 2) continue;
    const days = Math.max(1, daysBetween(b.restock.day, data.today) + 1);
    out.push({
      bookId: b.id,
      title: b.title,
      stock: b.stock,
      restockDay: b.restock.day,
      restockQty: b.restock.qty,
      sold: b.soldSinceRestock,
      days,
      sellThroughPct: b.restock.qty > 0 ? Math.round((b.soldSinceRestock / b.restock.qty) * 100) : 0,
      velocityPerWeek: Math.round((b.soldSinceRestock / days) * 70) / 10,
    });
  }
  return out.sort((a, b) => b.velocityPerWeek - a.velocityPerWeek || b.sellThroughPct - a.sellThroughPct);
}

/** Stock faible : seuil, ventes sur 30 jours et autonomie estimée en jours. */
export function lowStock(data: DashboardData) {
  return data.books
    .filter((b) => b.active && !b.isPack && b.stock <= b.minStock)
    .map((b) => ({ bookId: b.id, title: b.title, stock: b.stock, minStock: b.minStock, sold30: b.sold30, daysLeft: b.sold30 > 0 ? Math.round(b.stock / (b.sold30 / 30)) : null }))
    .sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || a.stock - b.stock);
}

// ─── Matrice croisée ────────────────────────────────────────────────────────

export interface Matrix {
  rows: { key: string; label: string }[];
  cols: { key: string; label: string }[];
  cells: number[][];
  rowTotals: number[];
  colTotals: number[];
  total: number;
  max: number;
}

export function matrix(rows: Row[], rowDim: Dim, colDim: Dim, metric: Metric, ctx: Context): Matrix {
  const totalRevenue = aggregate(rows).revenue;
  const rs = breakdown(rows, rowDim, ctx);
  const cs = breakdown(rows, colDim, ctx);
  const cellRows = new Map<string, Row[]>();
  for (const r of rows) {
    const k = `${keyOf(r, rowDim, ctx)}\u0000${keyOf(r, colDim, ctx)}`;
    const g = cellRows.get(k);
    if (g) g.push(r);
    else cellRows.set(k, [r]);
  }
  const cells = rs.map((r) => cs.map((c) => metricValue(aggregate(cellRows.get(`${r.key}\u0000${c.key}`) ?? []), metric, totalRevenue)));
  return {
    rows: rs.map(({ key, label }) => ({ key, label })),
    cols: cs.map(({ key, label }) => ({ key, label })),
    cells,
    rowTotals: rs.map((r) => metricValue(r, metric, totalRevenue)),
    colTotals: cs.map((c) => metricValue(c, metric, totalRevenue)),
    total: metricValue(aggregate(rows), metric, totalRevenue),
    max: Math.max(0, ...cells.flat()),
  };
}

export function formatMetric(v: number, metric: Metric): string {
  switch (METRIC_KIND[metric]) {
    case "money":
      return (v / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
    case "percent":
      return `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
    case "decimal":
      return v.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
    case "count":
      return v.toLocaleString("fr-FR");
  }
}

/** Export CSV de la matrice (séparateur « ; », nombres à la française, BOM pour Excel). */
export function matrixCsv(m: Matrix, rowDim: Dim, colDim: Dim, metric: Metric): string {
  const kind = METRIC_KIND[metric];
  const num = (v: number) => {
    const x = kind === "money" ? v / 100 : kind === "percent" ? v * 100 : v;
    return String(Math.round(x * 100) / 100).replace(".", ",");
  };
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [
    [`${DIMENSIONS[rowDim]} \\ ${DIMENSIONS[colDim]} (${METRICS[metric]})`, ...m.cols.map((c) => c.label), "Total"].map(esc).join(";"),
    ...m.rows.map((r, i) => [esc(r.label), ...m.cells[i].map(num), num(m.rowTotals[i])].join(";")),
    ["Total", ...m.colTotals.map(num), num(m.total)].join(";"),
  ];
  return `﻿${lines.join("\r\n")}\r\n`;
}
