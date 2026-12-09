import { PageHeader, Tabs } from "@/components/ui";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { prisma } from "@/lib/prisma";
import {
  requireIntegrationSettingsAccess,
  getIntegrationSettings,
  buildDefaultPrivacyNotice,
  getJourneyMilestoneConfig,
} from "@/modules/integration";
import { DelaysSettings, PublicFormSettings } from "./IntegrationSettingsClient";
import MilestonesSettings from "./MilestonesSettings";

/** Onglets des paramètres : un sujet par onglet, chacun avec son propre enregistrement. */
const TABS = [
  { key: "suivi", label: "Jalons du suivi" },
  { key: "formulaire", label: "Formulaire d'accueil" },
  { key: "relances", label: "Relances" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default async function IntegrationSettingsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ onglet?: string }>;
}) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  await requireIntegrationSettingsAccess(churchId);

  const { onglet } = await searchParams;
  const tab: TabKey = TABS.find((t) => t.key === onglet)?.key ?? "suivi";

  return (
    <div className="max-w-2xl">
      <PageHeader
        className="mb-4"
        eyebrow="Intégration"
        title="Paramètres"
        description="Jalons du suivi des arrivants, formulaire public d'accueil et délais de relance."
      />
      <Tabs
        ariaLabel="Paramètres de l'intégration"
        className="mb-6"
        tabs={TABS.map((t) => ({
          href: paths.integration.parametres(t.key === "suivi" ? undefined : { onglet: t.key }),
          label: t.label,
          active: t.key === tab,
        }))}
      />
      <TabContent tab={tab} churchId={churchId} />
    </div>
  );
}

/** Seul l'onglet affiché charge ses données. */
async function TabContent({ tab, churchId }: { readonly tab: TabKey; readonly churchId: string }) {
  if (tab === "suivi") {
    return <MilestonesSettings churchId={churchId} initial={await getJourneyMilestoneConfig(churchId)} />;
  }
  const settings = await getIntegrationSettings(churchId);
  if (tab === "relances") return <DelaysSettings key="relances" churchId={churchId} settings={settings} />;
  const church = await prisma.church.findUnique({ where: { id: churchId }, select: { name: true } });
  return (
    <PublicFormSettings
      key="formulaire"
      churchId={churchId}
      settings={settings}
      defaultNotice={buildDefaultPrivacyNotice(church?.name ?? "L'église")}
    />
  );
}
