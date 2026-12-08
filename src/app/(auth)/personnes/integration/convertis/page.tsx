import Link from "next/link";
import { notFound } from "next/navigation";
import { UserPlus } from "lucide-react";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { registry } from "@/lib/registry";
import { paths } from "@/lib/paths";
import { EmptyState, PageHeader, StatusChip, buttonClasses, type StatusTone } from "@/components/ui";
import { canIntakeConvert } from "@/app/api/integration/convertis/_access";
import ConvertsFilter from "./ConvertsFilter";

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  SUBMITTED: { label: "À affecter", tone: "warning" },
  ASSIGNED: { label: "Référent affecté", tone: "info" },
  CONTACTED: { label: "Recontacté", tone: "info" },
  IN_FORMATION: { label: "En formation", tone: "brand" },
  COMPLETED: { label: "Terminé", tone: "success" },
  ABANDONED: { label: "Arrêté", tone: "danger" },
};

/**
 * Nouveaux convertis (spec 100) : la file de la piste MSDP, dans le bloc Intégration. Toute la
 * file pour l'équipe MSDP et `care:view` ; ses propres suivis pour un référent hors équipe.
 */
export default async function ConvertsPage({ searchParams }: { readonly searchParams: Promise<{ filtre?: string }> }) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  if (!registry.has("care")) notFound();
  const care = await import("@/modules/care");
  const [access, msdpTeam, canIntake] = await Promise.all([
    care.getCareAccess(session, churchId),
    care.isMsdpTeamMember(session, churchId),
    canIntakeConvert(session, churchId),
  ]);
  const all = await care.listMsdpFollowUps(churchId);
  const overview = access.canOverview || msdpTeam;
  const mine = (f: (typeof all)[number]) =>
    f.assignedConseillerMsdpId === access.userId || (f.assignedProfile !== null && access.ownProfileIds.includes(f.assignedProfile.id));
  const visible = overview ? all : all.filter(mine);
  if (!overview && visible.length === 0 && !canIntake) notFound();

  const { filtre = "ouverts" } = await searchParams;
  const rows = visible.filter((f) =>
    filtre === "a-affecter" ? f.status === "SUBMITTED" : filtre === "clos" ? ["COMPLETED", "ABANDONED"].includes(f.status) : filtre === "tous" ? true : !["COMPLETED", "ABANDONED"].includes(f.status)
  );
  const toAssign = visible.filter((f) => f.status === "SUBMITTED").length;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title="Nouveaux convertis"
        description={toAssign > 0 ? `${toAssign} à confier à un référent MSDP.` : "Suivi MSDP des personnes qui ont fait l'appel au salut."}
        actions={
          canIntake && (
            <Link href={paths.integration.convertNew()} className={buttonClasses("primary", "md")}>
              <UserPlus aria-hidden="true" className="size-4" />
              Nouveau converti
            </Link>
          )
        }
      />
      <ConvertsFilter value={filtre} />
      {rows.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState size="sm" title="Aucun suivi pour ce filtre" />
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {rows.map((f) => {
            const status = STATUS[f.status] ?? { label: f.status, tone: "neutral" as const };
            const referent = f.assignedConseillerMsdp?.name ?? f.assignedConseillerMsdp?.email ?? f.assignedProfile?.name ?? null;
            const href = f.requestId ? `${paths.integration.request(f.requestId)}?piste=msdp` : paths.care.followup(f.id);
            return (
              <li key={f.id}>
                <Link href={href} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{f.firstName} {f.lastName}</span>
                    <span className="block text-[13px] text-ink-muted">
                      {referent ? `Référent : ${referent}` : "Sans référent"} · reçu le {f.createdAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
                    </span>
                  </span>
                  <StatusChip tone={status.tone}>{status.label}</StatusChip>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
