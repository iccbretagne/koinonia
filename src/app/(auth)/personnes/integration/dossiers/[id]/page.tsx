import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import {
  isInIntegrationScope,
  requireIntegrationAccess,
  getIntegrationSettings,
  isRelanceDue,
  canDeleteIntegrationRequest,
  canEditTraining,
  getJourneyRoles,
  listJourneyMilestones,
  getWelcomeAccess,
  isIntegrationMember,
} from "@/modules/integration";
import { registry } from "@/lib/registry";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import RequestDetail from "./RequestDetail";
import DeleteItemButton from "@/components/DeleteItemButton";
import { paths } from "@/lib/paths";
import { ficheRights } from "./fiche-rights";
import { editableMilestoneIds } from "@/modules/integration/schemas";

/**
 * Fiche d'une personne reçue (spec 100) : le dossier d'accueil, avec ses deux pistes —
 * Intégration (équipe puis berger) et MSDP (référent) — et son parcours. Les droits de lecture de
 * chaque piste sont calculés ici (`ficheRights`) ; le suivi MSDP est projeté selon le niveau
 * autorisé avant d'atteindre le navigateur (jamais de notes pour un berger).
 */
export default async function IntegrationRequestDetailPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ id: string }>;
  readonly searchParams: Promise<{ piste?: string }>;
}) {
  const { id } = await params;
  const { piste } = await searchParams;
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  const req = await prisma.familyIntegrationRequest.findUnique({
    where: { id },
    include: {
      assignedBerger: { select: { id: true, name: true, email: true } },
      member: { select: { id: true, firstName: true, lastName: true } },
      personJourney: {
        select: { id: true, progress: { select: { key: true, reachedAt: true } } },
      },
    },
  });

  if (req?.churchId !== churchId) return notFound();

  // Rendez-vous pastoral et suivi MSDP nés de cette demande : propriété de `care` (spec 052,
  // ADR-0015) — orchestré ici plutôt qu'importé dans `integration` (aucun import entre modules).
  const care = registry.has("care") ? await import("@/modules/care") : null;
  const [appointmentRequest, msdpFollowUp] = care
    ? await Promise.all([
        care.getAppointmentSummaryBySourceRequestId(id),
        care.getMsdpFollowUpByIntegrationRequestId(id),
      ])
    : [null, null];

  const integration = await requireIntegrationAccess(churchId).catch(() => null);
  const userId = session.user.id!;
  // Équipes au sens des gardes existantes (responsables et adjoints, `user_departments`) : le
  // détail MSDP suit la règle du module care, l'intégration celle de `requireIntegrationAccess`.
  const [welcome, integrationTeam, msdpTeam, trainingRole, careAccess, canStart] = await Promise.all([
    getWelcomeAccess(session, churchId),
    isIntegrationMember(session, churchId),
    care ? care.isMsdpTeamMember(session, churchId) : false,
    canEditTraining(session, churchId),
    care ? care.getCareAccess(session, churchId) : null,
    care ? care.canStartFollowUp(session, churchId) : false,
  ]);
  const isMsdpAssignee = Boolean(
    msdpFollowUp &&
      (msdpFollowUp.assignedConseillerMsdpId === userId || msdpFollowUp.assignedProfile?.userId === userId)
  );

  const rights = ficheRights({
    integrationAccess: integration
      ? integration.scope.scoped
        ? { scoped: true, inScope: isInIntegrationScope(integration.scope, req.assignedFamilyId) }
        : { scoped: false }
      : null,
    isIntegrationSide: welcome.manage || integrationTeam,
    isMsdpTeam: msdpTeam,
    careOverview: careAccess?.canOverview ?? false,
    careQualify: careAccess?.canQualify ?? false,
    isMsdpAssignee,
    followUp: { exists: Boolean(msdpFollowUp), sharedWithBerger: Boolean(msdpFollowUp?.sharedWithBergerAt) },
    trainingRole,
    canStartFollowUp: canStart,
  });
  if (!rights) return notFound();
  // Lien d'une notification MSDP (`?piste=msdp`) : la piste MSDP s'ouvre la première.
  if (piste === "msdp" && rights.msdp !== "none") rights.primary = "msdp";

  // Projection du suivi selon le niveau : notes retirées hors « detail ».
  const projectedFollowUp =
    msdpFollowUp && rights.msdp !== "none"
      ? { ...msdpFollowUp, notes: rights.msdp === "detail" ? msdpFollowUp.notes : null }
      : null;
  // Un lecteur sans accès à l'intégration (référent hors équipe) ne reçoit pas les notes du dossier.
  const projectedRequest =
    rights.integration === "full" || rights.integration === "berger" ? req : { ...req, notes: null };

  // Jalons du suivi (spec 102) : cochables selon le paramétrage ; le référent MSDP en charge
  // compte pour REFERENT.
  const [milestones, journeyRoles] = await Promise.all([listJourneyMilestones(churchId), getJourneyRoles(session, churchId)]);
  const editableMilestones = rights.canEditTraining || rights.integration === "full" ? editableMilestoneIds(milestones, journeyRoles, isMsdpAssignee) : [];

  const relanceDue = isRelanceDue(req, await getIntegrationSettings(churchId), new Date());
  const canDelete = await canDeleteIntegrationRequest(session, churchId);
  const blockedBy = [
    ...(appointmentRequest
      ? [{ label: "Demande de rendez-vous pastoral liée", href: paths.care.requestDetail(appointmentRequest.id) }]
      : []),
    ...(msdpFollowUp ? [{ label: "Suivi de nouveau converti lié", href: paths.care.followup(msdpFollowUp.id) }] : []),
  ];

  return (
    <div>
      <RequestDetail
        request={projectedRequest}
        appointmentRequest={appointmentRequest}
        msdpFollowUp={projectedFollowUp}
        churchId={churchId}
        isScoped={rights.integration !== "full"}
        currentUserId={userId}
        relanceDue={relanceDue}
        rights={rights}
        milestones={milestones}
        editableMilestones={editableMilestones}
      />
      {canDelete && (
        <div className="mt-6 flex justify-end">
          <DeleteItemButton
            endpoint={`/api/integration/requests/${id}`}
            redirectTo={paths.integration.requests()}
            blockedBy={blockedBy}
          />
        </div>
      )}
    </div>
  );
}
