import type { Session } from "next-auth";
import { getAccountingPermissions, accountingQueueCounts, toValidateWhere } from "@/modules/accounting";
import { requireTreasuryAccess } from "@/modules/treasury/auth";
import { getEffectiveShuttleAccess } from "@/modules/shuttle/auth";
import { steeredChurches } from "@/lib/finance-access";
import { steeringPages } from "@/lib/finance-pages";
import { prisma } from "@/lib/prisma";
import { registry } from "@/lib/registry";

export interface RegionalRow {
  churchId: string;
  name: string;
  own: boolean;
  /** Écrans ouverts dans cette église, dans l'ordre du menu. */
  hrefs: string[];
  requests: { toValidate: number; amount: number; toPay: number; toJustify: number } | null;
  treasury: { total: number; toClose: number; negative: boolean } | null;
  shuttle: { balance: number } | null;
}

/** Une section illisible reste vide : elle ne masque pas les autres églises. */
const safe = <T,>(run: () => Promise<T | null>) => run().catch(() => null);

async function loadRow(session: Session, church: { churchId: string; name: string; own: boolean; hrefs: string[] }): Promise<RegionalRow> {
  const { churchId } = church;
  // Chaque bloc revérifie son propre droit dans l'église de la ligne : jamais un droit global.
  const [requests, treasury, shuttle] = await Promise.all([
    safe(async () => {
      const { permissions, delegatedReader } = await getAccountingPermissions(session, churchId);
      if (!permissions.has("accounting:manage") && !delegatedReader) return null;
      const [queue, pending] = await Promise.all([
        accountingQueueCounts(churchId),
        prisma.financialRequest.aggregate({ where: toValidateWhere(churchId), _sum: { amount: true } }),
      ]);
      return {
        toValidate: queue.submitted + queue.processing,
        amount: Number(pending._sum.amount ?? 0),
        toPay: queue.toPay,
        toJustify: queue.toJustify,
      };
    }),
    safe(async () => {
      if (!registry.has("treasury")) return null;
      await requireTreasuryAccess(churchId, "read");
      const { getDashboard } = await import("@/modules/treasury");
      const dashboard = await getDashboard(churchId);
      if (dashboard.accounts.length === 0) return null;
      return { total: dashboard.total, toClose: dashboard.toClose.length, negative: dashboard.warnings.length > 0 };
    }),
    safe(async () => {
      if (!registry.has("shuttle")) return null;
      const access = await getEffectiveShuttleAccess(session, churchId);
      if (!access.hasTeam || (!access.manager && !access.delegated)) return null;
      const { currentBalance } = await import("@/modules/shuttle");
      return { balance: await currentBalance(churchId) };
    }),
  ]);
  return { ...church, requests, treasury, shuttle };
}

/**
 * Vue régionale (spec 106) : sa propre église, puis chaque église dont la personne tient les
 * comptes au titre de celle-ci. Aucune somme entre églises : chaque comptabilité reste distincte.
 */
export async function loadRegionalRows(session: Session, current: string): Promise<RegionalRow[]> {
  const steered = await steeredChurches(session, current);
  if (steered.length === 0) return [];
  const own = await prisma.church.findUnique({ where: { id: current }, select: { name: true } });
  return Promise.all([
    loadRow(session, { churchId: current, name: own?.name ?? "Votre église", own: true, hrefs: [] }),
    ...steered.map((s) =>
      loadRow(session, { churchId: s.churchId, name: s.churchName, own: false, hrefs: steeringPages(s.capabilities).map((p) => p.href) })
    ),
  ]);
}
