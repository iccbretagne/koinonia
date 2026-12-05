import { DEPT_FN } from "@/lib/department-functions";
import type { AccountView } from "./accounts";
import { getSystemCategory } from "./categories";
import { db, toIsoDate } from "./common";
import type { RawLine } from "./ledger";
import { paths } from "@/lib/paths";

/**
 * Mouvements repris dans le registre, sans ressaisie (spec 076, ADR-0027) : ils sont **lus** à
 * leur origine à chaque affichage, en lecture seule, et ne se modifient qu'à l'origine.
 *   - paiements de notes de frais et d'avances versés depuis un compte de trésorerie ;
 *   - abondements de la navette remis depuis un compte de trésorerie, seulement si le module
 *     navette est actif (lecture de la table, sans import du module, qui peut être désactivé).
 */

async function paymentLines(churchId: string, names: Map<string, string>): Promise<RawLine[]> {
  const { listTreasuryPayments } = await import("@/modules/accounting");
  const payments = await listTreasuryPayments(churchId);
  if (payments.length === 0) return [];
  const [expenses, shuttle] = await Promise.all([
    getSystemCategory(churchId, "EXPENSE_REPORTS"),
    getSystemCategory(churchId, "SHUTTLE"),
  ]);
  return payments.flatMap((p) => {
    const accountId = p.treasuryAccountId;
    if (!accountId || !p.releasedAt || !names.has(accountId)) return [];
    const category = p.request.department?.function === DEPT_FN.NAVETTE ? shuttle : expenses;
    const kindLabel = p.request.type === "BUDGET_ADVANCE" ? "Avance de budget" : "Note de frais";
    return [
      {
        id: `payment:${p.id}`,
        source: "accounting" as const,
        kind: "STANDARD" as const,
        accountId,
        accountName: names.get(accountId) ?? "",
        direction: "OUT" as const,
        categoryId: category.id,
        categoryName: category.name,
        categorySystem: category.system,
        purposeId: null,
        purposeName: null,
        method: "CASH" as const,
        amount: Number(p.releasedAmount ?? p.amount),
        date: toIsoDate(p.releasedAt),
        label: `${kindLabel} · ${p.request.label}`,
        thirdParty: null,
        depositRef: null,
        collectionId: null,
        transferGroupId: null,
        hasReceipt: false,
        link: paths.accounting.request(p.request.id),
        createdAt: p.releasedAt.toISOString(),
      },
    ];
  });
}

async function shuttleLines(churchId: string, names: Map<string, string>): Promise<RawLine[]> {
  const { registry } = await import("@/lib/registry");
  if (!registry.has("shuttle")) return [];
  const prisma = await db();
  const rows = await prisma.shuttleEntry.findMany({
    where: { churchId, kind: "FUNDING", deletedAt: null, treasuryAccountId: { not: null } },
    select: { id: true, treasuryAccountId: true, amount: true, date: true, label: true, paymentMethod: true, createdAt: true },
  });
  if (rows.length === 0) return [];
  const category = await getSystemCategory(churchId, "SHUTTLE");
  return rows.flatMap((r) => {
    const accountId = r.treasuryAccountId;
    if (!accountId || !names.has(accountId)) return [];
    return [
      {
        id: `shuttle:${r.id}`,
        source: "shuttle" as const,
        kind: "STANDARD" as const,
        accountId,
        accountName: names.get(accountId) ?? "",
        direction: "OUT" as const,
        categoryId: category.id,
        categoryName: category.name,
        categorySystem: category.system,
        purposeId: null,
        purposeName: null,
        method: methodOf(r.paymentMethod),
        amount: Math.abs(Number(r.amount)),
        date: toIsoDate(r.date),
        label: r.label ? `Abondement de la navette · ${r.label}` : "Abondement de la navette",
        thirdParty: null,
        depositRef: null,
        collectionId: null,
        transferGroupId: null,
        hasReceipt: false,
        link: paths.accounting.navette({ ligne: r.id }),
        createdAt: r.createdAt.toISOString(),
      },
    ];
  });
}

/** Reliquats d'avances rendus sur un compte de trésorerie (spec 078) : entrées, lecture seule. */
async function returnLines(churchId: string, names: Map<string, string>): Promise<RawLine[]> {
  const { listTreasuryReturns } = await import("@/modules/accounting");
  const returns = await listTreasuryReturns(churchId);
  if (returns.length === 0) return [];
  const expenses = await getSystemCategory(churchId, "EXPENSE_REPORTS");
  return returns.flatMap((r) => {
    const accountId = r.treasuryAccountId;
    if (!accountId || !r.returnedAt || !names.has(accountId) || r.amount <= 0) return [];
    return [
      {
        id: `return:${r.id}`,
        source: "accounting" as const,
        kind: "STANDARD" as const,
        accountId,
        accountName: names.get(accountId) ?? "",
        direction: "IN" as const,
        categoryId: expenses.id,
        categoryName: expenses.name,
        categorySystem: expenses.system,
        purposeId: null,
        purposeName: null,
        method: "CASH" as const,
        amount: r.amount,
        date: toIsoDate(r.returnedAt),
        label: `Reliquat rendu · ${r.label}`,
        thirdParty: null,
        depositRef: null,
        collectionId: null,
        transferGroupId: null,
        hasReceipt: false,
        link: r.requestId ? paths.accounting.request(r.requestId) : null,
        createdAt: r.returnedAt.toISOString(),
      },
    ];
  });
}

function methodOf(m: string | null) {
  if (m === "CHEQUE") return "CHEQUE" as const;
  if (m === "TRANSFER") return "TRANSFER" as const;
  if (m === "CHURCH_CARD") return "CARD" as const;
  return "CASH" as const;
}

/**
 * Librairie (spec 097, lot 4), si le module est actif : remises de la caisse de la librairie sur
 * un compte de l'église (entrées) et reversements aux origines payés depuis un compte (sorties).
 * Les ventes ne sont jamais reprises : l'argent entre dans la trésorerie quand il y est remis.
 */
async function bookshopLines(churchId: string, names: Map<string, string>): Promise<RawLine[]> {
  const { registry } = await import("@/lib/registry");
  if (!registry.has("bookshop")) return [];
  const prisma = await db();
  const where = { churchId, deletedAt: null, treasuryAccountId: { not: null } };
  const [movements, settlements] = await Promise.all([
    prisma.bookshopCashMovement.findMany({ where: { ...where, type: "REMIT" }, select: { id: true, treasuryAccountId: true, amount: true, date: true, channel: true, note: true, createdAt: true } }),
    prisma.bookshopSettlement.findMany({ where, select: { id: true, treasuryAccountId: true, amount: true, date: true, method: true, note: true, createdAt: true, origin: { select: { name: true } } } }),
  ]);
  if (movements.length === 0 && settlements.length === 0) return [];
  const [inCat, outCat] = await Promise.all([getSystemCategory(churchId, "BOOKSHOP_IN"), getSystemCategory(churchId, "BOOKSHOP_OUT")]);
  const base = (accountId: string, category: typeof inCat) => ({
    source: "bookshop" as const,
    kind: "STANDARD" as const,
    accountId,
    accountName: names.get(accountId) ?? "",
    categoryId: category.id,
    categoryName: category.name,
    categorySystem: category.system,
    purposeId: null,
    purposeName: null,
    thirdParty: null,
    depositRef: null,
    collectionId: null,
    transferGroupId: null,
    hasReceipt: false,
    link: paths.bookshop.tresorerie(),
  });
  return [
    ...movements.flatMap((m) =>
      m.treasuryAccountId && names.has(m.treasuryAccountId)
        ? [{ ...base(m.treasuryAccountId, inCat), id: `bookshop-remit:${m.id}`, direction: "IN" as const, method: m.channel === "WERO" ? ("WERO" as const) : ("CASH" as const), amount: Number(m.amount), date: toIsoDate(m.date), label: m.note ? `Remise de la librairie · ${m.note}` : "Remise de la librairie", createdAt: m.createdAt.toISOString() }]
        : []
    ),
    ...settlements.flatMap((s) =>
      s.treasuryAccountId && names.has(s.treasuryAccountId)
        ? [{ ...base(s.treasuryAccountId, outCat), id: `bookshop-settlement:${s.id}`, direction: "OUT" as const, method: s.method === "WERO" ? ("WERO" as const) : s.method === "TRANSFER" ? ("TRANSFER" as const) : s.method === "CHECK" ? ("CHEQUE" as const) : ("CASH" as const), amount: Number(s.amount), date: toIsoDate(s.date), label: `Reversement à ${s.origin.name}${s.note ? ` · ${s.note}` : ""}`, createdAt: s.createdAt.toISOString() }]
        : []
    ),
  ];
}

export async function loadRepriseLines(churchId: string, accounts: AccountView[]): Promise<RawLine[]> {
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  // Lectures successives : deux imports concurrents du module comptable ne partagent pas toujours
  // la même instance sous Vitest (module simulé), et l'ordre n'a pas d'importance ici.
  const payments = await paymentLines(churchId, names);
  const returns = await returnLines(churchId, names);
  const shuttle = await shuttleLines(churchId, names);
  const bookshop = await bookshopLines(churchId, names);
  return [...payments, ...shuttle, ...returns, ...bookshop];
}
