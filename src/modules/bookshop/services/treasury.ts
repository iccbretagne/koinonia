/**
 * Trésorerie de la librairie (spec 097, lot 4) : somme due à chaque origine, reversements,
 * soldes de la caisse (espèces, Wero), remises et apports, journées et lien Metanoia. Rien n'est
 * stocké : tout se recalcule à la lecture, en centimes. La trésorerie de l'église **lit** les
 * remises et reversements posés sur un de ses comptes (ADR-0027) ; ce module ne l'importe jamais.
 */
import type { BookshopCashChannel, BookshopPaymentMethod } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { parisParts } from "@/lib/paris-time";
import type { CashMovementInput, DailySyncInput, SettlementInput } from "../schemas";
import { fromCents, toCents } from "./allocation";

const c = (v: unknown) => toCents(Number(v ?? 0));
const day = (d: Date) => d.toISOString().slice(0, 10);
const dateOf = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

// ─── Calcul pur ───────────────────────────────────────────────────────────────

export interface TreasuryFigures {
  /** Règlements de ventes par moyen, avoirs déduits (centimes). */
  payments: Partial<Record<BookshopPaymentMethod, number>>;
  /** Σ écarts de clôture (comptées − attendues), centimes. */
  discrepancies: number;
  /** Mouvements par type et canal, centimes. */
  movements: { type: "REMIT" | "TOP_UP"; channel: BookshopCashChannel; cents: number }[];
  /** Reversements payés depuis la caisse de la librairie, par moyen, centimes. */
  settledFromCash: Partial<Record<BookshopPaymentMethod, number>>;
}

/** Solde de la librairie par canal (espèces, Wero), en centimes. */
export function libraryBalances(f: TreasuryFigures): Record<BookshopCashChannel, number> {
  const out: Record<BookshopCashChannel, number> = { CASH: 0, WERO: 0 };
  for (const ch of ["CASH", "WERO"] as const) {
    out[ch] = (f.payments[ch] ?? 0) - (f.settledFromCash[ch] ?? 0);
    for (const m of f.movements) if (m.channel === ch) out[ch] += m.type === "TOP_UP" ? m.cents : -m.cents;
  }
  out.CASH += f.discrepancies;
  return out;
}

// ─── Lecture ──────────────────────────────────────────────────────────────────

const settlementSelect = {
  id: true,
  date: true,
  amount: true,
  method: true,
  note: true,
  treasuryAccountId: true,
  createdAt: true,
  origin: { select: { id: true, name: true } },
  treasuryAccount: { select: { name: true } },
  createdBy: { select: { name: true } },
} as const;
const movementSelect = {
  id: true,
  date: true,
  type: true,
  channel: true,
  amount: true,
  note: true,
  treasuryAccountId: true,
  createdAt: true,
  treasuryAccount: { select: { name: true } },
  createdBy: { select: { name: true } },
  createdByName: true,
} as const;

export async function treasuryOverview(churchId: string, { days = 60, now = new Date() } = {}) {
  const live = { churchId, deletedAt: null };
  const since = new Date(now.getTime() - days * 86_400_000);
  const [payments, sessions, movements, cashSettled, due, settled, origins, settlementRows, movementRows, sales, syncs] = await Promise.all([
    prisma.bookshopSalePayment.groupBy({ by: ["method"], where: { sale: { churchId } }, _sum: { amount: true } }),
    prisma.bookshopCashSession.aggregate({ where: { churchId }, _sum: { discrepancy: true } }),
    prisma.bookshopCashMovement.groupBy({ by: ["type", "channel"], where: live, _sum: { amount: true } }),
    prisma.bookshopSettlement.groupBy({ by: ["method"], where: { ...live, treasuryAccountId: null }, _sum: { amount: true } }),
    prisma.bookshopSaleAllocation.groupBy({ by: ["originId"], where: { churchId }, _sum: { due: true } }),
    prisma.bookshopSettlement.groupBy({ by: ["originId"], where: live, _sum: { amount: true } }),
    prisma.bookshopOrigin.findMany({ where: { churchId }, select: { id: true, name: true, kind: true, archivedAt: true }, orderBy: [{ priority: "asc" }, { name: "asc" }] }),
    prisma.bookshopSettlement.findMany({ where: live, select: settlementSelect, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 200 }),
    prisma.bookshopCashMovement.findMany({ where: live, select: movementSelect, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 200 }),
    prisma.bookshopSale.findMany({ where: { churchId, createdAt: { gte: since } }, select: { createdAt: true, total: true, payments: { select: { method: true, amount: true } } } }),
    prisma.bookshopDailySync.findMany({ where: { churchId, date: { gte: dateOf(day(since)) } }, select: { date: true, externalRef: true, externalUrl: true, note: true } }),
  ]);

  const figures: TreasuryFigures = {
    payments: Object.fromEntries(payments.map((p) => [p.method, c(p._sum.amount)])),
    discrepancies: c(sessions._sum.discrepancy),
    movements: movements.map((m) => ({ type: m.type, channel: m.channel, cents: c(m._sum.amount) })),
    settledFromCash: Object.fromEntries(cashSettled.map((s) => [s.method, c(s._sum.amount)])),
  };
  const balances = libraryBalances(figures);

  const dueBy = new Map(due.map((d) => [d.originId, c(d._sum.due)]));
  const settledBy = new Map(settled.map((s) => [s.originId, c(s._sum.amount)]));
  const originRows = origins
    .map((o) => {
      const d = dueBy.get(o.id) ?? 0;
      const s = settledBy.get(o.id) ?? 0;
      return { id: o.id, name: o.name, kind: o.kind, archived: !!o.archivedAt, due: fromCents(d), settled: fromCents(s), remaining: fromCents(d - s) };
    })
    .filter((o) => !o.archived || o.due || o.settled);

  const dayMap = new Map<string, { date: string; count: number; revenue: number; byMethod: Partial<Record<BookshopPaymentMethod, number>> }>();
  for (const s of sales) {
    const key = parisParts(s.createdAt).day;
    const row = dayMap.get(key) ?? { date: key, count: 0, revenue: 0, byMethod: {} };
    row.count += 1;
    row.revenue += c(s.total);
    for (const p of s.payments) row.byMethod[p.method] = (row.byMethod[p.method] ?? 0) + c(p.amount);
    dayMap.set(key, row);
  }
  const syncBy = new Map(syncs.map((s) => [day(s.date), { externalRef: s.externalRef, externalUrl: s.externalUrl, note: s.note }]));
  const daysOut = [...new Set([...dayMap.keys(), ...syncBy.keys()])]
    .sort((x, y) => y.localeCompare(x))
    .map((d) => {
      const r = dayMap.get(d) ?? { date: d, count: 0, revenue: 0, byMethod: {} };
      return {
        date: d,
        count: r.count,
        revenue: fromCents(r.revenue),
        byMethod: Object.fromEntries(Object.entries(r.byMethod).map(([k, v]) => [k, fromCents(v)])) as Partial<Record<BookshopPaymentMethod, number>>,
        sync: syncBy.get(d) ?? null,
      };
    });

  return {
    balances: { CASH: fromCents(balances.CASH), WERO: fromCents(balances.WERO) },
    otherPayments: Object.fromEntries((["CARD", "CHECK", "TRANSFER", "OTHER"] as const).map((m) => [m, fromCents(figures.payments[m] ?? 0)])) as Record<"CARD" | "CHECK" | "TRANSFER" | "OTHER", number>,
    origins: originRows,
    settlements: settlementRows.map((s) => ({
      id: s.id,
      date: day(s.date),
      amount: Number(s.amount),
      method: s.method,
      note: s.note,
      origin: s.origin,
      treasuryAccount: s.treasuryAccount?.name ?? null,
      createdBy: s.createdBy?.name ?? null,
    })),
    movements: movementRows.map((m) => ({
      id: m.id,
      date: day(m.date),
      type: m.type,
      channel: m.channel,
      amount: Number(m.amount),
      note: m.note,
      treasuryAccount: m.treasuryAccount?.name ?? null,
      createdBy: m.createdBy?.name ?? m.createdByName ?? null,
    })),
    days: daysOut,
  };
}
export type BookshopTreasuryView = Awaited<ReturnType<typeof treasuryOverview>>;

// ─── Écriture ─────────────────────────────────────────────────────────────────

/** Ligne à supprimer, pour les contrôles de la couche `src/app` (mois clôturé de la trésorerie). */
export interface TreasuryLink {
  churchId: string;
  date: string;
  treasuryAccountId: string | null;
}

export async function settlementLink(id: string): Promise<TreasuryLink | null> {
  const s = await prisma.bookshopSettlement.findFirst({ where: { id, deletedAt: null }, select: { churchId: true, date: true, treasuryAccountId: true } });
  return s ? { churchId: s.churchId, date: day(s.date), treasuryAccountId: s.treasuryAccountId } : null;
}

export async function movementLink(id: string): Promise<TreasuryLink | null> {
  const m = await prisma.bookshopCashMovement.findFirst({ where: { id, deletedAt: null }, select: { churchId: true, date: true, treasuryAccountId: true } });
  return m ? { churchId: m.churchId, date: day(m.date), treasuryAccountId: m.treasuryAccountId } : null;
}

export async function createSettlement(churchId: string, input: SettlementInput, userId: string) {
  const origin = await prisma.bookshopOrigin.findFirst({ where: { id: input.originId, churchId }, select: { id: true } });
  if (!origin) throw new ApiError(400, "Origine introuvable");
  const row = await prisma.bookshopSettlement.create({
    data: { churchId, originId: input.originId, date: dateOf(input.date), amount: input.amount, method: input.method, treasuryAccountId: input.treasuryAccountId, note: input.note, createdById: userId },
    select: { id: true },
  });
  await logAudit({ userId, churchId, action: "CREATE", entityType: "BookshopSettlement", entityId: row.id, details: { ...input } });
  return row;
}

export async function createCashMovement(churchId: string, input: CashMovementInput, userId: string) {
  const row = await prisma.bookshopCashMovement.create({
    data: { churchId, date: dateOf(input.date), type: input.type, channel: input.channel, amount: input.amount, treasuryAccountId: input.treasuryAccountId, note: input.note, createdById: userId },
    select: { id: true },
  });
  await logAudit({ userId, churchId, action: "CREATE", entityType: "BookshopCashMovement", entityId: row.id, details: { ...input } });
  return row;
}

export async function deleteSettlement(churchId: string, id: string, userId: string) {
  const res = await prisma.bookshopSettlement.updateMany({ where: { id, churchId, deletedAt: null }, data: { deletedAt: new Date(), deletedById: userId } });
  if (res.count !== 1) throw new ApiError(404, "Reversement introuvable");
  await logAudit({ userId, churchId, action: "DELETE", entityType: "BookshopSettlement", entityId: id });
}

export async function deleteCashMovement(churchId: string, id: string, userId: string) {
  const res = await prisma.bookshopCashMovement.updateMany({ where: { id, churchId, deletedAt: null }, data: { deletedAt: new Date(), deletedById: userId } });
  if (res.count !== 1) throw new ApiError(404, "Mouvement introuvable");
  await logAudit({ userId, churchId, action: "DELETE", entityType: "BookshopCashMovement", entityId: id });
}

/** Lien Metanoia du jour : tout vide ⇒ supprimé. */
export async function saveDailySync(churchId: string, date: string, input: DailySyncInput, userId: string) {
  const key = { churchId_date: { churchId, date: dateOf(date) } };
  if (!input.externalRef && !input.externalUrl && !input.note) {
    await prisma.bookshopDailySync.deleteMany({ where: { churchId, date: dateOf(date) } });
  } else {
    await prisma.bookshopDailySync.upsert({ where: key, create: { churchId, date: dateOf(date), ...input, updatedById: userId }, update: { ...input, updatedById: userId } });
  }
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopDailySync", entityId: date, details: { ...input } });
}
