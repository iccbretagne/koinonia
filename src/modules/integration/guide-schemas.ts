/**
 * Guide du conseiller (spec 094) : schéma de document propre à cet usage sur le moteur de pages
 * partagé (ADR-0034), droit de lecture côté contenu (chapitres et blocs masqués), recherche et
 * structure de départ. Fichier pur (contrats d'API, éditeur et lecture côté client).
 *
 * Contenu **privé** : ce schéma n'accepte aucun bloc public (chaîne WhatsApp, démarche,
 * inscription), et le portail comme la billetterie refusent les blocs du guide.
 */
import { z } from "zod";
import {
  blockOptions,
  documentSchemaOf,
  guideBlockOptions,
  linkTargets,
  pageSlug,
  screenTargetSchema,
  withoutHidden,
  type SiteDocument,
  type SitePage,
  type ButtonTarget,
  type RichInline,
  type SiteBlock,
} from "@/lib/site-engine/site-schemas";

export const GUIDE_MAX_PAGES = 40;
/** Adresse réservée à l'écran de rédaction : aucun chapitre ne peut la prendre. */
export const GUIDE_RESERVED_SLUGS: readonly string[] = ["edit"];

/** Destinations du guide : page, lien https, courriel, téléphone, ancre, écran de Koinonia. */
const guideTargetSchema = z.union([...linkTargets, screenTargetSchema]);
const guideBlockSchema = z.discriminatedUnion("kind", [...blockOptions(guideTargetSchema), ...guideBlockOptions]);
const guidePageKind = z.literal("content").describe("Chapitre composé (le guide n'a pas de page automatique)");

export const guideDocumentSchema = documentSchemaOf(guideBlockSchema, guidePageKind, {
  maxPages: GUIDE_MAX_PAGES,
  pageFields: {
    parent: pageSlug.optional().describe("Sous-chapitre : adresse du chapitre parent (un seul niveau)"),
    hidden: z.boolean().optional().describe("Masqué : gardé dans le brouillon, non montré aux lecteurs"),
  },
}).superRefine((input, ctx) => {
  const doc = input as unknown as SiteDocument;
  const bySlug = new Map(doc.pages.map((p) => [p.slug, p]));
  doc.pages.forEach((page, p) => {
    const issue = (field: string, message: string) => ctx.addIssue({ code: "custom", path: ["pages", p, field], message });
    if (GUIDE_RESERVED_SLUGS.includes(page.slug)) issue("slug", `Adresse réservée : « ${page.slug} »`);
    if (p === 0 && page.hidden) issue("hidden", "La page d'accueil du guide ne peut pas être masquée");
    if (page.parent !== undefined) {
      const parent = bySlug.get(page.parent);
      if (p === 0) issue("parent", "La page d'accueil du guide n'a pas de chapitre parent");
      else if (!parent || parent === page) issue("parent", `Chapitre parent introuvable : « ${page.parent} »`);
      else if (parent.parent !== undefined || parent === doc.pages[0]) issue("parent", "Un seul niveau de sous-chapitres, sous un chapitre");
    }
    page.sections.forEach((section, s) =>
      section.blocks.forEach((block, b) => {
        if (block.kind !== "hero") return;
        const path = ["pages", p, "sections", s, "blocks", b];
        if (block.showCountdown) ctx.addIssue({ code: "custom", path: [...path, "showCountdown"], message: "Le guide n'a pas de compte à rebours" });
        if (block.buttonLabel) ctx.addIssue({ code: "custom", path: [...path, "buttonLabel"], message: "Le guide n'a pas d'inscription : utilisez « Bouton »" });
      })
    );
  });
});

/**
 * Ce que reçoit un lecteur : sans les chapitres masqués (ni les sous-chapitres d'un chapitre
 * masqué), sans les bandes ni les blocs masqués.
 */
export function readerDocument(doc: SiteDocument): SiteDocument {
  const hidden = new Set(doc.pages.filter((p) => p.hidden).map((p) => p.slug));
  const shown = withoutHidden({ ...doc, pages: doc.pages.filter((p) => !p.hidden && !(p.parent && hidden.has(p.parent))) });
  const slugs = new Set(shown.pages.map((p) => p.slug));
  return { ...shown, pages: shown.pages.map((page) => withoutDeadLinks(page, slugs)) };
}

/** Boutons, cartes, tuiles et liens de texte visant un chapitre que le lecteur ne reçoit pas : retirés. */
function withoutDeadLinks(page: SitePage, slugs: Set<string>): SitePage {
  const ok = (t: ButtonTarget | undefined) => !t || !("page" in t) || slugs.has(t.page);
  const inline = (parts: RichInline[]) => parts.map((part) => (part.href?.startsWith("page:") && !slugs.has(part.href.slice(5)) ? { ...part, href: undefined } : part));
  const visible = (block: SiteBlock): SiteBlock | null => {
    switch (block.kind) {
      case "button":
        return ok(block.target) ? block : null;
      case "hero":
        return { ...block, button: ok(block.button?.target) ? block.button : undefined, secondButton: ok(block.secondButton?.target) ? block.secondButton : undefined };
      case "banner":
        return { ...block, button: ok(block.button?.target) ? block.button : undefined };
      case "cards": {
        const cards = block.cards.filter((c) => ok(c.link));
        return cards.length || !block.cards.length ? { ...block, cards } : null;
      }
      case "links": {
        const items = block.items.filter((i) => ok(i.target));
        return items.length || !block.items.length ? { ...block, items } : null;
      }
      case "schedule":
        return { ...block, rows: block.rows.map((r) => (ok(r.link) ? r : { ...r, link: undefined })) };
      case "richText":
        return { ...block, content: block.content.map((node) => ("items" in node ? { ...node, items: node.items.map(inline) } : { ...node, children: inline(node.children) })) };
      default:
        return block;
    }
  };
  const sections = page.sections.flatMap((section) => {
    const blocks = section.blocks.flatMap((b) => visible(b) ?? []);
    return blocks.length || !section.blocks.length ? [{ ...section, blocks }] : [];
  });
  return { ...page, sections };
}

/** Sommaire : chapitres dans l'ordre du document, chacun avec ses sous-chapitres. */
export function guideChapters(doc: SiteDocument): { page: SitePage; children: SitePage[] }[] {
  return doc.pages.filter((p) => !p.parent).map((page) => ({ page, children: doc.pages.filter((c) => c.parent === page.slug) }));
}

// ─── Recherche (côté client, sur ce que le lecteur a reçu) ───────────────────

/** Champs qui ne sont pas du texte lu à l'écran. */
const NOT_TEXT = new Set([
  "kind", "type", "assetId", "anchor", "slug", "icon", "network", "style", "variant", "align", "color", "href", "url", "mailto", "tel", "page", "screen", "anchorId",
  "layout", "veil", "direction", "textColor", "column", "target", "link", "background", "stops",
]);

function textsOf(value: unknown, out: string[]): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => textsOf(v, out));
  else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) if (!NOT_TEXT.has(key)) textsOf(v, out);
  }
  return out;
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export interface GuideHit {
  slug: string;
  title: string;
  excerpt: string;
}

/** Chapitres dont le titre ou le contenu contient tous les mots cherchés, accents et casse ignorés. */
export function searchGuide(doc: SiteDocument, query: string): GuideHit[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return doc.pages.flatMap((page) => {
    // Une puce de texte riche est découpée en fragments (gras, liens) : ils sont recollés.
    const text = [page.title, ...textsOf(page.sections, [])].join(" ").replace(/\s+/g, " ");
    const folded = fold(text);
    if (!words.every((w) => folded.includes(w))) return [];
    const at = Math.max(0, folded.indexOf(words[0]) - 40);
    return [{ slug: page.slug, title: page.title, excerpt: `${at ? "…" : ""}${text.slice(at, at + 140).trim()}${text.length > at + 140 ? "…" : ""}` }];
  });
}

// ─── Structure de départ ─────────────────────────────────────────────────────

type Block = Record<string, unknown>;
const p = (text: string) => ({ type: "p", children: [{ text }] });
const ul = (items: string[]) => ({ type: "ul", items: items.map((text) => [{ text }]) });
const ol = (items: string[]) => ({ type: "ol", items: items.map((text) => [{ text }]) });
const text = (...content: unknown[]): Block => ({ kind: "richText", content });
const title = (value: string, subtitle?: string): Block => ({ kind: "heading", title: value, ...(subtitle && { subtitle }) });
const button = (label: string, screen: string): Block => ({ kind: "button", label, target: { screen }, style: "outline" });

const chapter = (slug: string, name: string, blocks: Block[], parent?: string) => ({
  title: name,
  slug,
  kind: "content",
  ...(parent && { parent }),
  sections: [{ blocks: [title(name), ...blocks] }],
});

const TO_WRITE = text(p("Chapitre à rédiger avec le ministère."));

/**
 * Sept chapitres, entièrement modifiables. Contenu générique : seules les procédures qui
 * correspondent au fonctionnement réel de Koinonia sont préremplies ; aucune coordonnée.
 */
export function defaultGuideDocument(): SiteDocument {
  return guideDocumentSchema.parse({
    theme: {
      colors: { primary: "#4c1d95", secondary: "#1e1b4b", accent: "#b45309", background: "#ffffff", text: "#1f2937" },
      fonts: { heading: "montserrat", body: "sourceSans" },
      background: { kind: "none" },
    },
    pages: [
      chapter("accueil", "Guide du conseiller", [
        text(
          p("Ce guide accompagne celles et ceux qui accueillent et suivent les nouveaux arrivants. Il est réservé aux personnes habilitées : ne le partagez pas."),
          p("Parcourez le sommaire ou utilisez la recherche pour trouver un repère.")
        ),
      ]),
      chapter("notre-mission", "Notre mission", [TO_WRITE]),
      chapter("accueillir-un-nouveau", "Accueillir un nouveau", [
        text(
          p("Une personne laisse ses coordonnées par le formulaire public « Rejoindre une famille ». Sa demande apparaît dans les dossiers d'intégration."),
          p("Elle doit accepter l'information sur ses données avant d'envoyer le formulaire : ne saisissez jamais une demande à sa place sans son accord.")
        ),
        { kind: "checklist", title: "Au premier contact", items: ["Me présenter et rappeler le nom de l'église", "Écouter avant de proposer", "Demander le meilleur moyen et le meilleur moment pour se recontacter", "Noter le contact dans le dossier"] },
        { kind: "snippet", title: "Premier message", text: "Bonjour, je suis de l'équipe d'accueil de l'église. Merci de nous avoir laissé vos coordonnées ! Quand seriez-vous disponible pour un court échange ?" },
        button("Ouvrir les dossiers d'intégration", "dossiers"),
      ]),
      chapter("animer-les-rencontres", "Animer les rencontres", [text(p("Deux rendez-vous, dans l'ordre qui convient à chacun : ils ne sont pas numérotés."))]),
      chapter("faisons-connaissance", "Faisons connaissance", [TO_WRITE], "animer-les-rencontres"),
      chapter("grandissons-ensemble", "Grandissons ensemble", [TO_WRITE], "animer-les-rencontres"),
      chapter("accompagner-et-orienter", "Accompagner et orienter", [
        text(
          p("Selon ce que la personne exprime, l'équipe l'oriente vers une famille, un accompagnement ou un rendez-vous pastoral."),
          ul([
            "Rejoindre une famille : l'équipe d'intégration affecte la demande à une famille et à son berger.",
            "Découvrir ou être accompagné, sans famille : l'accompagnement se clôt par « Accompagnement terminé » ; une famille peut être affectée plus tard.",
          ])
        ),
        TO_WRITE,
      ]),
      chapter("assurer-le-suivi", "Assurer le suivi", [
        text(
          p("Si la personne ne répond pas, relancez avec bienveillance, sans insister."),
          p("Une demande peut être mise en attente ou renvoyée à l'équipe d'intégration ; un abandon demande toujours un motif.")
        ),
        { kind: "snippet", title: "Message de relance", text: "Bonjour, je reviens vers vous comme convenu. Comment allez-vous ? Je reste disponible si vous souhaitez échanger." },
      ]),
      chapter("maitriser-koinonia", "Maîtriser Koinonia", [
        text(
          p("Les étapes d'une demande rattachée à une famille, à noter depuis le dossier :"),
          ol(["L'équipe d'intégration affecte une famille et un berger.", "Marquer contacté.", "Marquer ajouté au groupe WhatsApp.", "Marquer intégré."]),
          p("Les délais de relance se règlent dans les paramètres d'intégration, par les responsables.")
        ),
        button("Ouvrir les dossiers d'intégration", "dossiers"),
      ]),
      chapter("ressources-pratiques", "Ressources pratiques", [
        text(p("Rassemblez ici les documents PDF, les supports et les liens utiles."), p("« Contacts utiles » : uniquement des adresses et des canaux de fonction, jamais de coordonnée personnelle.")),
      ]),
    ],
  }) as unknown as SiteDocument;
}
