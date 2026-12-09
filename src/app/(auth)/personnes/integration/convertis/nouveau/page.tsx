import { notFound } from "next/navigation";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { canIntakeConvert } from "@/app/api/integration/convertis/_access";
import ConvertIntake from "./ConvertIntake";

/** Saisie rapide d'un nouveau converti par l'équipe MSDP (spec 100), avec recherche d'une fiche existante. */
export default async function NewConvertPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  if (!(await canIntakeConvert(session, churchId))) notFound();
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <PageHeader
        title="Nouveau converti"
        description="Cherchez d'abord si la personne a déjà une fiche : son suivi MSDP s'y ajoutera, sans doublon."
      />
      <ConvertIntake churchId={churchId} />
    </div>
  );
}
