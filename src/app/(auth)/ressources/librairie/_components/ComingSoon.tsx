import { Hammer } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { BOOKSHOP_SCREENS, type BookshopScreen } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";

/**
 * Écran de la librairie pas encore livré (spec 097, lot 0) : gardé comme l'écran final (404 sans
 * la capacité requise), il annonce le lot qui le remplira.
 */
export default async function ComingSoon({ screen }: { readonly screen: BookshopScreen }) {
  await requireBookshopPage(screen);
  const def = BOOKSHOP_SCREENS[screen];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={def.title} />
      <EmptyState
        icon={Hammer}
        title="Cet écran arrive bientôt"
        description={`La librairie rejoint Koinonia par étapes : cet écran arrive avec le lot ${def.lot}. En attendant, l'équipe continue d'utiliser eLib.`}
      />
    </div>
  );
}
