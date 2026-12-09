import { forbidden } from "next/navigation";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { getCareAccess, getCareStats } from "@/modules/care";
import { journeyStats } from "@/modules/integration";
import { registry } from "@/lib/registry";
import { PageHeader } from "@/components/ui";
import CareStatsView from "./CareStatsView";

export default async function CareStatsPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  const access = await getCareAccess(session, churchId);
  if (!access.canOverview) {
    forbidden();
  }

  // Jalons du suivi des arrivants : module `integration`, lu seulement s'il est actif.
  const [stats, journey] = await Promise.all([
    getCareStats(churchId),
    registry.has("integration") ? journeyStats(churchId) : { total: 0, stats: [] },
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Suivi pastoral" title="Statistiques" />
      <CareStatsView {...stats} journeyMilestones={journey.stats} journeyTotal={journey.total} />
    </div>
  );
}
