"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, IconButton, Input, Select, Textarea } from "@/components/ui";
import FileInput from "@/components/ui/FileInput";
import {
  BANNER_LAYOUTS,
  BANNER_LAYOUT_LABEL,
  BLOCK_COLUMNS,
  BLOCK_COLUMN_LABEL,
  BUTTON_STYLES,
  BUTTON_STYLE_LABEL,
  CARD_VARIANTS,
  CHANNEL_URL,
  CARD_VARIANT_LABEL,
  COVER_VEIL_DEFAULT,
  GALLERY_LAYOUTS,
  HERO_ALIGNS,
  HERO_ALIGN_LABEL,
  JOURNEYS,
  JOURNEY_INTENTIONS,
  JOURNEY_INTENTION_LABEL,
  JOURNEY_LABEL,
  PAGE_KINDS,
  PAGE_KIND_LABEL,
  SCREEN_TARGETS,
  SCREEN_TARGET_LABEL,
  SECTION_WIDTHS,
  SECTION_WIDTH_LABEL,
  SEPARATOR_STYLES,
  SITE_ICONS,
  SITE_LIMITS,
  SOCIAL_NETWORKS,
  SOCIAL_NETWORK_LABEL,
  journeyHref,
  type ButtonTarget,
  type JourneyLinks,
  type JourneyTarget,
  type ScreenTarget,
  type SiteBlock,
  type SiteBlockKind,
  type SiteButton,
  type SiteDocument,
  type SitePage,
  type SiteSection,
} from "@/lib/site-engine/site-schemas";
import { parseRichText, richTextToMarkdown } from "@/lib/site-engine/rich-text";
import { BackgroundFields, ImageField, ParsedTextarea, linesOf, paletteOptions, type ImageTools } from "./SiteFields";

/**
 * Éditeur des pages, bandes et blocs (spec 084, portail spec 094) : bornes affichées, un formulaire par
 * type de bloc. `usage` dit quels blocs et destinations proposer ; le schéma de l'usage fait foi à
 * l'enregistrement.
 */

export interface EditorDocuments {
  readonly list: readonly { id: string; name: string }[];
  readonly upload: (file: File, title: string, then: (id: string) => void) => void;
}

export interface EditorUsage {
  readonly usage: "event" | "portal" | "guide";
  /** Documents PDF disponibles (guide). */
  readonly documents?: EditorDocuments;
  /** Démarches disponibles (portail) : les autres sont signalées. */
  readonly journeys?: JourneyLinks;
  /** Formulaires ouverts au public, proposés comme destination. */
  readonly forms?: readonly { slug: string; title: string }[];
}
const Usage = createContext<EditorUsage>({ usage: "event" });

const UNAVAILABLE = "Démarche indisponible pour l'instant : rien ne s'affichera au public.";
/** Destination proposée par défaut à l'ajout d'un bouton. */
const defaultTarget = (usage: EditorUsage["usage"]): ButtonTarget => (usage === "portal" ? { journey: "family" } : usage === "guide" ? { screen: "dossiers" } : { booking: true });

type Edit = (fn: (d: SiteDocument) => void) => void;
const ICON_OPTIONS = SITE_ICONS.map((i) => ({ value: i, label: i }));
const BLOCK_LABEL: Record<SiteBlockKind, string> = {
  hero: "Bandeau d'accueil", richText: "Texte", image: "Image", gallery: "Galerie", palette: "Palette de couleurs", cards: "Cartes",
  doDont: "À faire / à éviter", icons: "Pictogrammes", faq: "Questions fréquentes", button: "Bouton", banner: "Bannière", separator: "Séparateur",
  heading: "Titre de section", schedule: "Rendez-vous de la semaine", links: "Tuiles de liens", channel: "Chaîne WhatsApp",
  checklist: "Liste à cocher", verse: "Verset", snippet: "Message à copier", document: "Document PDF",
};
const GUIDE_ONLY: readonly SiteBlockKind[] = ["checklist", "verse", "snippet", "document"];
const kindOptions = (usage: EditorUsage["usage"]) =>
  (Object.keys(BLOCK_LABEL) as SiteBlockKind[]).filter((k) => (k === "channel" ? usage === "portal" : !GUIDE_ONLY.includes(k) || usage === "guide")).map((k) => ({ value: k, label: BLOCK_LABEL[k] }));

function swap<T>(list: T[], i: number, dir: -1 | 1) {
  const j = i + dir;
  if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
}

function Move({ index, count, onMove, onDelete, onDuplicate, what }: { readonly index: number; readonly count: number; readonly onMove: (dir: -1 | 1) => void; readonly onDelete: () => void; readonly onDuplicate?: () => void; readonly what: string }) {
  return (
    <div className="flex gap-1">
      <IconButton size="sm" icon={ArrowUp} aria-label={`Monter ${what}`} disabled={index === 0} onClick={() => onMove(-1)} />
      <IconButton size="sm" icon={ArrowDown} aria-label={`Descendre ${what}`} disabled={index === count - 1} onClick={() => onMove(1)} />
      {onDuplicate && <IconButton size="sm" icon={Copy} aria-label={`Dupliquer ${what}`} onClick={onDuplicate} />}
      <IconButton size="sm" icon={Trash2} aria-label={`Supprimer ${what}`} onClick={onDelete} />
    </div>
  );
}

function Box({ title, actions, children }: { readonly title: string; readonly actions?: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="space-y-3 rounded-card border border-line p-3">
      <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold text-ink">{title}</h4>{actions}</div>
      {children}
    </div>
  );
}

const COMMON_TARGET_KINDS = [
  { value: "page", label: "Page du site" },
  { value: "url", label: "Lien externe (https)" },
  { value: "mailto", label: "Adresse email" },
  { value: "tel", label: "Téléphone" },
  { value: "anchor", label: "Ancre de cette page" },
];
const TARGET_KINDS = {
  event: [{ value: "booking", label: "Page d'inscription" }, ...COMMON_TARGET_KINDS],
  portal: [{ value: "journey", label: "Démarche de l'église" }, ...COMMON_TARGET_KINDS],
  guide: [{ value: "screen", label: "Écran de Koinonia" }, ...COMMON_TARGET_KINDS],
};
const STYLE_OPTIONS = BUTTON_STYLES.map((v) => ({ value: v, label: BUTTON_STYLE_LABEL[v] }));

/** Démarche de l'église : laquelle, avec quelle intention ou quel formulaire. */
function JourneyFields({ target, onChange }: { readonly target: JourneyTarget; readonly onChange: (t: ButtonTarget) => void }) {
  const { journeys, forms = [] } = useContext(Usage);
  const current = typeof target.journey === "string" ? target.journey : "form";
  const form = typeof target.journey === "string" ? "" : target.journey.form;
  const unavailable = journeys && !journeyHref(journeys, target) ? UNAVAILABLE : undefined;
  return (
    <>
      <Select
        label="Démarche"
        error={current === "form" ? undefined : unavailable}
        value={current}
        options={[...JOURNEYS.map((j) => ({ value: j, label: JOURNEY_LABEL[j] })), { value: "form", label: "Un formulaire de l'église" }]}
        onChange={(e) => {
          const v = e.target.value;
          onChange({ journey: v === "form" ? { form: forms[0]?.slug ?? "" } : (v as (typeof JOURNEYS)[number]) });
        }}
      />
      {current === "family" && (
        <Select
          label="Intention annoncée au formulaire"
          value={target.intention ?? ""}
          options={[{ value: "", label: "Aucune" }, ...JOURNEY_INTENTIONS.map((i) => ({ value: i, label: JOURNEY_INTENTION_LABEL[i] }))]}
          onChange={(e) => onChange({ journey: "family", ...(e.target.value && { intention: e.target.value as JourneyTarget["intention"] }) })}
        />
      )}
      {current === "form" && (
        <Select
          label="Formulaire"
          error={unavailable}
          value={form}
          options={[...(forms.some((f) => f.slug === form) ? [] : [{ value: form, label: form ? `${form} (indisponible)` : "Aucun formulaire ouvert au public" }]), ...forms.map((f) => ({ value: f.slug, label: f.title }))]}
          onChange={(e) => onChange({ journey: { form: e.target.value } })}
        />
      )}
    </>
  );
}

/** Destination d'un bouton : type puis valeur (la validation fait foi à l'enregistrement). */
function TargetFields({ target, onChange, pages, anchors }: { readonly target: ButtonTarget; readonly onChange: (t: ButtonTarget) => void; readonly pages: SitePage[]; readonly anchors: string[] }) {
  const { usage } = useContext(Usage);
  const kind = "journey" in target ? "journey" : Object.keys(target)[0];
  const value = Object.values(target)[0] as string | boolean;
  return (
    <>
      <Select
        label="Destination"
        value={kind}
        options={TARGET_KINDS[usage]}
        onChange={(e) => {
          const k = e.target.value;
          onChange(k === "screen" ? { screen: "dossiers" } : k === "booking" ? { booking: true } : k === "journey" ? { journey: "family" } : k === "page" ? { page: pages[0]?.slug ?? "" } : k === "url" ? { url: "https://" } : k === "mailto" ? { mailto: "" } : k === "tel" ? { tel: "" } : { anchor: anchors[0] ?? "" });
        }}
      />
      {"journey" in target && <JourneyFields target={target} onChange={onChange} />}
      {"screen" in target && <Select label="Écran" value={target.screen} options={choices(SCREEN_TARGETS, SCREEN_TARGET_LABEL)} onChange={(e) => onChange({ screen: e.target.value as ScreenTarget })} />}
      {kind === "page" && <Select label="Page" value={String(value)} options={pages.map((p) => ({ value: p.slug, label: p.title }))} onChange={(e) => onChange({ page: e.target.value })} />}
      {kind === "url" && <Input label="Adresse https" value={String(value)} maxLength={500} onChange={(e) => onChange({ url: e.target.value })} />}
      {kind === "mailto" && <Input label="Adresse email" type="email" value={String(value)} maxLength={200} onChange={(e) => onChange({ mailto: e.target.value })} />}
      {kind === "tel" && <Input label="Numéro de téléphone" type="tel" value={String(value)} maxLength={30} onChange={(e) => onChange({ tel: e.target.value })} />}
      {kind === "anchor" && <Input label="Ancre" hint={anchors.length ? `Ancres de la page : ${anchors.join(", ")}` : "Aucune ancre sur cette page : ajoutez-en une à une bande ou un bloc."} value={String(value)} maxLength={40} onChange={(e) => onChange({ anchor: e.target.value })} />}
    </>
  );
}

function ButtonFields({ button, onChange, pages, anchors }: { readonly button: SiteButton; readonly onChange: (fn: (b: SiteButton) => void) => void; readonly pages: SitePage[]; readonly anchors: string[] }) {
  return (
    <>
      <Input label="Texte du bouton" value={button.label} maxLength={40} onChange={(e) => onChange((b) => void (b.label = e.target.value))} />
      <TargetFields target={button.target} pages={pages} anchors={anchors} onChange={(t) => onChange((b) => void (b.target = t))} />
      <Select label="Style" value={button.style ?? "filled"} options={STYLE_OPTIONS} onChange={(e) => onChange((b) => void (b.style = e.target.value as SiteButton["style"]))} />
    </>
  );
}

/** Destination facultative d'une carte ou d'une ligne. */
function OptionalTarget({ label, target, onChange, pages, anchors }: { readonly label: string; readonly target?: ButtonTarget; readonly onChange: (t: ButtonTarget | undefined) => void; readonly pages: SitePage[]; readonly anchors: string[] }) {
  const { usage } = useContext(Usage);
  return (
    <>
      <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink"><Checkbox checked={!!target} onChange={(e) => onChange(e.target.checked ? defaultTarget(usage) : undefined)} /> {label}</label>
      {target && <TargetFields target={target} pages={pages} anchors={anchors} onChange={onChange} />}
    </>
  );
}

const optionalIcons = [{ value: "", label: "Aucun" }, ...ICON_OPTIONS];
/** Options d'une liste fermée. */
const choices = <T extends string>(values: readonly T[], labels: Record<T, string>) => values.map((v) => ({ value: v, label: labels[v] }));

/** Bouton facultatif d'un bandeau ou d'une bannière. */
function OptionalButton({ label = "Bouton personnalisé", button, fallbackLabel, onChange, pages, anchors }: { readonly label?: string; readonly button?: SiteButton; readonly fallbackLabel: string; readonly onChange: (b: SiteButton | undefined) => void; readonly pages: SitePage[]; readonly anchors: string[] }) {
  const { usage } = useContext(Usage);
  return (
    <>
      <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink"><Checkbox checked={!!button} onChange={(e) => onChange(e.target.checked ? { label: fallbackLabel, target: defaultTarget(usage) } : undefined)} /> {label}</label>
      {button && <ButtonFields button={button} pages={pages} anchors={anchors} onChange={(fn) => { const next = structuredClone(button); fn(next); onChange(next); }} />}
    </>
  );
}

function newBlock(kind: SiteBlockKind, usage: EditorUsage["usage"], firstImage?: string): SiteBlock {
  const image = { assetId: firstImage ?? "", alt: "Description de l'image" };
  switch (kind) {
    case "hero": return { kind, title: "Titre", showDateLocation: usage === "event", showCountdown: false };
    case "channel": return { kind, title: "Notre chaîne WhatsApp", label: "Suivre la chaîne" };
    case "richText": return { kind, content: [{ type: "p", children: [{ text: "Votre texte" }] }] };
    case "image": return { kind, image };
    case "gallery": return { kind, images: [image] };
    case "palette": return { kind, swatches: [{ label: "Couleur", color: "#5e17eb" }] };
    case "cards": return { kind, cards: [{ title: "Titre", items: ["Élément"] }] };
    case "doDont": return { kind, doTitle: "À faire", doItems: ["Élément"], dontTitle: "À éviter", dontItems: ["Élément"] };
    case "icons": return { kind, items: [{ icon: "star", label: "Libellé" }] };
    case "faq": return { kind, items: [{ question: "Question", answer: "Réponse" }] };
    case "button": return { kind, label: usage === "event" ? "Je m'inscris" : "En savoir plus", target: defaultTarget(usage) };
    case "banner": return { kind, background: { kind: "color", color: "primary" }, title: "Titre" };
    case "separator": return { kind, style: "line" };
    case "heading": return { kind, title: "Titre de section" };
    case "schedule": return { kind, rows: [{ icon: "calendar", day: "Dimanche", title: "Culte", time: "10 h" }] };
    case "links": return { kind, items: [{ network: "web", label: "Libellé", target: { url: "https://exemple.org" } }] };
    case "checklist": return { kind, items: ["Élément"] };
    case "verse": return { kind, text: "Texte du verset", reference: "Référence" };
    case "snippet": return { kind, title: "Message", text: "Votre message" };
    case "document": return { kind, assetId: "", title: "Document" };
  }
}

/** Liste d'éléments éditables avec ajout et suppression bornés. */
function ListEditor<T>({ items, max, add, onChange, render, what }: { readonly items: T[]; readonly max: number; readonly add: () => T; readonly onChange: (next: T[]) => void; readonly render: (item: T, set: (fn: (i: T) => void) => void, i: number) => ReactNode; readonly what: string }) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-2">{render(item, (fn) => { const next = structuredClone(items); fn(next[i]); onChange(next); }, i)}</div>
          {items.length > 1 && <IconButton size="sm" icon={Trash2} aria-label={`Supprimer ${what} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))} />}
        </div>
      ))}
      {items.length < max && <Button type="button" variant="secondary" size="sm" onClick={() => onChange([...items, add()])}>Ajouter {what} ({items.length}/{max})</Button>}
    </div>
  );
}

function DocumentFields({ block, update }: { readonly block: Extract<SiteBlock, { kind: "document" }>; readonly update: (fn: (b: Extract<SiteBlock, { kind: "document" }>) => void) => void }) {
  const { documents } = useContext(Usage);
  return (
    <>
      <Input label="Titre du document" value={block.title} maxLength={120} onChange={(e) => update((b) => void (b.title = e.target.value))} />
      <Input label="Précision" value={block.description ?? ""} maxLength={200} onChange={(e) => update((b) => void (b.description = e.target.value || undefined))} />
      <Select
        label="Fichier PDF"
        error={block.assetId ? undefined : "Choisissez ou téléversez un PDF : sans fichier, le brouillon n'est pas enregistré."}
        value={block.assetId}
        options={[{ value: "", label: "Choisir un document du guide…" }, ...(documents?.list ?? []).map((d) => ({ value: d.id, label: d.name }))]}
        onChange={(e) => update((b) => void (b.assetId = e.target.value))}
      />
      <FileInput
        accept="application/pdf"
        buttonLabel="Téléverser un PDF"
        aria-label="Téléverser un PDF (10 Mo au plus)"
        resetAfterSelect
        onFiles={(files) => {
          if (files[0]) documents?.upload(files[0], block.title, (id) => update((b) => void (b.assetId = id)));
        }}
      />
    </>
  );
}

function BlockForm({ block, update, tools, pages, anchors, textColor }: { readonly block: SiteBlock; readonly update: (fn: (b: SiteBlock) => void) => void; readonly tools: ImageTools; readonly pages: SitePage[]; readonly anchors: string[]; readonly textColor: SiteSection["textColor"] }) {
  const { usage } = useContext(Usage);
  const event = usage === "event";
  const u = <K extends SiteBlockKind>(fn: (b: Extract<SiteBlock, { kind: K }>) => void) => update(fn as (b: SiteBlock) => void);
  const imageFields = (image: { assetId: string; alt: string; caption?: string }, set: (fn: (i: typeof image) => void) => void) => (
    <>
      <ImageField label="Image" current={image.assetId || undefined} tools={tools} onPick={(id) => set((i) => void (i.assetId = id))} />
      <Input label="Texte alternatif" value={image.alt} maxLength={200} onChange={(e) => set((i) => void (i.alt = e.target.value))} />
      <Input label="Légende" value={image.caption ?? ""} maxLength={200} onChange={(e) => set((i) => void (i.caption = e.target.value || undefined))} />
    </>
  );
  switch (block.kind) {
    case "hero":
      return (
        <>
          <Input label="Titre" value={block.title} maxLength={120} onChange={(e) => u<"hero">((b) => void (b.title = e.target.value))} />
          <Input label="Accroche" value={block.tagline ?? ""} maxLength={240} onChange={(e) => u<"hero">((b) => void (b.tagline = e.target.value || undefined))} />
          <Select label="Alignement" value={block.align ?? "center"} options={choices(HERO_ALIGNS, HERO_ALIGN_LABEL)} onChange={(e) => u<"hero">((b) => void (b.align = e.target.value === "left" ? "left" : undefined))} />
          <Input label="Portion du titre mise en évidence" hint="Couleur d'accent et soulignement ; reprenez exactement une portion du titre." error={block.highlight && !block.title.includes(block.highlight) ? "Cette portion n'est pas dans le titre." : undefined} value={block.highlight ?? ""} maxLength={120} onChange={(e) => u<"hero">((b) => void (b.highlight = e.target.value || undefined))} />
          {event && (
            <>
              <Input label="Texte du bouton" value={block.buttonLabel ?? ""} maxLength={40} onChange={(e) => u<"hero">((b) => void (b.buttonLabel = e.target.value || undefined))} />
              <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink"><Checkbox checked={block.showDateLocation} onChange={(e) => u<"hero">((b) => void (b.showDateLocation = e.target.checked))} /> Date et lieu</label>
              <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink"><Checkbox checked={block.showCountdown} onChange={(e) => u<"hero">((b) => void (b.showCountdown = e.target.checked))} /> Compte à rebours</label>
            </>
          )}
          <OptionalButton label={event ? "Bouton personnalisé" : "Bouton"} button={block.button} fallbackLabel={event ? block.buttonLabel || "Je m'inscris" : "Gardons le lien"} pages={pages} anchors={anchors} onChange={(btn) => u<"hero">((b) => void (b.button = btn))} />
          <OptionalButton label="Second bouton" button={block.secondButton} fallbackLabel="En savoir plus" pages={pages} anchors={anchors} onChange={(btn) => u<"hero">((b) => void (b.secondButton = btn))} />
          <BackgroundFields label="Fond du bandeau" textColor={textColor} value={block.background ?? { kind: "none" }} tools={tools} onChange={(bg) => u<"hero">((b) => void (b.background = bg.kind === "none" ? undefined : bg))} />
        </>
      );
    case "richText":
      return (
        <ParsedTextarea
          label="Texte (Markdown restreint)"
          hint="## Titre, ### Sous-titre, - liste, 1. liste numérotée, **gras**, *italique*, [texte](https://…), [texte](page:adresse). Aucun HTML."
          rows={8}
          value={block.content}
          format={richTextToMarkdown}
          parse={parseRichText}
          onChange={(content) => u<"richText">((b) => void (b.content = content))}
        />
      );
    case "image":
      return imageFields(block.image, (fn) => u<"image">((b) => fn(b.image)));
    case "gallery":
      return (
        <>
          <Input label="Titre" value={block.title ?? ""} maxLength={120} onChange={(e) => u<"gallery">((b) => void (b.title = e.target.value || undefined))} />
          <Select label="Présentation" value={block.layout ?? "grid"} options={GALLERY_LAYOUTS.map((l) => ({ value: l, label: l === "grid" ? "Grille" : "Vignettes rondes" }))} onChange={(e) => u<"gallery">((b) => void (b.layout = e.target.value === "grid" ? undefined : (e.target.value as "round")))} />
          <ListEditor what="une image" max={SITE_LIMITS.gallery} items={block.images} add={() => ({ assetId: tools.pool[0] ?? "", alt: "Description de l'image" })} onChange={(images) => u<"gallery">((b) => void (b.images = images))} render={(img, set) => imageFields(img, set)} />
        </>
      );
    case "palette":
      return (
        <>
          <Input label="Titre" value={block.title ?? ""} maxLength={120} onChange={(e) => u<"palette">((b) => void (b.title = e.target.value || undefined))} />
          <ListEditor what="une couleur" max={SITE_LIMITS.swatches} items={block.swatches} add={() => ({ label: "Couleur", color: "#5e17eb" })} onChange={(swatches) => u<"palette">((b) => void (b.swatches = swatches))} render={(s, set) => (
            <div className="flex items-end gap-2">
              <input type="color" aria-label={`Couleur ${s.label}`} value={s.color} onChange={(e) => set((x) => void (x.color = e.target.value.toLowerCase()))} className="size-11 shrink-0 cursor-pointer rounded-control border border-control-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" />
              <Input label="Nom" value={s.label} maxLength={60} onChange={(e) => set((x) => void (x.label = e.target.value))} />
            </div>
          )} />
        </>
      );
    case "cards":
      return (
        <>
        <Input label="Titre de la section" value={block.title ?? ""} maxLength={120} onChange={(e) => u<"cards">((b) => void (b.title = e.target.value || undefined))} />
        <Select label="Colonnes" value={String(block.columns ?? 2)} options={[2, 3, 4].map((n) => ({ value: String(n), label: `${n} colonnes` }))} onChange={(e) => u<"cards">((b) => void (b.columns = Number(e.target.value) === 2 ? undefined : Number(e.target.value)))} />
        <Select label="Présentation des cartes" value={block.variant ?? "outline"} options={choices(CARD_VARIANTS, CARD_VARIANT_LABEL)} onChange={(e) => u<"cards">((b) => void (b.variant = e.target.value === "outline" ? undefined : (e.target.value as typeof b.variant)))} />
        {block.variant === "cover" && <Select label="Couleur du voile" value={block.veil ?? COVER_VEIL_DEFAULT} options={paletteOptions} onChange={(e) => u<"cards">((b) => void (b.veil = e.target.value as typeof b.veil))} />}
        <ListEditor<Extract<SiteBlock, { kind: "cards" }>["cards"][number]> what="une carte" max={SITE_LIMITS.cards} items={block.cards} add={() => ({ title: "Titre", items: ["Élément"] })} onChange={(cards) => u<"cards">((b) => void (b.cards = cards))} render={(c, set) => (
          <>
            <Input label="Titre" value={c.title} maxLength={120} onChange={(e) => set((x) => void (x.title = e.target.value))} />
            <Input label="Texte court" value={c.text ?? ""} maxLength={300} onChange={(e) => set((x) => void (x.text = e.target.value || undefined))} />
            <Select label="Pictogramme" value={c.icon ?? ""} options={optionalIcons} onChange={(e) => set((x) => void (x.icon = (e.target.value || undefined) as typeof x.icon))} />
            <ImageField label="Image de la carte" current={c.image?.assetId || undefined} tools={tools} onPick={(id) => set((x) => void (x.image = { alt: c.title, ...x.image, assetId: id }))} onClear={() => set((x) => void delete x.image)} />
            {c.image && <Input label="Texte alternatif de l'image" value={c.image.alt} maxLength={200} onChange={(e) => set((x) => void (x.image && (x.image.alt = e.target.value)))} />}
            <OptionalTarget label="Carte cliquable" target={c.link} pages={pages} anchors={anchors} onChange={(t) => set((x) => void (x.link = t))} />
            <ParsedTextarea label={`Éléments (un par ligne, ${SITE_LIMITS.listItems} au plus)`} value={c.items} format={(v) => v.join("\n")} parse={linesOf} onChange={(items) => set((x) => void (x.items = items))} />
          </>
        )} />
        </>
      );
    case "doDont":
      return (
        <>
          <Input label="Titre « à faire »" value={block.doTitle} maxLength={80} onChange={(e) => u<"doDont">((b) => void (b.doTitle = e.target.value))} />
          <ParsedTextarea label="À faire (un par ligne)" value={block.doItems} format={(v) => v.join("\n")} parse={linesOf} onChange={(v) => u<"doDont">((b) => void (b.doItems = v))} />
          <Input label="Titre « à éviter »" value={block.dontTitle} maxLength={80} onChange={(e) => u<"doDont">((b) => void (b.dontTitle = e.target.value))} />
          <ParsedTextarea label="À éviter (un par ligne)" value={block.dontItems} format={(v) => v.join("\n")} parse={linesOf} onChange={(v) => u<"doDont">((b) => void (b.dontItems = v))} />
        </>
      );
    case "icons":
      return (
        <>
          <Input label="Titre" value={block.title ?? ""} maxLength={120} onChange={(e) => u<"icons">((b) => void (b.title = e.target.value || undefined))} />
          <ListEditor what="un pictogramme" max={SITE_LIMITS.listItems} items={block.items} add={() => ({ icon: "star" as const, label: "Libellé" })} onChange={(items) => u<"icons">((b) => void (b.items = items))} render={(it, set) => (
            <div className="flex items-end gap-2">
              <Select label="Pictogramme" value={it.icon} options={ICON_OPTIONS} onChange={(e) => set((x) => void (x.icon = e.target.value as typeof x.icon))} />
              <Input label="Libellé" value={it.label} maxLength={120} onChange={(e) => set((x) => void (x.label = e.target.value))} />
              <Input label="Description" value={it.description ?? ""} maxLength={200} onChange={(e) => set((x) => void (x.description = e.target.value || undefined))} />
            </div>
          )} />
        </>
      );
    case "faq":
      return (
        <>
        <Input label="Titre" value={block.title ?? ""} maxLength={120} onChange={(e) => u<"faq">((b) => void (b.title = e.target.value || undefined))} />
        <ListEditor what="une question" max={SITE_LIMITS.faq} items={block.items} add={() => ({ question: "Question", answer: "Réponse" })} onChange={(items) => u<"faq">((b) => void (b.items = items))} render={(it, set) => (
          <>
            <Input label="Question" value={it.question} maxLength={200} onChange={(e) => set((x) => void (x.question = e.target.value))} />
            <Input label="Réponse" value={it.answer} maxLength={2000} onChange={(e) => set((x) => void (x.answer = e.target.value))} />
          </>
        )} />
        </>
      );
    case "button":
      return <ButtonFields button={block} pages={pages} anchors={anchors} onChange={(fn) => update((b) => fn(b as unknown as SiteButton))} />;
    case "banner":
      return (
        <>
          <Input label="Titre" value={block.title} maxLength={120} onChange={(e) => u<"banner">((b) => void (b.title = e.target.value))} />
          <Input label="Accroche" value={block.tagline ?? ""} maxLength={240} onChange={(e) => u<"banner">((b) => void (b.tagline = e.target.value || undefined))} />
          <Input label="Ligne secondaire" value={block.secondary ?? ""} maxLength={240} onChange={(e) => u<"banner">((b) => void (b.secondary = e.target.value || undefined))} />
          <Select label="Disposition" value={block.layout ?? "centered"} options={choices(BANNER_LAYOUTS, BANNER_LAYOUT_LABEL)} onChange={(e) => u<"banner">((b) => void (b.layout = e.target.value === "horizontal" ? "horizontal" : undefined))} />
          <Select label="Pictogramme" value={block.icon ?? ""} options={optionalIcons} onChange={(e) => u<"banner">((b) => void (b.icon = (e.target.value || undefined) as typeof b.icon))} />
          <Select label="Couleur du texte de la bannière" value={block.textColor ?? ""} options={[{ value: "", label: "Celle de la bande" }, ...paletteOptions]} onChange={(e) => u<"banner">((b) => void (b.textColor = (e.target.value || undefined) as typeof b.textColor))} />
          <OptionalButton button={block.button} fallbackLabel="En savoir plus" pages={pages} anchors={anchors} onChange={(btn) => u<"banner">((b) => void (b.button = btn))} />
          <BackgroundFields label="Fond de la bannière" textColor={block.textColor ?? textColor} value={block.background} tools={tools} onChange={(bg) => u<"banner">((b) => void (b.background = bg))} />
        </>
      );
    case "heading":
      return (
        <>
          <Input label="Titre" value={block.title} maxLength={120} onChange={(e) => u<"heading">((b) => void (b.title = e.target.value))} />
          <Input label="Sous-titre" value={block.subtitle ?? ""} maxLength={240} onChange={(e) => u<"heading">((b) => void (b.subtitle = e.target.value || undefined))} />
        </>
      );
    case "schedule":
      return (
        <>
          <Input label="Titre" value={block.title ?? ""} maxLength={120} onChange={(e) => u<"schedule">((b) => void (b.title = e.target.value || undefined))} />
          <ListEditor<Extract<SiteBlock, { kind: "schedule" }>["rows"][number]> what="un rendez-vous" max={SITE_LIMITS.listItems} items={block.rows} add={() => ({ day: "Jour", title: "Rendez-vous", time: "Horaire" })} onChange={(rows) => u<"schedule">((b) => void (b.rows = rows))} render={(r, set) => (
            <>
              <Input label="Jour" value={r.day} maxLength={40} onChange={(e) => set((x) => void (x.day = e.target.value))} />
              <Input label="Nom" value={r.title} maxLength={120} onChange={(e) => set((x) => void (x.title = e.target.value))} />
              <Input label="Horaire" value={r.time} maxLength={40} onChange={(e) => set((x) => void (x.time = e.target.value))} />
              <Input label="Description" value={r.description ?? ""} maxLength={200} onChange={(e) => set((x) => void (x.description = e.target.value || undefined))} />
              <Select label="Pictogramme" value={r.icon ?? ""} options={optionalIcons} onChange={(e) => set((x) => void (x.icon = (e.target.value || undefined) as typeof x.icon))} />
              <OptionalTarget label="Ligne cliquable" target={r.link} pages={pages} anchors={anchors} onChange={(t) => set((x) => void (x.link = t))} />
            </>
          )} />
        </>
      );
    case "links":
      return (
        <>
          <Input label="Titre" value={block.title ?? ""} maxLength={120} onChange={(e) => u<"links">((b) => void (b.title = e.target.value || undefined))} />
          <ListEditor<Extract<SiteBlock, { kind: "links" }>["items"][number]> what="une tuile" max={SITE_LIMITS.listItems} items={block.items} add={() => ({ network: "web" as const, label: "Libellé", target: { url: "https://exemple.org" } })} onChange={(items) => u<"links">((b) => void (b.items = items))} render={(it, set) => (
            <>
              <Input label="Libellé" value={it.label} maxLength={60} onChange={(e) => set((x) => void (x.label = e.target.value))} />
              <Input label="Précision" value={it.description ?? ""} maxLength={120} onChange={(e) => set((x) => void (x.description = e.target.value || undefined))} />
              {/* Un seul des deux : choisir l'un retire l'autre. */}
              <Select label="Réseau" value={it.network ?? ""} options={[{ value: "", label: "Aucun" }, ...choices(SOCIAL_NETWORKS, SOCIAL_NETWORK_LABEL)]} onChange={(e) => set((x) => { x.network = (e.target.value || undefined) as typeof x.network; if (x.network) delete x.icon; })} />
              <Select label="Pictogramme" value={it.icon ?? ""} options={optionalIcons} onChange={(e) => set((x) => { x.icon = (e.target.value || undefined) as typeof x.icon; if (x.icon) delete x.network; })} />
              <TargetFields target={it.target} pages={pages} anchors={anchors} onChange={(t) => set((x) => void (x.target = t))} />
            </>
          )} />
        </>
      );
    case "channel":
      return (
        <>
          <Input label="Titre" value={block.title} maxLength={120} onChange={(e) => u<"channel">((b) => void (b.title = e.target.value))} />
          <Input label="Texte" value={block.text ?? ""} maxLength={300} onChange={(e) => u<"channel">((b) => void (b.text = e.target.value || undefined))} />
          <Input label="Texte du bouton" value={block.label} maxLength={40} onChange={(e) => u<"channel">((b) => void (b.label = e.target.value))} />
          <Input
            label="Adresse de la chaîne"
            hint="https://whatsapp.com/channel/… Sans adresse, le bloc n'est pas montré au public. Jamais un lien d'invitation de groupe."
            error={block.url && !CHANNEL_URL.test(block.url) ? "Adresse d'une chaîne seulement : https://whatsapp.com/channel/…" : undefined}
            value={block.url ?? ""}
            maxLength={200}
            onChange={(e) => u<"channel">((b) => void (b.url = e.target.value.trim() || undefined))}
          />
        </>
      );
    case "checklist":
      return (
        <>
          <Input label="Titre" value={block.title ?? ""} maxLength={120} onChange={(e) => u<"checklist">((b) => void (b.title = e.target.value || undefined))} />
          <ParsedTextarea label="Cases à cocher (une par ligne, 30 au plus)" hint="Rien n'est enregistré quand quelqu'un coche." value={block.items} format={(v) => v.join("\n")} parse={linesOf} onChange={(v) => u<"checklist">((b) => void (b.items = v))} />
        </>
      );
    case "verse":
      return (
        <>
          <Textarea label="Texte du verset" rows={3} value={block.text} maxLength={1000} onChange={(e) => u<"verse">((b) => void (b.text = e.target.value))} />
          <Input label="Référence" value={block.reference} maxLength={80} onChange={(e) => u<"verse">((b) => void (b.reference = e.target.value))} />
        </>
      );
    case "snippet":
      return (
        <>
          <Input label="Nom du message" value={block.title} maxLength={120} onChange={(e) => u<"snippet">((b) => void (b.title = e.target.value))} />
          <Textarea label="Message à copier" rows={5} value={block.text} maxLength={2000} onChange={(e) => u<"snippet">((b) => void (b.text = e.target.value))} />
        </>
      );
    case "document":
      return <DocumentFields block={block} update={(fn) => u<"document">(fn)} />;
    case "separator":
      return <Select label="Style" value={block.style} options={SEPARATOR_STYLES.map((s) => ({ value: s, label: { line: "Ligne", goldDiamond: "Losange", wave: "Vague" }[s] }))} onChange={(e) => u<"separator">((b) => void (b.style = e.target.value as typeof b.style))} />;
  }
}

/** Copie sans ancre : une ancre est unique sur sa page. */
function copyBlock(block: SiteBlock): SiteBlock {
  const copy = structuredClone(block);
  delete copy.anchor;
  return copy;
}
function copySection(section: SiteSection): SiteSection {
  const copy = { ...structuredClone(section), blocks: section.blocks.map(copyBlock) };
  delete copy.anchor;
  return copy;
}

function HiddenToggle({ label, hidden, onChange }: { readonly label: string; readonly hidden?: boolean; readonly onChange: (hidden: true | undefined) => void }) {
  return <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink"><Checkbox checked={!!hidden} onChange={(e) => onChange(e.target.checked || undefined)} /> {label}</label>;
}

function SectionEditor({ section, p, s, count, edit, tools, pages }: { readonly section: SiteSection; readonly p: number; readonly s: number; readonly count: number; readonly edit: Edit; readonly tools: ImageTools; readonly pages: SitePage[] }) {
  const { usage } = useContext(Usage);
  const [kind, setKind] = useState<SiteBlockKind>("richText");
  const sec = (d: SiteDocument) => d.pages[p].sections[s];
  const anchors = pages[p].sections.flatMap((x) => [x.anchor, ...x.blocks.map((b) => b.anchor)]).filter((a): a is string => !!a);
  return (
    <Box title={`Bande ${s + 1}${section.hidden ? " (masquée)" : ""}`} actions={<Move index={s} count={count} what={`la bande ${s + 1}`} onMove={(dir) => edit((d) => swap(d.pages[p].sections, s, dir))} onDelete={() => edit((d) => void d.pages[p].sections.splice(s, 1))} onDuplicate={count < SITE_LIMITS.sections ? () => edit((d) => void d.pages[p].sections.splice(s + 1, 0, copySection(sec(d)))) : undefined} />}>
      <HiddenToggle label="Masquer la bande" hidden={section.hidden} onChange={(h) => edit((d) => void (sec(d).hidden = h))} />
      <BackgroundFields label="Fond de la bande" textColor={section.textColor} value={section.background} tools={tools} onChange={(bg) => edit((d) => void (sec(d).background = bg))} />
      <Input label="Ancre de la bande (facultatif)" hint="Identifiant court (minuscules, chiffres, tirets) pour qu'un bouton y mène." value={section.anchor ?? ""} maxLength={40} onChange={(e) => edit((d) => void (sec(d).anchor = e.target.value || undefined))} />
      <Select label="Couleur du texte" value={section.textColor} options={paletteOptions} onChange={(e) => edit((d) => void (sec(d).textColor = e.target.value as SiteSection["textColor"]))} />
      <Select label="Largeur" value={section.width ?? "normal"} options={choices(SECTION_WIDTHS, SECTION_WIDTH_LABEL)} onChange={(e) => edit((d) => void (sec(d).width = e.target.value === "wide" ? "wide" : undefined))} />
      <Select label="Colonnes" value={String(section.columns ?? 1)} options={[{ value: "1", label: "Une colonne" }, { value: "2", label: "Deux colonnes (grand écran)" }]} onChange={(e) => edit((d) => void (sec(d).columns = e.target.value === "2" ? 2 : undefined))} />
      {section.blocks.map((block, b) => (
        <Box key={b} title={`${BLOCK_LABEL[block.kind]} (bloc ${b + 1})${block.hidden ? " (masqué)" : ""}`} actions={<Move index={b} count={section.blocks.length} what={`le bloc ${b + 1}`} onMove={(dir) => edit((d) => swap(sec(d).blocks, b, dir))} onDelete={() => edit((d) => void sec(d).blocks.splice(b, 1))} onDuplicate={section.blocks.length < SITE_LIMITS.blocks ? () => edit((d) => void sec(d).blocks.splice(b + 1, 0, copyBlock(sec(d).blocks[b]))) : undefined} />}>
          <HiddenToggle label="Masquer le bloc" hidden={block.hidden} onChange={(h) => edit((d) => void (sec(d).blocks[b].hidden = h))} />
          {section.columns === 2 && <Select label="Placement" value={block.column ?? ""} options={[{ value: "", label: "Pleine largeur" }, ...choices(BLOCK_COLUMNS, BLOCK_COLUMN_LABEL)]} onChange={(e) => edit((d) => void (sec(d).blocks[b].column = (e.target.value || undefined) as SiteBlock["column"]))} />}
          <BlockForm block={block} textColor={section.textColor} tools={tools} pages={pages} anchors={anchors} update={(fn) => edit((d) => fn(sec(d).blocks[b]))} />
          <Input label="Ancre du bloc (facultatif)" value={block.anchor ?? ""} maxLength={40} onChange={(e) => edit((d) => void (sec(d).blocks[b].anchor = e.target.value || undefined))} />
        </Box>
      ))}
      {section.blocks.length < SITE_LIMITS.blocks && (
        <div className="flex items-end gap-2">
          <Select label={`Ajouter un bloc (${section.blocks.length}/${SITE_LIMITS.blocks})`} value={kind} options={kindOptions(usage)} onChange={(e) => setKind(e.target.value as SiteBlockKind)} />
          <Button type="button" variant="secondary" onClick={() => edit((d) => void sec(d).blocks.push(newBlock(kind, usage, tools.pool[0])))}><Plus className="size-4" aria-hidden="true" /> Ajouter le bloc</Button>
        </div>
      )}
    </Box>
  );
}

function Sections({ doc, p, edit, tools }: { readonly doc: SiteDocument; readonly p: number; readonly edit: Edit; readonly tools: ImageTools }) {
  const page = doc.pages[p];
  if (page?.kind !== "content") return null;
  return (
    <>
      {page.sections.map((section, s) => (
        <SectionEditor key={s} section={section} p={p} s={s} count={page.sections.length} edit={edit} tools={tools} pages={doc.pages} />
      ))}
      {page.sections.length < SITE_LIMITS.sections && (
        <Button type="button" variant="secondary" size="sm" onClick={() => edit((d) => void d.pages[p].sections.push({ background: { kind: "none" }, textColor: "text", blocks: [] }))}>Ajouter une bande ({page.sections.length}/{SITE_LIMITS.sections})</Button>
      )}
    </>
  );
}

/** Bandes et blocs d'une seule page : l'éditeur du guide gère ses chapitres lui-même. */
export function PageSections({ options, ...props }: { readonly doc: SiteDocument; readonly p: number; readonly edit: Edit; readonly tools: ImageTools; readonly options: EditorUsage }) {
  return (
    <Usage.Provider value={options}>
      <Sections {...props} />
    </Usage.Provider>
  );
}

export default function SitePagesEditor({ doc, edit, tools, options = { usage: "event" } }: { readonly doc: SiteDocument; readonly edit: Edit; readonly tools: ImageTools; readonly options?: EditorUsage }) {
  const portal = options.usage === "portal";
  return (
    <Usage.Provider value={options}>
    <section className="space-y-3">
      <h2 className="font-semibold text-ink">Pages ({doc.pages.length}/{SITE_LIMITS.pages})</h2>
      <p className="text-[13px] text-ink-muted">La première page est l&apos;accueil.{!portal && " Les pages automatiques se mettent à jour avec l'événement."}</p>
      {doc.pages.map((page, p) => (
        <Box key={p} title={page.title || `Page ${p + 1}`} actions={doc.pages.length > 1 ? <Move index={p} count={doc.pages.length} what={`la page ${page.title}`} onMove={(dir) => edit((d) => swap(d.pages, p, dir))} onDelete={() => edit((d) => void d.pages.splice(p, 1))} /> : undefined}>
          <Input label="Titre" value={page.title} maxLength={60} onChange={(e) => edit((d) => void (d.pages[p].title = e.target.value))} />
          <Input label="Adresse de la page" value={page.slug} maxLength={40} onChange={(e) => edit((d) => void (d.pages[p].slug = e.target.value))} />
          {!portal && <Select label="Type" value={page.kind} options={PAGE_KINDS.map((k) => ({ value: k, label: PAGE_KIND_LABEL[k] }))} onChange={(e) => edit((d) => void (d.pages[p].kind = e.target.value as SitePage["kind"]))} />}
          <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink"><Checkbox checked={page.inMenu} onChange={(e) => edit((d) => void (d.pages[p].inMenu = e.target.checked))} /> Dans le menu</label>
          {page.kind === "content" && <Sections doc={doc} p={p} edit={edit} tools={tools} />}
        </Box>
      ))}
      {doc.pages.length < SITE_LIMITS.pages && (
        <Button type="button" variant="secondary" onClick={() => edit((d) => {
          let n = d.pages.length + 1;
          while (d.pages.some((x) => x.slug === `page-${n}`)) n++;
          d.pages.push({ title: `Page ${n}`, slug: `page-${n}`, inMenu: true, kind: "content", sections: [] });
        })}>Ajouter une page</Button>
      )}
    </section>
    </Usage.Provider>
  );
}
