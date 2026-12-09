import { PageHeader } from "@/components/ui";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  requireIntegrationSettingsAccess,
  getIntegrationSettings,
  buildDefaultPrivacyNotice,
  getJourneyMilestoneConfig,
} from "@/modules/integration";
import IntegrationSettingsClient from "./IntegrationSettingsClient";
import MilestonesSettings from "./MilestonesSettings";

export default async function IntegrationSettingsPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  await requireIntegrationSettingsAccess(churchId);

  const [settings, church, milestones] = await Promise.all([
    getIntegrationSettings(churchId),
    prisma.church.findUnique({ where: { id: churchId }, select: { name: true } }),
    getJourneyMilestoneConfig(churchId),
  ]);
  const defaultNotice = buildDefaultPrivacyNotice(church?.name ?? "L'église");

  return (
    <div className="max-w-xl">
      <PageHeader
        className="mb-6"
        eyebrow="Intégration"
        title="Paramètres"
        description="Délais de relance des demandes en attente, formulaire public d'accueil (information sur les données, choix de l'intention), jalons du suivi des arrivants."
      />
      <IntegrationSettingsClient churchId={churchId} settings={settings} defaultNotice={defaultNotice} />
      <hr className="my-8 border-line" />
      <MilestonesSettings churchId={churchId} initial={milestones} />
    </div>
  );
}
