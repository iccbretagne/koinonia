import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { getGuideDraft } from "@/modules/integration";
import { requireGuideEdit } from "@/modules/integration/auth";
import GuideEditor from "./GuideEditor";

export const metadata: Metadata = { title: "Rédaction du guide", robots: { index: false, follow: false } };

/** Rédaction du guide du conseiller (spec 094) : responsables de l'intégration, administration, secrétariat. */
export default async function GuideEditPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  await requireGuideEdit(churchId).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  const draft = await getGuideDraft(churchId, session.user.id);

  return (
    <div className="space-y-6">
      <PageHeader title="Rédaction du guide" description="Brouillon, aperçu et publication du guide du conseiller." />
      <GuideEditor initial={draft} />
    </div>
  );
}
