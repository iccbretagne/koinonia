import type { Metadata } from "next";
import { connection } from "next/server";
import PublicShell from "@/components/ticketing/PublicShell";
import { Alert } from "@/components/ui";
import { getTurnstileSiteKey } from "@/lib/turnstile";
import { publicStorefront } from "@/modules/bookshop";
import { RESERVATION_RETENTION_DAYS } from "@/modules/bookshop/schemas";
import { canPreviewStorefront } from "./_preview";
import StorefrontClient from "./StorefrontClient";

type Params = { readonly params: Promise<{ churchSlug: string }> };

export const metadata: Metadata = { title: "Librairie", robots: { index: false } };

/**
 * Vitrine publique de la librairie (spec 097, lot 5), sans connexion. Église inconnue ou vitrine
 * coupée : même « page non disponible ».
 */
export default async function StorefrontPage({ params }: Params) {
  const { churchSlug } = await params;
  await connection();
  let store = await publicStorefront(churchSlug);
  const preview = !store && (await canPreviewStorefront(churchSlug));
  if (preview) store = await publicStorefront(churchSlug, true);
  if (!store) {
    return (
      <PublicShell eyebrow="Koinonia" title="Page non disponible">
        <Alert tone="info" title="Cette page n'est pas disponible.">
          Le lien est peut-être incorrect, ou la vitrine a été fermée.
        </Alert>
      </PublicShell>
    );
  }
  return (
    <PublicShell width="wide" eyebrow={store.church.name} title="Librairie" subtitle={store.church.intro ?? undefined}>
      {preview && (
        <Alert tone="info" title="Aperçu réservé aux responsables de la librairie." className="mb-4">
          La vitrine n&apos;est pas ouverte au public (coupée dans les réglages, ou librairie en mode reprise). Les réservations sont désactivées dans cet aperçu.
        </Alert>
      )}
      <StorefrontClient preview={preview} churchSlug={store.church.slug} churchName={store.church.name} books={store.books} siteKey={getTurnstileSiteKey()} retentionDays={RESERVATION_RETENTION_DAYS} />
    </PublicShell>
  );
}
