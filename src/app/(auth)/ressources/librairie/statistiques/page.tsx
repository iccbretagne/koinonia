import PageHeader from "@/components/ui/PageHeader";
import { parisParts } from "@/lib/paris-time";
import { bookshopDashboard, bookshopStats } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import { statsQuerySchema } from "@/modules/bookshop/schemas";
import StatsClient from "./StatsClient";

export default async function Page({ searchParams }: { readonly searchParams: Promise<{ du?: string; au?: string }> }) {
  const { churchId } = await requireBookshopPage("statistiques");
  const parsed = statsQuerySchema.safeParse(await searchParams);
  const q = parsed.success ? parsed.data : {};
  const [stats, dashboard] = await Promise.all([bookshopStats(churchId, q), bookshopDashboard(churchId, q)]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Statistiques de la librairie" description="Tableau de bord croisé (cliquer une valeur filtre tout), matrice Data Studio et tableaux détaillés." />
      <StatsClient stats={stats} dashboard={dashboard} today={parisParts(new Date()).day} />
    </div>
  );
}
