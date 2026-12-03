/**
 * Analyseur du dump eLib (spec 097, lot 2) : « eLib Database Handover Export », une instruction
 * `INSERT INTO \`table\` (\`col\`, …) VALUES (…);` par ligne. Pur : texte → structure typée.
 */

export type SqlValue = string | number | null;
export type SqlRow = Record<string, SqlValue>;

/** Valeurs d'une liste `VALUES (…)` : chaînes à échappement MySQL, nombres, NULL, TRUE/FALSE. */
export function parseValues(src: string): SqlValue[] {
  const out: SqlValue[] = [];
  let i = 0;
  const n = src.length;
  const skip = () => {
    while (i < n && /[\s,]/.test(src[i])) i++;
  };
  skip();
  while (i < n) {
    if (src[i] === "'") {
      let v = "";
      i++;
      for (;;) {
        if (i >= n) throw new Error("Chaîne non terminée");
        const c = src[i];
        if (c === "\\") {
          const e = src[i + 1];
          v += e === "n" ? "\n" : e === "r" ? "\r" : e === "t" ? "\t" : e === "0" ? "\0" : e === "Z" ? "\x1a" : e;
          i += 2;
        } else if (c === "'" && src[i + 1] === "'") {
          v += "'";
          i += 2;
        } else if (c === "'") {
          i++;
          break;
        } else {
          v += c;
          i++;
        }
      }
      out.push(v);
    } else {
      const m = /^[^,]+/.exec(src.slice(i));
      const tok = (m?.[0] ?? "").trim();
      i += m?.[0].length ?? 1;
      const up = tok.toUpperCase();
      if (up === "NULL") out.push(null);
      else if (up === "TRUE") out.push(1);
      else if (up === "FALSE") out.push(0);
      else if (/^-?\d+(\.\d+)?(e[-+]?\d+)?$/i.test(tok)) out.push(Number(tok));
      else throw new Error(`Valeur inattendue : ${tok.slice(0, 40)}`);
    }
    skip();
  }
  return out;
}

const INSERT = /^INSERT INTO `([a-z_]+)` \(([^)]*)\) VALUES \((.*)\);\s*$/;

/** Toutes les lignes du dump, par table. */
export function parseDump(sql: string): Map<string, SqlRow[]> {
  const tables = new Map<string, SqlRow[]>();
  for (const raw of sql.split(/\r?\n/)) {
    if (!raw.startsWith("INSERT INTO")) continue;
    const m = INSERT.exec(raw);
    if (!m) throw new Error(`Instruction non reconnue : ${raw.slice(0, 80)}`);
    const cols = m[2].split(",").map((c) => c.trim().replace(/`/g, ""));
    const vals = parseValues(m[3]);
    if (vals.length !== cols.length) throw new Error(`Table ${m[1]} : ${cols.length} colonnes, ${vals.length} valeurs`);
    const row: SqlRow = {};
    cols.forEach((c, k) => (row[c] = vals[k]));
    const list = tables.get(m[1]) ?? [];
    list.push(row);
    tables.set(m[1], list);
  }
  return tables;
}

// ─── Structure typée ──────────────────────────────────────────────────────────

const str = (v: SqlValue) => (v === null || v === undefined ? null : String(v));
const txt = (v: SqlValue) => {
  const s = str(v)?.trim();
  return s ? s : null;
};
const num = (v: SqlValue) => (v === null || v === undefined || v === "" ? null : Number(v));
const int = (v: SqlValue) => Math.trunc(num(v) ?? 0);
const bool = (v: SqlValue) => v === 1 || v === "1" || v === "true";

export interface ElibData {
  owners: { id: number; name: string; kind: string; reversePct: number; priority: number }[];
  books: {
    id: number;
    code: string | null;
    title: string;
    subtitle: string | null;
    series: string | null;
    volume: string | null;
    author: string | null;
    publisher: string | null;
    imageUrl: string | null;
    description: string | null;
    category: string | null;
    price: number;
    minStock: number;
    isPack: boolean;
    active: boolean;
  }[];
  packItems: { packId: number; bookId: number; qty: number }[];
  lots: { id: number; bookId: number; ownerId: number; date: string; qty: number; unitCost: number | null; reversePct: number | null; note: string | null }[];
  adjustments: { id: number; lotId: number | null; bookId: number | null; ownerId: number | null; date: string; delta: number; reason: string | null }[];
  sessions: {
    id: number;
    date: string;
    moment: string | null;
    openedBy: string | null;
    openedAt: string | null;
    closedBy: string | null;
    closedAt: string | null;
    status: string;
    openingCash: number;
    expectedCash: number | null;
    countedCash: number | null;
    discrepancy: number | null;
    discrepancyReason: string | null;
  }[];
  sales: { id: number; date: string; note: string | null; userName: string | null; gender: string | null; ageGroup: string | null; moment: string | null; isStar: boolean; sessionId: number | null }[];
  saleLines: { id: number; saleId: number; bookId: number; qty: number; unitPrice: number }[];
  allocations: { id: number; lineId: number; bookId: number; lotId: number | null; ownerId: number | null; qty: number; revenue: number; due: number; date: string }[];
  payments: { id: number; saleId: number; method: string; amount: number }[];
  settlements: { id: number; ownerId: number; date: string; note: string | null; amount: number }[];
  movements: { id: number; date: string; userName: string | null; type: string; channel: string; amount: number; note: string | null }[];
  syncs: { date: string; externalId: number | null; externalUrl: string | null; note: string | null }[];
  reservations: { id: number; name: string; phone: string | null; title: string; date: string; note: string | null; qty: number; status: string; createdAt: string; bookId: number | null }[];
  publisherSites: { publisher: string; url: string; engine: string; active: boolean }[];
  users: { name: string }[];
  /** Tables présentes mais sans équivalent : nombre de lignes. */
  ignored: Record<string, number>;
  /** Demandes de relecture encore en attente. */
  pendingReviews: number;
}

const IGNORED = ["dropdown_options", "app_settings", "devices", "audit_logs", "review_requests"];

export function toElibData(tables: Map<string, SqlRow[]>): ElibData {
  const t = (name: string) => tables.get(name) ?? [];
  return {
    owners: t("owners").map((r) => ({ id: int(r.id), name: String(r.name), kind: String(r.kind ?? ""), reversePct: num(r.reverse_pct) ?? 100, priority: int(r.priority ?? 1) })),
    books: t("books").map((r) => ({
      id: int(r.id),
      code: txt(r.code),
      title: String(r.title).trim(),
      subtitle: txt(r.subtitle),
      series: txt(r.series),
      volume: txt(r.volume),
      author: txt(r.author),
      publisher: txt(r.publisher),
      imageUrl: txt(r.image_url),
      description: txt(r.description),
      category: txt(r.category),
      price: num(r.price) ?? 0,
      minStock: int(r.min_stock ?? 2),
      isPack: bool(r.is_pack),
      active: r.active === null ? true : bool(r.active),
    })),
    packItems: t("pack_items").map((r) => ({ packId: int(r.pack_id), bookId: int(r.book_id), qty: int(r.qty ?? 1) })),
    lots: t("lots").map((r) => ({ id: int(r.id), bookId: int(r.book_id), ownerId: int(r.owner_id), date: String(r.date), qty: int(r.qty_in), unitCost: num(r.unit_cost), reversePct: num(r.reverse_pct), note: txt(r.note) })),
    adjustments: t("adjustments").map((r) => ({
      id: int(r.id),
      lotId: r.lot_id === null ? null : int(r.lot_id),
      bookId: r.book_id === null ? null : int(r.book_id),
      ownerId: r.owner_id === null ? null : int(r.owner_id),
      date: String(r.date),
      delta: int(r.delta),
      reason: txt(r.reason),
    })),
    sessions: t("service_sessions").map((r) => ({
      id: int(r.id),
      date: String(r.date),
      moment: txt(r.service_moment),
      openedBy: txt(r.opened_by),
      openedAt: txt(r.opened_at),
      closedBy: txt(r.closed_by),
      closedAt: txt(r.closed_at),
      status: String(r.status ?? "OPEN"),
      openingCash: num(r.opening_cash) ?? 0,
      expectedCash: num(r.expected_cash),
      countedCash: num(r.counted_cash),
      discrepancy: num(r.cash_discrepancy),
      discrepancyReason: txt(r.discrepancy_reason),
    })),
    sales: t("sales").map((r) => ({
      id: int(r.id),
      date: String(r.date),
      note: txt(r.note),
      userName: txt(r.user_name),
      gender: txt(r.customer_gender),
      ageGroup: txt(r.customer_age_group),
      moment: txt(r.service_moment),
      isStar: bool(r.is_star),
      sessionId: r.session_id === null || r.session_id === undefined ? null : int(r.session_id),
    })),
    saleLines: t("sale_lines").map((r) => ({ id: int(r.id), saleId: int(r.sale_id), bookId: int(r.book_id), qty: int(r.qty), unitPrice: num(r.unit_price) ?? 0 })),
    allocations: t("allocations").map((r) => ({
      id: int(r.id),
      lineId: int(r.line_id),
      bookId: int(r.book_id),
      lotId: r.lot_id === null ? null : int(r.lot_id),
      ownerId: r.owner_id === null ? null : int(r.owner_id),
      qty: int(r.qty),
      revenue: num(r.revenue) ?? 0,
      due: num(r.due) ?? 0,
      date: String(r.date),
    })),
    payments: t("sale_payments").map((r) => ({ id: int(r.id), saleId: int(r.sale_id), method: String(r.payment), amount: num(r.amount) ?? 0 })),
    settlements: t("settlements").map((r) => ({ id: int(r.id), ownerId: int(r.owner_id), date: String(r.date), note: txt(r.note), amount: num(r.amount) ?? 0 })),
    movements: t("cash_movements").map((r) => ({ id: int(r.id), date: String(r.date), userName: txt(r.user_name), type: String(r.type), channel: String(r.channel), amount: num(r.amount) ?? 0, note: txt(r.note) })),
    syncs: t("daily_sales_sync").map((r) => ({ date: String(r.date), externalId: num(r.external_sale_id), externalUrl: txt(r.external_url), note: txt(r.note) })),
    reservations: t("reservations").map((r) => ({
      id: int(r.id),
      name: String(r.name),
      phone: txt(r.phone),
      title: String(r.title),
      date: String(r.date),
      note: txt(r.note),
      qty: int(r.qty ?? 1),
      status: String(r.status),
      createdAt: String(r.created_at),
      bookId: r.book_id === null || r.book_id === undefined ? null : int(r.book_id),
    })),
    publisherSites: t("publisher_websites").map((r) => ({ publisher: String(r.publisher), url: String(r.website_url), engine: String(r.engine_type ?? "shopify"), active: r.active === null ? true : bool(r.active) })),
    users: t("users").map((r) => ({ name: String(r.name) })),
    ignored: Object.fromEntries(IGNORED.map((name) => [name, t(name).length])),
    pendingReviews: t("review_requests").filter((r) => String(r.status ?? "PENDING") === "PENDING").length,
  };
}

export const parseElib = (sql: string) => toElibData(parseDump(sql));
