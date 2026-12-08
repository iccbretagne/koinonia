import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { getMsdpFollowUpById, getCareAccess, getCareHistory, listRelatedItems } from "@/modules/care";
import FollowupActions from "./FollowupActions";
import DeleteItemButton from "@/components/DeleteItemButton";
import CareItemFooter from "../../CareItemFooter";
import Link from "next/link";
import { PageHeader, StatusChip, type StatusTone } from "@/components/ui";
import { paths } from "@/lib/paths";
import { registry } from "@/lib/registry";
import { isInIntegrationScope, requireIntegrationAccess } from "@/modules/integration";

const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: "Reçu",
  ASSIGNED: "Référent assigné",
  CONTACTED: "Contacté",
  IN_FORMATION: "En formation",
  COMPLETED: "Terminé",
  ABANDONED: "Abandonné",
};

const STATUS_TONE: Record<string, StatusTone> = {
  SUBMITTED: "warning",
  ASSIGNED: "info",
  CONTACTED: "info",
  IN_FORMATION: "brand",
  COMPLETED: "success",
  ABANDONED: "danger",
};

const HISTORY_ACTION_LABELS: Record<string, string> = {
  assign: "Affectée",
  reassign: "Réaffectée",
  contact: "Marquée contactée",
  in_formation: "Passée en formation",
  complete: "Marquée terminée",
  abandon: "Abandonnée",
  reopen: "Rouverte",
  handback: "Rendue au référent",
  note: "Note enregistrée",
};

const RELATED_STATUS_LABEL: Record<string, string> = {
  ...STATUS_LABEL,
  PENDING: "En attente",
  VALIDATED: "Confiée",
  SCHEDULED: "Planifiée",
  CLOSED: "Terminée",
  REJECTED: "Refusée",
};

export default async function CareFollowupDetailPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const followUp = await getMsdpFollowUpById(id);
  if (!followUp) return notFound();
  // Spec 100 : un suivi né d'un dossier d'accueil se gère sur la fiche de la personne (deux
  // pistes). Les liens déjà envoyés par notification continuent donc de fonctionner.
  if (followUp.requestId) redirect(`${paths.integration.request(followUp.requestId)}?piste=msdp`);

  const session = await requireAuth();
  const access = await getCareAccess(session, followUp.churchId);
  const isCurrentAssignee =
    session.user.id === followUp.assignedConseillerMsdpId ||
    session.user.id === followUp.assignedProfile?.userId;
  if (!access.canOverview && !isCurrentAssignee) return notFound();

  const name = followUp.firstName && followUp.lastName
    ? `${followUp.firstName} ${followUp.lastName}`
    : `${followUp.request?.firstName ?? ""} ${followUp.request?.lastName ?? ""}`.trim();

  const [history, related] = await Promise.all([
    getCareHistory("followups", id),
    followUp.personJourneyId
      ? listRelatedItems(followUp.personJourneyId, { kind: "followup", id })
      : Promise.resolve([]),
  ]);
  // Dossier d'accueil et parcours : liens seulement si le lecteur y a accès dans l'intégration
  // (équipe, MSDP, Admin/Secrétaire ; un berger seulement pour une demande de ses familles).
  const integrationAccess = registry.has("integration")
    ? await requireIntegrationAccess(followUp.churchId).catch(() => null)
    : null;
  const requestFamilyId = followUp.requestId
    ? (await prisma.familyIntegrationRequest.findUnique({ where: { id: followUp.requestId }, select: { assignedFamilyId: true } }))?.assignedFamilyId ?? null
    : null;
  const showRequestLink = Boolean(followUp.requestId && integrationAccess && isInIntegrationScope(integrationAccess.scope, requestFamilyId));
  const showParcoursLink = Boolean(followUp.personJourneyId && integrationAccess && !integrationAccess.scope.scoped);

  const wasHandedBack = followUp.status === "SUBMITTED" && history.at(-1)?.action === "handback";

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader className="mb-6" eyebrow="Suivi de nouveau converti" title={name || "—"}>
        <div className="flex flex-wrap gap-1.5">
          <StatusChip tone={STATUS_TONE[followUp.status] ?? "neutral"}>{STATUS_LABEL[followUp.status] ?? followUp.status}</StatusChip>
          {wasHandedBack && <StatusChip tone="warning">Rendu par le référent</StatusChip>}
        </div>
      </PageHeader>

      <div className="mb-4 flex flex-col gap-3">
        {(followUp.phone || followUp.email) && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {followUp.phone && (
              <a href={`tel:${followUp.phone.replaceAll(" ", "")}`} className="font-medium text-brand-text underline">
                {followUp.phone}
              </a>
            )}
            {followUp.email && (
              <a href={`mailto:${followUp.email}`} className="font-medium text-brand-text underline">
                {followUp.email}
              </a>
            )}
          </div>
        )}
        {(showRequestLink || showParcoursLink) && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {showRequestLink && followUp.requestId && (
              <Link href={paths.integration.request(followUp.requestId)} className="font-medium text-brand-text underline">
                Voir le dossier d&apos;accueil
              </Link>
            )}
            {showParcoursLink && (
              <Link href={paths.integration.parcours()} className="font-medium text-brand-text underline">
                Voir le parcours
              </Link>
            )}
          </div>
        )}
        {followUp.assignedConseillerMsdp && (
          <p className="text-sm text-ink-muted">
            Référent : <strong>{followUp.assignedConseillerMsdp.name ?? followUp.assignedConseillerMsdp.email}</strong>
          </p>
        )}
        {followUp.assignedProfile && (
          <p className="text-sm text-ink-muted">
            Référent : <strong>{followUp.assignedProfile.name}</strong>
          </p>
        )}
        {followUp.notes && <p className="text-sm text-ink-muted whitespace-pre-line">{followUp.notes}</p>}
      </div>

      <FollowupActions
        followUpId={id}
        churchId={followUp.churchId}
        status={followUp.status}
        isReferent={access.canQualify}
        isCurrentAssignee={isCurrentAssignee}
        notes={followUp.notes ?? ""}
      />

      {access.canDelete && (
        <div className="mt-4 flex justify-end">
          <DeleteItemButton endpoint={`/api/care/followups/${id}`} redirectTo={paths.care()} />
        </div>
      )}

      <CareItemFooter
        related={related}
        relatedStatusLabels={RELATED_STATUS_LABEL}
        historyUrl={`/api/care/items/followups/${id}/history`}
        statusLabels={STATUS_LABEL}
        actionLabels={HISTORY_ACTION_LABELS}
      />
    </div>
  );
}
