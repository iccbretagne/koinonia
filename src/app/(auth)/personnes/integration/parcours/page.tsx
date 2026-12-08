import { forbidden } from "next/navigation";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { canEditTraining, requireIntegrationAccess } from "@/modules/integration";
import { prisma } from "@/lib/prisma";
import ParcoursView, { type Journey } from "./ParcoursView";

export default async function ParcoursPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  // Accès complet à l'intégration (jalons, création) ou droit de cocher les formations (pôle
  // formation, spec 100) : ce dernier ne voit que les formations et l'assiduité en écriture.
  const trainingEditable = await canEditTraining(session, churchId);
  const integration = await requireIntegrationAccess(churchId).catch(() => null);
  const fullAccess = Boolean(integration && !integration.scope.scoped);
  if (!fullAccess && !trainingEditable) {
    forbidden();
  }

  const journeys = await prisma.personJourney.findMany({
    where: { churchId },
    orderBy: { createdAt: "desc" },
    include: {
      sourceRequest: { select: { id: true, status: true, assignedFamilyName: true } },
    },
  });

  return (
    <ParcoursView
      churchId={churchId}
      initialJourneys={journeys as unknown as Journey[]}
      canEditTraining={trainingEditable}
      canEditMilestones={fullAccess}
    />
  );
}
