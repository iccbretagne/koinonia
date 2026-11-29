import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import SiteRenderer from "@/components/site/SiteRenderer";
import { visibleDocument } from "@/lib/site-engine/site-schemas";
import { publicPortal } from "@/modules/portal";
import { portalJourneys } from "../../_journeys";

type Params = { readonly params: Promise<{ slug: string; page?: string[] }> };

const assetUrlOf = (slug: string) => (id: string, width?: number) => `/api/portal/public/${encodeURIComponent(slug)}/assets/${id}${width ? `?w=${width}` : ""}`;

const appUrl = () => process.env.APP_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL || "http://localhost:3000";

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const view = await publicPortal(slug);
  if (!view) return { title: "Page non disponible", robots: { index: false, follow: false } };
  const doc = visibleDocument(view.document);
  const hero = doc.pages[0].sections.flatMap((s) => s.blocks).find((b) => b.kind === "hero");
  const title = `Bienvenue — ${view.churchName}`;
  const description = hero?.tagline || `Découvrez ${view.churchName} et gardons le lien.`;
  const image = (hero?.background?.kind === "image" ? hero.background.assetId : undefined) ?? doc.theme.headerAssetId ?? doc.theme.logoAssetId;
  return {
    metadataBase: new URL(appUrl()),
    title,
    description,
    openGraph: { title, description, type: "website", ...(image ? { images: [assetUrlOf(slug)(image, 1280)] } : {}) },
  };
}

/**
 * Portail d'accueil public d'une église (spec 094) : ni session, ni cookie, ni donnée nominative.
 * Seule la version publiée est lue ; adresse inconnue, portail jamais publié ou retiré répondent
 * la même page.
 */
export default async function PortalPage({ params }: Params) {
  await connection();
  const { slug, page } = await params;
  if (page && page.length > 1) notFound();
  const view = await publicPortal(slug);
  if (!view) return <Unavailable />;
  const { journeys } = await portalJourneys(view.churchId, view.churchSlug);
  // Filtré ici aussi : rien de masqué ne quitte le serveur.
  const doc = visibleDocument(view.document, journeys);
  const pageSlug = page?.[0];
  if (pageSlug && !doc.pages.some((p) => p.slug === pageSlug)) notFound();
  const first = doc.pages[0].slug;
  const base = `/bienvenue/${encodeURIComponent(slug)}`;
  return (
    <SiteRenderer
      document={doc}
      journeys={journeys}
      title={view.churchName}
      pageSlug={pageSlug}
      assetUrl={assetUrlOf(slug)}
      pageHref={(p) => (p === first ? base : `${base}/${p}`)}
      fullHeight
    />
  );
}

/** Même réponse dans tous les cas : elle ne dit pas pourquoi. */
function Unavailable() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-bg px-4 text-center">
      <h1 className="font-display text-xl font-bold text-ink">Page non disponible</h1>
      <p className="max-w-md text-ink-muted">Cette page n&apos;est pas disponible pour le moment.</p>
    </main>
  );
}
