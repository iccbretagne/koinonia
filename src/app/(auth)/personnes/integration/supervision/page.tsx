import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { registry } from "@/lib/registry";
import { paths } from "@/lib/paths";
import { EmptyState, PageHeader, StatusChip, type StatusTone } from "@/components/ui";
import { getIntegrationSettings, getWelcomeAccess, integrationLateness } from "@/modules/integration";
import SupervisionFilter from "./SupervisionFilter";

const INTEGRATION_STATUS: Record<string, string> = {
  SUBMITTED: "Reçue",
  WAITING_RECONTACT: "À recontacter plus tard",
  WAITING_MISSION: "Département mission",
  ASSIGNED: "Confiée au berger",
  CONTACTED: "Recontactée",
  WHATSAPP_ADDED: "Groupe WhatsApp",
  INTEGRATED: "Intégrée",
  ACCOMPANIED: "Accompagnement terminé",
  ABANDONED: "Abandonnée",
};

function msdpInfo(status: string | null): { label: string; tone: StatusTone } | null {
  if (!status) return null;
  if (status === "SUBMITTED") return { label: "En attente de référent", tone: "warning" };
  if (status === "COMPLETED") return { label: "Suivi terminé", tone: "success" };
  if (status === "ABANDONED") return { label: "Suivi arrêté", tone: "neutral" };
  return { label: "Pris en charge", tone: "info" };
}

/**
 * Supervision (spec 100) : une ligne par personne en cours, piste Intégration en détail (étape,
 * berger, retard) et piste MSDP en information seule. Pour les responsables Intégration et MSDP,
 * l'Admin et la Secrétaire. L'équipe d'intégration ne relance pas l'équipe MSDP : chaque équipe
 * est relancée par ses propres notifications.
 */
export default async function SupervisionPage({ searchParams }: { readonly searchParams: Promise<{ filtre?: string }> }) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  const access = await getWelcomeAccess(session, churchId);
  if (!access.manage && !access.integrationLead && !access.msdpLead) notFound();

  const now = new Date();
  const [requests, delays] = await Promise.all([
    prisma.familyIntegrationRequest.findMany({
      where: {
        churchId,
        archivedAt: null,
        OR: [
          { integrationTrack: true, status: { notIn: ["INTEGRATED", "ABANDONED", "ACCOMPANIED"] } },
          ...(registry.has("care") ? [{ msdpFollowUp: { status: { notIn: ["COMPLETED", "ABANDONED"] as ("COMPLETED" | "ABANDONED")[] } } }] : []),
        ],
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        status: true,
        submittedAt: true,
        updatedAt: true,
        waitingSince: true,
        lastRelanceAt: true,
        integrationTrack: true,
        assignedFamilyName: true,
        assignedBerger: { select: { name: true, email: true } },
        msdpFollowUp: { select: { status: true } },
      },
      orderBy: { submittedAt: "desc" },
    }),
    getIntegrationSettings(churchId),
  ]);

  const rows = requests.map((r) => ({
    ...r,
    late: integrationLateness(r, delays, now),
    msdp: msdpInfo(r.msdpFollowUp?.status ?? null),
  }));
  const { filtre = "tous" } = await searchParams;
  const shown = rows.filter((r) =>
    filtre === "en-retard"
      ? r.late !== null
      : filtre === "sans-berger"
        ? r.integrationTrack && r.status === "SUBMITTED"
        : filtre === "msdp-en-attente"
          ? r.msdpFollowUp?.status === "SUBMITTED"
          : true
  );
  const lateCount = rows.filter((r) => r.late).length;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <PageHeader
        title="Supervision"
        description={`${rows.length} personne${rows.length > 1 ? "s" : ""} en cours de suivi${lateCount ? `, dont ${lateCount} en retard côté intégration` : ""}. La piste MSDP est indiquée à titre d'information.`}
      />
      <SupervisionFilter value={filtre} />
      {shown.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState size="sm" title="Personne pour ce filtre" />
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {shown.map((r) => (
            <li key={r.id} className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_minmax(0,1fr)] md:items-center">
              <Link href={paths.integration.request(r.id)} className="min-w-0 truncate font-semibold text-ink hover:text-brand-text">
                {r.firstName} {r.lastName}
              </Link>
              <div className="min-w-0 text-sm">
                {r.integrationTrack ? (
                  <>
                    <span className="text-ink">{INTEGRATION_STATUS[r.status] ?? r.status}</span>
                    <span className="text-ink-muted">
                      {r.assignedBerger ? ` · ${r.assignedBerger.name ?? r.assignedBerger.email}` : ""}
                      {r.assignedFamilyName ? ` (${r.assignedFamilyName})` : ""}
                    </span>
                    {r.late && (
                      <span className="mt-1 block">
                        <StatusChip tone="warning">{r.late}</StatusChip>
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-ink-subtle">Pas de piste Intégration</span>
                )}
              </div>
              <div className="flex md:justify-end">
                {r.msdp ? <StatusChip tone={r.msdp.tone}>MSDP · {r.msdp.label}</StatusChip> : <span className="text-[13px] text-ink-subtle">Pas de suivi MSDP</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
