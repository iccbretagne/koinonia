import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import {
  isInIntegrationScope,
  requireIntegrationAccess,
  getIntegrationSettings,
  isRelanceDue,
  canDeleteIntegrationRequest,
} from "@/modules/integration";
import { registry } from "@/lib/registry";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import RequestDetail from "./RequestDetail";
import DeleteItemButton from "@/components/DeleteItemButton";
import { paths } from "@/lib/paths";

export default async function IntegrationRequestDetailPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  const req = await prisma.familyIntegrationRequest.findUnique({
    where: { id },
    include: {
      assignedBerger: { select: { id: true, name: true, email: true } },
      member: { select: { id: true, firstName: true, lastName: true } },
      personJourney: {
        select: {
          id: true,
          integratedInFamily: true,
          familyIntegratedAt: true,
          pcnc001At: true,
          pcnc101At: true,
          pcnc201At: true,
          rttAt: true,
          assiduous: true,
          assiduousAt: true,
          isStar: true,
          starSince: true,
          inDiscipleship: true,
          discipleshipSince: true,
        },
      },
    },
  });

  if (req?.churchId !== churchId) return notFound();

  // Rendez-vous pastoral et suivi MSDP nés de cette demande : propriété de `care` (spec 052,
  // ADR-0015) — orchestré ici plutôt qu'importé dans `integration` (aucun import entre modules).
  const [appointmentRequest, msdpFollowUp] = registry.has("care")
    ? await Promise.all([
        (await import("@/modules/care")).getAppointmentSummaryBySourceRequestId(id),
        (await import("@/modules/care")).getMsdpFollowUpByIntegrationRequestId(id),
      ])
    : [null, null];

  const { scope } = await requireIntegrationAccess(churchId);

  if (!isInIntegrationScope(scope, req.assignedFamilyId))
    return notFound();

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
        request={req}
        appointmentRequest={appointmentRequest}
        msdpFollowUp={msdpFollowUp}
        churchId={churchId}
        isScoped={scope.scoped}
        currentUserId={session.user.id!}
        relanceDue={relanceDue}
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
