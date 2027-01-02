import { forbidden } from "next/navigation";
import { Landmark } from "lucide-react";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { getFinanceContext } from "@/lib/finance-access";
import { EmptyState, PageHeader } from "@/components/ui";
import { getAccountingPermissions } from "@/modules/accounting";
import { loadRegionalRows } from "./load";
import RegionalList from "./RegionalList";

/** Vue régionale (spec 106) : où en est chaque église dont on tient les comptes. */
export default async function RegionalPage() {
  const session = await requireAuth();
  const current = await getCurrentChurchId(session);
  if (!current) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  const rows = await loadRegionalRows(session, current);
  if (rows.length === 0 && !(await getAccountingPermissions(session, current)).permissions.has("accounting:manage")) forbidden();
  const { churchId } = await getFinanceContext(session);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Vue régionale"
        description="Votre église et celles dont vous tenez les comptes. Chaque comptabilité reste distincte : rien n'est additionné."
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Vous ne tenez les comptes d'aucune autre église"
          description="Une église confie ses comptes depuis ses paramètres, avec un code que l'Admin de la vôtre accepte."
        />
      ) : (
        <RegionalList rows={rows} selected={churchId ?? current} />
      )}
    </div>
  );
}
