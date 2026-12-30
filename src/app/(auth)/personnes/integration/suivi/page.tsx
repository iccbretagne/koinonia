import { forbidden } from "next/navigation";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import {
  canEditTraining,
  getJourneyRoles,
  listJourneyMilestones,
  referentJourneyIds,
  requireIntegrationAccess,
} from "@/modules/integration";
import { editableMilestoneIds } from "@/modules/integration/schemas";
import { prisma } from "@/lib/prisma";
import SuiviView, { type Journey } from "./SuiviView";

/** Suivi des arrivants (ex-« Parcours », spec 102) : jalons paramétrés par l'église. */
export default async function SuiviPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  // Accès complet à l'intégration (création, notes) ou droit de cocher des jalons sans accès
  // complet (pôle formation, équipe MSDP).
  const partialAccess = await canEditTraining(session, churchId);
  const integration = await requireIntegrationAccess(churchId).catch(() => null);
  const fullAccess = Boolean(integration && !integration.scope.scoped);
  if (!fullAccess && !partialAccess) {
    forbidden();
  }

  const [milestones, roles, journeys] = await Promise.all([
    listJourneyMilestones(churchId),
    getJourneyRoles(session, churchId),
    prisma.personJourney.findMany({
      where: { churchId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        email: true,
        notes: true,
        createdAt: true,
        sourceRequest: { select: { id: true, status: true, assignedFamilyName: true } },
        progress: { select: { key: true, reachedAt: true } },
      },
    }),
  ]);
  const referent = await referentJourneyIds(
    journeys.map((j) => j.id),
    session.user.id!
  );

  return (
    <SuiviView
      churchId={churchId}
      milestones={milestones}
      initialJourneys={journeys.map((j) => ({
        ...j,
        // Coordonnées et notes : accès complet seulement ; cocher un jalon n'en a pas besoin.
        ...(fullAccess ? {} : { phone: null, email: null, notes: null }),
        createdAt: j.createdAt.toISOString(),
        progress: j.progress.map((p) => ({ key: p.key, reachedAt: p.reachedAt.toISOString() })),
        editable: editableMilestoneIds(milestones, roles, referent.has(j.id)),
      })) satisfies Journey[]}
      defaultEditable={editableMilestoneIds(milestones, roles, false)}
      canCreate={fullAccess}
      showContacts={fullAccess}
    />
  );
}
