import { forbidden } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader, buttonClasses } from "@/components/ui";
import { getServingDurations, getServingForm } from "@/modules/serving";
import { requireServingActor } from "@/modules/serving/auth";
import ServingFormBuilder from "./ServingFormBuilder";
import { paths } from "@/lib/paths";

/**
 * Formulaire de candidature de l'église (spec 103) : construit et mis en ligne par
 * l'administration et les responsables / adjoints du PVS, consulté par le reste de l'équipe.
 */
export default async function CandidaturesFormulairePage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  const actor = await requireServingActor(churchId);
  if (!actor.canManage) {
    forbidden();
  }
  const [view, durations, church] = await Promise.all([
    getServingForm(actor),
    getServingDurations(churchId),
    prisma.church.findUniqueOrThrow({ where: { id: churchId }, select: { name: true } }),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Link href={paths.candidatures()} className={`${buttonClasses("ghost", "sm")} self-start`}>
        <ArrowLeft className="size-4" aria-hidden="true" /> Retour aux candidatures
      </Link>
      <PageHeader
        title="Formulaire de candidature"
        description="Questions posées aux personnes qui veulent servir. Les modifications restent en brouillon jusqu'à la mise en ligne ; les candidatures déjà reçues ne changent jamais."
      />
      <ServingFormBuilder churchId={churchId} churchName={church.name} retentionMonths={durations.retentionMonths} initial={view} />
    </div>
  );
}
