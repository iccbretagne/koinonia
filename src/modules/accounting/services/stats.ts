import { prisma } from "@/lib/prisma";
import { computeFundTracking, type TrackedJustification } from "./fund-tracking";
import { SHUTTLE_NATURE_LABELS, isShuttleNature } from "./shuttle-fields";
import { previousSelection, resolvePeriodRange, trendWindow, type PeriodSelection } from "./stats-period";

/**
 * Statistiques comptables d'une église (spec comptabilité) : vue d'ensemble, répartition par
 * statut, type et département sur la période choisie (en cours, passée ou libre), tendance
 * mensuelle autour de la période et paiements en retard. Partagé par la page
 * /finances/statistiques (rendu initial), GET /api/accounting/stats et le rapport exécutif.
 */

export type { Period, PeriodSelection } from "./stats-period";

type StatsPayment = { amount: unknown; releasedAt: Date | null; releasedAmount: unknown };
type StatsRequest = {
  status: string;
  type: string;
  amount: unknown;
  departmentId: string | null;
  department: { name: string } | null;
  payments: StatsPayment[];
};

const sumAmounts = (requests: StatsRequest[]) => requests.reduce((s, r) => s + Number(r.amount), 0);

/** Montant effectivement versé : le montant libéré s'il diffère, sinon le montant prévu. */
const releasedTotal = (payments: StatsPayment[]) =>
  payments
    .filter((p) => p.releasedAt !== null)
    .reduce((s, p) => s + Number(p.releasedAmount ?? p.amount), 0);

function overview(requests: StatsRequest[]) {
  const withStatus = (...statuses: string[]) => requests.filter((r) => statuses.includes(r.status));
  const eligibleCount = requests.length - withStatus("CANCELLED").length;
  return {
    totalRequests: requests.length,
    totalAmount: sumAmounts(requests.filter((r) => r.status !== "CANCELLED" && r.status !== "REJECTED")),
    approvedAmount: sumAmounts(withStatus("APPROVED")),
    releasedAmount: releasedTotal(requests.flatMap((r) => r.payments)),
    pendingAmount: sumAmounts(withStatus("SUBMITTED", "PROCESSING")),
    rejectedCount: withStatus("REJECTED").length,
    cancelledCount: withStatus("CANCELLED").length,
    approvalRate:
      eligibleCount > 0 ? Math.round((withStatus("APPROVED").length / eligibleCount) * 100) : null,
  };
}

/** Nombre et montant par valeur de clé, dans l'ordre de première apparition. */
function countAndAmountBy(requests: StatsRequest[], keyOf: (r: StatsRequest) => string) {
  const totals = new Map<string, { count: number; amount: number }>();
  for (const r of requests) {
    const entry = totals.get(keyOf(r)) ?? { count: 0, amount: 0 };
    entry.count++;
    entry.amount += Number(r.amount);
    totals.set(keyOf(r), entry);
  }
  return [...totals];
}

function byDepartment(requests: StatsRequest[]) {
  const deptMap = new Map<string, { name: string; count: number; amount: number; released: number }>();
  for (const r of requests) {
    const key = r.departmentId ?? "__personal__";
    const entry = deptMap.get(key) ?? { name: r.department?.name ?? "Personnel", count: 0, amount: 0, released: 0 };
    entry.count++;
    entry.amount += Number(r.amount);
    entry.released += releasedTotal(r.payments);
    deptMap.set(key, entry);
  }
  return [...deptMap.values()].sort((a, b) => b.amount - a.amount);
}

/**
 * Navette par nature (décision du 2 janvier 2027) : demandes non annulées ni rejetées, litres et
 * kilomètres cumulés. L'historique repris de l'ancien registre y figure, marqué à part, mais
 * reste hors des autres totaux.
 */
export function shuttleByNature(
  rows: readonly { status: string; amount: unknown; shuttleNature: string | null; shuttleLiters: number | null; shuttleKm: number | null; imported: boolean }[]
) {
  const map = new Map<string, { nature: string; label: string; count: number; amount: number; importedAmount: number; liters: number; km: number }>();
  for (const r of rows) {
    if (!isShuttleNature(r.shuttleNature) || r.status === "CANCELLED" || r.status === "REJECTED") continue;
    const e = map.get(r.shuttleNature) ?? { nature: r.shuttleNature, label: SHUTTLE_NATURE_LABELS[r.shuttleNature], count: 0, amount: 0, importedAmount: 0, liters: 0, km: 0 };
    e.count++;
    e.amount += Number(r.amount);
    if (r.imported) e.importedAmount += Number(r.amount);
    e.liters += r.shuttleLiters ?? 0;
    e.km += r.shuttleKm ?? 0;
    map.set(r.shuttleNature, e);
  }
  return [...map.values()]
    .map((e) => ({ ...e, amount: Math.round(e.amount * 100) / 100, importedAmount: Math.round(e.importedAmount * 100) / 100, liters: Math.round(e.liters * 100) / 100 }))
    .sort((a, b) => b.amount - a.amount);
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Montants soumis et versés sur les `count` mois commençant à `since`. */
function monthlyTrend(
  since: Date,
  count: number,
  trendRequests: { createdAt: Date; amount: unknown }[],
  trendPayments: StatsPayment[]
) {
  const months = new Map<string, { submitted: number; released: number }>();
  for (let i = 0; i < count; i++) {
    const d = new Date(since);
    d.setMonth(d.getMonth() + i);
    months.set(monthKey(d), { submitted: 0, released: 0 });
  }
  for (const r of trendRequests) {
    const entry = months.get(monthKey(r.createdAt));
    if (entry) entry.submitted += Number(r.amount);
  }
  for (const p of trendPayments) {
    const entry = p.releasedAt ? months.get(monthKey(p.releasedAt)) : undefined;
    if (entry) entry.released += Number(p.releasedAmount ?? p.amount);
  }
  return [...months]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v }));
}


/** Statistiques de la période (année en cours par défaut) pour l'église. */
export async function computeAccountingStats(
  churchId: string,
  selection: PeriodSelection = { period: "year" },
  now = new Date()
) {
  const { from, to } = resolvePeriodRange(selection, now);

  // ── Demandes de la période ────────────────────────────────────────────────
  // L'historique repris de l'ancien registre de la navette reste hors des totaux.
  const requests = await prisma.financialRequest.findMany({
    where: { churchId, createdAt: { gte: from, lte: to }, importedShuttleEntryId: null },
    include: {
      department: { select: { id: true, name: true, function: true } },
      payments: {
        select: { amount: true, releasedAt: true, releasedAmount: true, scheduledDate: true },
      },
      _count: { select: { attachments: true } },
      shuttleReimbursedEntry: { select: { id: true } },
      shuttleImportedEntry: { select: { id: true } },
    },
  });

  // ── Suivi de l'argent versé (spec 078) : mêmes demandes que la vue d'ensemble ──
  const justificationIds = [...new Set(requests.map((r) => r.justificationId).filter((id): id is string => !!id))];
  const justificationRows = justificationIds.length
    ? await prisma.financialJustification.findMany({
        where: { id: { in: justificationIds }, churchId },
        select: {
          id: true,
          status: true,
          spentAmount: true,
          requests: { select: { id: true, createdAt: true, payments: { select: { amount: true, releasedAt: true, releasedAmount: true } } } },
        },
      })
    : [];
  const trackedJustifications: TrackedJustification[] = justificationRows.map((j) => ({
    id: j.id,
    status: j.status,
    spentAmount: j.spentAmount === null ? null : Number(j.spentAmount),
    requests: j.requests.map((r) => ({ id: r.id, createdAt: r.createdAt, released: releasedTotal(r.payments) })),
  }));
  const fundTracking = computeFundTracking(
    requests.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      type: r.type,
      departmentId: r.departmentId,
      departmentName: r.department?.name ?? null,
      departmentFunction: r.department?.function ?? null,
      released: releasedTotal(r.payments),
      pendingPayment: r.payments.some((p) => p.releasedAt === null),
      hasAttachment: r._count.attachments > 0,
      fromShuttle: !!(r.shuttleReimbursedEntry || r.shuttleImportedEntry),
      isOverage: !!r.overageOfJustificationId,
      justificationId: r.justificationId,
    })),
    trackedJustifications
  );

  // ── Tendance mensuelle : les mois de la période, 6 au moins, 24 au plus ─────
  const { since: trendSince, months: trendMonths } = trendWindow({ from, to });

  const [trendRequests, trendPayments] = await Promise.all([
    prisma.financialRequest.findMany({
      where: { churchId, createdAt: { gte: trendSince, lte: to }, importedShuttleEntryId: null },
      select: { createdAt: true, amount: true },
    }),
    prisma.financialPayment.findMany({
      where: {
        request: { churchId },
        releasedAt: { gte: trendSince, lte: to, not: null },
      },
      select: { releasedAt: true, releasedAmount: true, amount: true },
    }),
  ]);

  // ── Paiements en retard ───────────────────────────────────────────────────
  const overdueRaw = await prisma.financialPayment.findMany({
    where: {
      request: { churchId },
      scheduledDate: { lt: new Date() },
      releasedAt: null,
    },
    include: { request: { select: { id: true, label: true } } },
    orderBy: { scheduledDate: "asc" },
  });
  const overduePayments = overdueRaw.map((p) => ({
    id: p.id,
    requestId: p.request.id,
    requestLabel: p.request.label,
    amount: Number(p.amount),
    scheduledDate: p.scheduledDate.toISOString(),
  }));

  const shuttleRows = await prisma.financialRequest.findMany({
    where: { churchId, createdAt: { gte: from, lte: to }, shuttleNature: { not: null } },
    select: { status: true, amount: true, shuttleNature: true, shuttleLiters: true, shuttleKm: true, importedShuttleEntryId: true },
  });

  const trackedIds = new Set(Object.values(fundTracking.requestIds).flat());
  return {
    period: selection.period,
    selection: { period: selection.period, offset: selection.offset ?? 0, from: selection.from, to: selection.to },
    dateRange: { from: from.toISOString(), to: to.toISOString() },
    overview: overview(requests),
    byStatus: countAndAmountBy(requests, (r) => r.status).map(([status, v]) => ({ status, ...v })),
    byType: countAndAmountBy(requests, (r) => r.type).map(([type, v]) => ({ type, ...v })),
    byDepartment: byDepartment(requests),
    byMonth: monthlyTrend(trendSince, trendMonths, trendRequests, trendPayments),
    overduePayments,
    shuttleByNature: shuttleByNature(shuttleRows.map((r) => ({ ...r, imported: !!r.importedShuttleEntryId }))),
    fundTracking: {
      ...fundTracking,
      /** Libellés des demandes rangées dans une case, pour ouvrir la liste depuis un montant. */
      labels: Object.fromEntries(
        requests.filter((r) => trackedIds.has(r.id)).map((r) => [r.id, r.label])
      ) as Record<string, string>,
    },
  };
}

export type AccountingStats = Awaited<ReturnType<typeof computeAccountingStats>>;

/**
 * Rapport exécutif d'une église sur une période : ses statistiques, celles de la période de même
 * nature juste avant (comparaison) et le nom de l'église. Jamais de somme entre églises.
 */
export async function computeAccountingReport(churchId: string, selection: PeriodSelection, now = new Date()) {
  const [church, current, previous] = await Promise.all([
    prisma.church.findUnique({ where: { id: churchId }, select: { name: true } }),
    computeAccountingStats(churchId, selection, now),
    computeAccountingStats(churchId, previousSelection(selection), now),
  ]);
  return {
    churchName: church?.name ?? "",
    generatedAt: now.toISOString(),
    current,
    previous: { dateRange: previous.dateRange, overview: previous.overview, fundTotals: previous.fundTracking.totals },
  };
}

export type AccountingReport = Awaited<ReturnType<typeof computeAccountingReport>>;
