import type { Metadata } from "next";
import { connection } from "next/server";
import PublicShell from "@/components/ticketing/PublicShell";
import { Alert } from "@/components/ui";
import { getTurnstileSiteKey } from "@/lib/turnstile";
import { publicStorefront } from "@/modules/bookshop";
import { RESERVATION_RETENTION_DAYS } from "@/modules/bookshop/schemas";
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
  const store = await publicStorefront(churchSlug);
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
    <PublicShell eyebrow={store.church.name} title="Librairie" subtitle={store.church.intro ?? undefined}>
      <StorefrontClient churchSlug={store.church.slug} churchName={store.church.name} books={store.books} siteKey={getTurnstileSiteKey()} retentionDays={RESERVATION_RETENTION_DAYS} />
    </PublicShell>
  );
}
