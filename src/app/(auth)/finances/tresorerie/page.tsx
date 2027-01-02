import { forbidden } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getFinanceContext } from "@/lib/finance-access";
import {
  budgetVsActual,
  getBudget,
  getDashboard,
  getLedger,
  getReports,
  listAccounts,
  listCategories,
  listChequesInHand,
  listClosures,
  listCollectionServices,
  listPurposes,
  listReopenings,
} from "@/modules/treasury";
import { requireTreasuryAccess } from "@/modules/treasury/auth";
import { ledgerQuerySchema, periodQuerySchema } from "@/modules/treasury/schemas";
import TreasuryClient from "./TreasuryClient";
import { treasuryTabs, type TreasuryTab } from "./tabs";
import { isOpenFlag } from "@/lib/opening-params";
import { prisma } from "@/lib/prisma";
import { toValidateWhere } from "@/modules/accounting";
import { requireAccountingAccess } from "@/modules/accounting/auth";

/**
 * Demandes comptables pas encore tranchées (soumises ou en traitement), lues pour le tableau de
 * bord : « après les demandes en attente » et « Arbitrer ». Lecture seule, la trésorerie n'importe
 * pas la comptabilité (ADR-0027) : c'est cette page qui réunit les deux.
 */
async function pendingRequests(churchId: string) {
  // Les demandes comptables ont leur propre droit : une délégation limitée à la trésorerie ne les voit pas.
  const allowed = await requireAccountingAccess("accounting:view", churchId).then(() => true, () => false);
  if (!allowed) return null;
  const agg = await prisma.financialRequest.aggregate({ where: toValidateWhere(churchId), _sum: { amount: true }, _count: { _all: true } });
  return { count: agg._count._all, amount: Number(agg._sum.amount ?? 0) };
}

/**
 * Trésorerie de l'église (spec 076), rangée sous la comptabilité : Comptable, Admin, Super Admin.
 * Chaque onglet charge ses données côté serveur ; les écritures passent par l'API puis
 * rafraîchissent la page.
 */
export default async function TreasuryPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireAuth();
  const { churchId } = await getFinanceContext(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  let access;
  try {
    access = await requireTreasuryAccess(churchId, "read");
  } catch {
    forbidden();
  }

  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  // `?saisie=1` (spec 092, palette) : ouvre la saisie d'une ligne dans le registre.
  const openEntry = access.canWrite && isOpenFlag(one("saisie"));
  const tab: TreasuryTab = treasuryTabs(access.canWrite).find((t) => t === one("onglet")) ?? (openEntry ? "registre" : "tableau");

  const [accounts, categories, purposes] = await Promise.all([
    listAccounts(churchId),
    listCategories(churchId),
    listPurposes(churchId),
  ]);

  const now = new Date();
  const year = Number(one("annee")) || now.getFullYear();
  const ledgerQuery = ledgerQuerySchema.safeParse({
    accountId: one("compte"),
    from: one("du"),
    to: one("au"),
    categoryId: one("categorie"),
    method: one("moyen"),
  });
  const period = periodQuerySchema.safeParse({ from: one("du"), to: one("au") });

  const data = {
    dashboard: tab === "tableau" ? { ...(await getDashboard(churchId)), pending: await pendingRequests(churchId) } : null,
    ledger: tab === "registre" ? await getLedger(churchId, ledgerQuery.success ? ledgerQuery.data : {}) : null,
    reports:
      tab === "rapports" ? await getReports(churchId, period.success ? period.data.from : undefined, period.success ? period.data.to : undefined) : null,
    services: tab === "collecte" ? await listCollectionServices(churchId) : [],
    cheques: tab === "remise" ? await listChequesInHand(churchId) : [],
    budget:
      tab === "budget"
        ? {
            year,
            rows: await getBudget(churchId, year),
            comparison: await budgetVsActual(churchId, year, year === now.getFullYear() ? now.getMonth() + 1 : 12),
          }
        : null,
    closures: tab === "cloture" ? { closures: await listClosures(churchId), reopenings: await listReopenings(churchId) } : null,
    closureLedger:
      tab === "cloture"
        ? await getLedger(churchId, (() => {
            const m = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const last = new Date(now.getFullYear(), now.getMonth(), 0);
            const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            return { from: iso(m), to: iso(last) };
          })())
        : null,
  };


  return (
    <div className="space-y-6">
      <TreasuryClient
        tab={tab}
        accounts={accounts}
        categories={categories}
        purposes={purposes}
        canWrite={access.canWrite}
        canSeeReceipts={!access.pastoralOnly}
        canClose={access.canClose}
        canReopen={access.canReopen}
        data={data}
        filters={{
          accountId: one("compte"),
          from: one("du"),
          to: one("au"),
          categoryId: one("categorie"),
          method: one("moyen"),
        }}
        highlightId={one("ligne")}
        openEntry={openEntry && tab === "registre"}
      />
    </div>
  );
}
