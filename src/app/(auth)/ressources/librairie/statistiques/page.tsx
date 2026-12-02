import PageHeader from "@/components/ui/PageHeader";
import { bookshopStats } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import { statsQuerySchema } from "@/modules/bookshop/schemas";
import StatsClient from "./StatsClient";

export default async function Page({ searchParams }: { readonly searchParams: Promise<{ du?: string; au?: string }> }) {
  const { churchId } = await requireBookshopPage("statistiques");
  const parsed = statsQuerySchema.safeParse(await searchParams);
  const stats = await bookshopStats(churchId, parsed.success ? parsed.data : {});
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Statistiques de la librairie" description="Chiffre d'affaires, meilleures ventes, origines, moyens de paiement, typologie des acheteurs et stock dormant." />
      <StatsClient stats={stats} />
    </div>
  );
}
