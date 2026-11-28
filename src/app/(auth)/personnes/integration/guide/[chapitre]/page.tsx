import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { getPublishedGuide } from "@/modules/integration";
import { requireGuideRead } from "@/modules/integration/auth";
import GuidePage from "../GuidePage";

export const metadata: Metadata = { title: "Guide du conseiller", robots: { index: false, follow: false } };

/** Lien direct vers un chapitre : mêmes droits que l'accueil, revérifiés à chaque affichage. */
export default async function GuideChapterPage({ params }: { readonly params: Promise<{ chapitre: string }> }) {
  const { chapitre } = await params;
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  const { access } = await requireGuideRead(churchId).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  const published = await getPublishedGuide(churchId);
  // Chapitre inconnu, masqué ou non publié : même réponse.
  if (!published?.document.pages.some((p) => p.slug === chapitre)) notFound();
  return <GuidePage published={published} canEdit={access.edit} chapter={chapitre} />;
}
