import { PageHeader } from "@/components/ui";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { parseEmailList } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import {
  requireIntegrationSettingsAccess,
  getIntegrationSettings,
  buildDefaultPrivacyNotice,
} from "@/modules/integration";
import IntegrationSettingsClient from "./IntegrationSettingsClient";

export default async function IntegrationSettingsPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  await requireIntegrationSettingsAccess(churchId);

  const [settings, church] = await Promise.all([
    getIntegrationSettings(churchId),
    prisma.church.findUnique({ where: { id: churchId }, select: { name: true, secretariatEmails: true } }),
  ]);
  const defaultNotice = buildDefaultPrivacyNotice(
    church?.name ?? "L'église",
    parseEmailList(church?.secretariatEmails)[0] ?? null
  );

  return (
    <div className="max-w-xl">
      <PageHeader
        className="mb-6"
        eyebrow="Intégration"
        title="Paramètres"
        description="Délais de relance des demandes en attente, formulaire public d'accueil (information sur les données, choix de l'intention)."
      />
      <IntegrationSettingsClient churchId={churchId} settings={settings} defaultNotice={defaultNotice} />
    </div>
  );
}
