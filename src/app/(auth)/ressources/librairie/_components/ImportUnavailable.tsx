import Link from "next/link";
import { Hourglass } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { buttonClasses } from "@/components/ui/button-classes";
import { paths } from "@/lib/paths";

/** Écran de saisie pure (caisse, scanner) pendant la reprise depuis eLib (spec 097, lot 8a). */
export default function ImportUnavailable({ title }: { readonly title: string }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} />
      <EmptyState
        icon={Hourglass}
        title="Indisponible pendant la reprise"
        description="Les données d'eLib sont en cours de reprise : rien ne peut être saisi jusqu'à la bascule. Les ventes et le stock repris se consultent déjà."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href={paths.bookshop.ventes()} className={buttonClasses("secondary")}>
              Voir les ventes
            </Link>
            <Link href={paths.bookshop.stock()} className={buttonClasses("secondary")}>
              Voir le stock
            </Link>
          </div>
        }
      />
    </div>
  );
}
