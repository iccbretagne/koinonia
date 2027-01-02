import { forbidden } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getFinanceContext } from "@/lib/finance-access";
import { computeAccountingStats } from "@/modules/accounting";
import { requireAccountingAccess } from "@/modules/accounting/auth";
import { selectionOf, type SearchParams } from "./period-params";
import { PageHeader } from "@/components/ui";
import AccountingStats from "./AccountingStats";

export default async function AccountingStatsPage({ searchParams }: { readonly searchParams?: SearchParams } = {}) {
  const session = await requireAuth();
  const { churchId } = await getFinanceContext(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  try {
    await requireAccountingAccess("accounting:stats", churchId);
  } catch {
    forbidden();
  }

  const initialData = await computeAccountingStats(churchId, await selectionOf(searchParams));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Comptabilité" description="Vue d'ensemble des demandes et paiements" />
      <AccountingStats initialData={initialData} churchId={churchId} />
    </div>
  );
}
