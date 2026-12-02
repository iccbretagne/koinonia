import PageHeader from "@/components/ui/PageHeader";
import { registry } from "@/lib/registry";
import { treasuryOverview } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import TreasuryClient from "./TreasuryClient";

export default async function Page() {
  const { churchId } = await requireBookshopPage("tresorerie");
  const accounts = registry.has("treasury")
    ? (await (await import("@/modules/treasury")).listAccounts(churchId, { includeArchived: false })).map((a) => ({ id: a.id, name: a.name }))
    : [];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Trésorerie de la librairie" description="Caisse de la librairie, sommes dues aux origines et reversements, remises à l'église et lien Metanoia." />
      <TreasuryClient data={await treasuryOverview(churchId)} accounts={accounts} />
    </div>
  );
}
