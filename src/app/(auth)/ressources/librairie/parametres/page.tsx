import PageHeader from "@/components/ui/PageHeader";
import { listOrigins, listPublisherSites } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import SettingsClient from "./SettingsClient";

export default async function Page() {
  const { churchId } = await requireBookshopPage("parametres");
  const [origins, sites] = await Promise.all([listOrigins(churchId), listPublisherSites(churchId)]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Paramètres" description="Origines du stock et boutiques d'éditeurs interrogées par la recherche ISBN." />
      <SettingsClient origins={origins} sites={sites} />
    </div>
  );
}
