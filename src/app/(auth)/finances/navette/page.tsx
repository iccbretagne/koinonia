import { forbidden } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getFinanceContext } from "@/lib/finance-access";
import { registry } from "@/lib/registry";
import { getLedger, getShuttleSettings, listRentals } from "@/modules/shuttle";
import { requireShuttleRead } from "@/modules/shuttle/auth";
import { requireTreasuryAccess } from "@/modules/treasury/auth";
import { ledgerQuerySchema } from "@/modules/shuttle/schemas";
import ShuttleClient, { type ShuttleView } from "./ShuttleClient";

const VIEWS: readonly ShuttleView[] = ["releve", "repartition", "cautions", "locations", "reglages"];

/**
 * Registre de la navette (spec 073), rangé sous la comptabilité : ouvert à la compta
 * (`shuttle:manage`) et à l'équipe navette (fonction de département NAVETTE).
 */
export default async function ShuttlePage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireAuth();
  const { churchId } = await getFinanceContext(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  let access;
  try {
    access = await requireShuttleRead(churchId);
  } catch {
    forbidden();
  }

  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const parsed = ledgerQuerySchema.safeParse({ from: one("du"), to: one("au") });
  const period = parsed.success ? parsed.data : {};
  const view = VIEWS.find((v) => v === one("vue")) ?? "releve";

  const [ledger, rentals, settings] = await Promise.all([
    getLedger(churchId, period, { userId: session.user.id!, manager: access.manager }),
    listRentals(churchId),
    access.manager ? getShuttleSettings(churchId) : Promise.resolve(null),
  ]);

  // Comptes de trésorerie proposés pour un abondement (spec 076), à la compta si le module est actif.
  const treasuryAccounts =
    access.manager && registry.has("treasury") && (await requireTreasuryAccess(churchId, "read").then(() => true, () => false))
      ? (await import("@/modules/treasury").then((m) => m.listAccounts(churchId, { includeArchived: false }))).map((a) => ({ id: a.id, name: a.name }))
      : [];

  return (
    <div className="space-y-6">
      <ShuttleClient
        ledger={ledger}
        rentals={rentals}
        settings={settings}
        manager={access.manager}
        canWrite={access.manager || access.member}
        userId={session.user.id!}
        view={view}
        from={period.from}
        to={period.to}
        highlightId={one("ligne")}
        treasuryAccounts={treasuryAccounts}
      />
    </div>
  );
}
