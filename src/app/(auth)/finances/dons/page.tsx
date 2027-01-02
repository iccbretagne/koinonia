import { forbidden } from "next/navigation";
import { requireAuth, getCurrentChurchId, requireChurchPermission } from "@/lib/auth";
import { getFinanceContext } from "@/lib/finance-access";
import SteeringNotice from "../SteeringNotice";
import { getGivingSettings } from "@/modules/giving";
import { PageHeader } from "@/components/ui";
import GivingSettingsClient from "./GivingSettingsClient";
import { paths } from "@/lib/paths";

export default async function GivingSettingsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ support?: string | string[] }>;
}) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  try {
    await requireChurchPermission("giving:manage", churchId);
  } catch {
    forbidden();
  }
  // Jamais déléguée (spec 106) : on n'affiche pas ses propres coordonnées bancaires sous le nom
  // d'une autre église.
  const { steering } = await getFinanceContext(session);
  if (steering) return <SteeringNotice title="La page de dons ne se confie pas" churchName={steering.churchName} />;

  const settings = await getGivingSettings(churchId);
  const canEditChurch = await requireChurchPermission("church:settings", churchId).then(
    () => true,
    () => false
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Page de dons"
        description="La page publique où chacun trouve comment donner, et la slide projetée au culte."
      />
      <GivingSettingsClient
        settings={settings}
        churchSettingsHref={canEditChurch ? paths.admin.church(churchId) : null}
        initialSupport={(await searchParams).support === "slide" ? "slide" : "page"}
      />
    </div>
  );
}
