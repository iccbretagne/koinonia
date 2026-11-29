"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, List } from "lucide-react";
import { Button, SearchInput } from "@/components/ui";
import SiteRenderer from "@/components/site/SiteRenderer";
import { paths } from "@/lib/paths";
import type { SiteDocument, SitePage } from "@/lib/site-engine/site-schemas";
import { guideChapters, searchGuide } from "@/modules/integration/schemas";
import { guideAssetUrl, guideScreenHref } from "./screens";

/**
 * Lecture du guide du conseiller : sommaire, recherche (sur ce que le lecteur a reçu) et chapitre.
 * `onSelect` : aperçu de la rédaction, sans changer d'adresse.
 */
export default function GuideReader({
  document,
  chapter,
  publishedAt,
  onSelect,
}: {
  readonly document: SiteDocument;
  /** Adresse du chapitre affiché ; l'accueil du guide par défaut. */
  readonly chapter?: string;
  readonly publishedAt?: string | null;
  readonly onSelect?: (slug: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [tocOpen, setTocOpen] = useState(false);
  const page = document.pages.find((p) => p.slug === chapter) ?? document.pages[0];
  const href = (slug: string) => (slug === document.pages[0].slug ? paths.integration.guide() : paths.integration.guideChapter(slug));
  const hits = searchGuide(document, query);
  // Ordre de lecture : chaque chapitre suivi de ses sous-chapitres.
  const ordered = guideChapters(document).flatMap((c) => [c.page, ...c.children]);
  const at = ordered.findIndex((p) => p.slug === page.slug);
  const previous = ordered[at - 1];
  const next = ordered[at + 1];

  const chapterLink = (target: SitePage, label: React.ReactNode, className: string) =>
    onSelect ? (
      <button type="button" onClick={() => { onSelect(target.slug); setTocOpen(false); setQuery(""); }} aria-current={target.slug === page.slug ? "page" : undefined} className={`text-left ${className}`}>
        {label}
      </button>
    ) : (
      <Link href={href(target.slug)} onClick={() => { setTocOpen(false); setQuery(""); }} aria-current={target.slug === page.slug ? "page" : undefined} className={className}>
        {label}
      </Link>
    );
  const entry = (target: SitePage, indented = false) =>
    chapterLink(
      target,
      target.title,
      `flex min-h-11 w-full items-center rounded-control px-3 text-[15px] focus-visible:outline-2 focus-visible:outline-focus ${indented ? "pl-7" : ""} ${
        target.slug === page.slug ? "bg-surface-sunken font-semibold text-brand-text" : "text-ink hover:bg-surface-sunken"
      }`
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="min-w-0 space-y-3">
        <SearchInput aria-label="Rechercher dans le guide" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher dans le guide" />
        {query.trim() && (
          <div aria-live="polite" className="space-y-2">
            <p className="text-[13px] text-ink-muted">{hits.length === 0 ? "Aucun résultat." : `${hits.length} chapitre${hits.length > 1 ? "s" : ""} trouvé${hits.length > 1 ? "s" : ""}`}</p>
            <ul className="space-y-2">
              {hits.map((hit) => (
                <li key={hit.slug} className="rounded-card border border-line p-3">
                  {chapterLink(document.pages.find((p) => p.slug === hit.slug)!, hit.title, "font-semibold text-brand-text underline")}
                  <p className="text-[13px] text-ink-muted">{hit.excerpt}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button type="button" variant="secondary" className="w-full lg:hidden" aria-expanded={tocOpen} aria-controls="guide-toc" onClick={() => setTocOpen(!tocOpen)}>
          <List className="size-4" aria-hidden="true" /> Sommaire
        </Button>
        <nav id="guide-toc" aria-label="Sommaire du guide" className={`${tocOpen ? "block" : "hidden"} lg:block`}>
          <ul className="space-y-1">
            {guideChapters(document).map(({ page: parent, children }) => (
              <li key={parent.slug}>
                {entry(parent)}
                {children.length > 0 && <ul className="space-y-1">{children.map((child) => <li key={child.slug}>{entry(child, true)}</li>)}</ul>}
              </li>
            ))}
          </ul>
        </nav>
        {publishedAt && (
          <p className="text-[13px] text-ink-muted">
            Dernière publication le {new Date(publishedAt).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long" })}
          </p>
        )}
      </aside>

      <article className="min-w-0 space-y-4">
        <div className="overflow-hidden rounded-card border border-line">
          <SiteRenderer
            key={page.slug}
            document={document}
            pageSlug={page.slug}
            title="Guide du conseiller"
            chrome={false}
            assetUrl={guideAssetUrl}
            pageHref={onSelect ? () => "#" : href}
            screenHref={guideScreenHref}
            onNavigate={onSelect}
          />
        </div>
        <nav aria-label="Chapitres voisins" className="flex flex-wrap justify-between gap-3">
          {previous ? chapterLink(previous, <><ArrowLeft className="size-4" aria-hidden="true" /> {previous.title}</>, "inline-flex min-h-11 items-center gap-2 text-brand-text underline") : <span />}
          {next && chapterLink(next, <>{next.title} <ArrowRight className="size-4" aria-hidden="true" /></>, "inline-flex min-h-11 items-center gap-2 text-brand-text underline")}
        </nav>
      </article>
    </div>
  );
}
