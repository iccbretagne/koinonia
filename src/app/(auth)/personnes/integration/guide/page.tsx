import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { getPublishedGuide } from "@/modules/integration";
import { requireGuideRead } from "@/modules/integration/auth";
import GuidePage from "./GuidePage";

export const metadata: Metadata = { title: "Guide du conseiller", robots: { index: false, follow: false } };

/** Accueil du guide du conseiller (spec 094) : contenu privé, version publiée seulement. */
export default async function GuideHomePage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;
  const { access } = await requireGuideRead(churchId).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  return <GuidePage published={await getPublishedGuide(churchId)} canEdit={access.edit} />;
}
