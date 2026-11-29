import Link from "next/link";
import { Pencil } from "lucide-react";
import { EmptyState, PageHeader, buttonClasses } from "@/components/ui";
import { paths } from "@/lib/paths";
import type { GuidePublishedView } from "@/modules/integration";
import GuideReader from "./GuideReader";

/** En-tête et contenu communs à l'accueil du guide et à ses chapitres. */
export default function GuidePage({ published, canEdit, chapter }: { readonly published: GuidePublishedView | null; readonly canEdit: boolean; readonly chapter?: string }) {
  const edit = canEdit && (
    <Link href={paths.integration.guideEdit()} className={buttonClasses("secondary")}>
      <Pencil className="size-4" aria-hidden="true" /> Rédiger le guide
    </Link>
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Guide du conseiller" description="Réservé à l'équipe d'intégration et aux bergers : ne le diffusez pas." />
      {edit && <div className="flex justify-end">{edit}</div>}
      {published ? (
        <GuideReader document={published.document} chapter={chapter} publishedAt={published.publishedAt} />
      ) : (
        <EmptyState title="Le guide n'est pas encore publié" description={canEdit ? "Préparez le brouillon puis publiez-le pour que l'équipe le lise." : "Il apparaîtra ici dès sa publication."} />
      )}
    </div>
  );
}
