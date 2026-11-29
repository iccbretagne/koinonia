"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Images } from "lucide-react";
import { Select, Switch, buttonClasses } from "@/components/ui";
import { PALETTE_KEYS, PALETTE_LABEL, SITE_FONTS, SITE_FONT_LABEL, type SiteDocument } from "@/lib/site-engine/site-schemas";
import { BackgroundFields, ImageField, type ImageTools } from "./SiteFields";

export function Card({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Champs du thème d'un site (couleurs, polices, logo, en-tête, fond), partagés entre les sites
 * d'événement et le portail (spec 094). `bulkImagesHref` : lien « Déposer plusieurs images », propre
 * à l'usage (absent = pas de lien).
 */
export default function ThemeFields({
  doc,
  edit,
  tools,
  bulkImagesHref,
}: {
  readonly doc: SiteDocument;
  readonly edit: (fn: (d: SiteDocument) => void) => void;
  readonly tools: ImageTools;
  readonly bulkImagesHref?: string;
}) {
  return (
    <>
      <Card title="Couleurs">
        <div className="grid grid-cols-2 gap-3">
          {PALETTE_KEYS.map((key) => (
            <label key={key} className="flex min-h-11 items-center gap-2 text-[15px] text-ink">
              <input type="color" value={doc.theme.colors[key]} onChange={(e) => edit((d) => void (d.theme.colors[key] = e.target.value.toLowerCase()))} className="size-11 shrink-0 cursor-pointer rounded-control border border-control-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" />
              {PALETTE_LABEL[key]}
            </label>
          ))}
        </div>
      </Card>
      <Card title="Polices">
        <Select label="Titres" value={doc.theme.fonts.heading} options={SITE_FONTS.map((f) => ({ value: f, label: SITE_FONT_LABEL[f] }))} onChange={(e) => edit((d) => void (d.theme.fonts.heading = e.target.value as (typeof SITE_FONTS)[number]))} />
        <Select label="Texte" value={doc.theme.fonts.body} options={SITE_FONTS.map((f) => ({ value: f, label: SITE_FONT_LABEL[f] }))} onChange={(e) => edit((d) => void (d.theme.fonts.body = e.target.value as (typeof SITE_FONTS)[number]))} />
      </Card>
      <Card title="Images et fond">
        {bulkImagesHref && (
          <Link href={bulkImagesHref} className={`${buttonClasses("secondary")} self-start`}>
            <Images aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Déposer plusieurs images
          </Link>
        )}
        <ImageField label="Logo" current={doc.theme.logoAssetId} tools={tools} onPick={(id) => edit((d) => void (d.theme.logoAssetId = id))} onClear={() => edit((d) => void delete d.theme.logoAssetId)} />
        <ImageField label="Image d'en-tête" current={doc.theme.headerAssetId} tools={tools} onPick={(id) => edit((d) => void (d.theme.headerAssetId = id))} onClear={() => edit((d) => void delete d.theme.headerAssetId)} />
        <BackgroundFields label="Fond de page" value={doc.theme.background} tools={tools} onChange={(bg) => edit((d) => void (d.theme.background = bg))} />
        <Switch label="Apparition légère des bandes" description="Coupée pour les personnes qui demandent moins d'animations." checked={!!doc.theme.animations} onChange={(on) => edit((d) => void (d.theme.animations = on || undefined))} />
      </Card>
    </>
  );
}
