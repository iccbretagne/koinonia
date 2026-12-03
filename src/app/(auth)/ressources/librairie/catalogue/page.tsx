import PageHeader from "@/components/ui/PageHeader";
import { catalogSuggestions, listBooks } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import CatalogClient from "./CatalogClient";

export default async function Page() {
  const { churchId, access, writable } = await requireBookshopPage("catalogue");
  const [books, suggestions] = await Promise.all([listBooks(churchId), catalogSuggestions(churchId)]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Catalogue" description="Les livres et packs de la librairie, actifs ou retirés." />
      <CatalogClient books={books} suggestions={suggestions} canManage={writable && access.manage} />
    </div>
  );
}
