import { z } from "zod";
import { quoted } from "@/core/assistant";
import { contrastIssues } from "@/lib/site-engine/contrast";
import { explainIssues } from "@/lib/site-engine/describe";
import { RichTextError, parseRichText, richTextToMarkdown } from "@/lib/site-engine/rich-text";
import { BOOKING_LABEL_MAX, DEFAULT_BOOKING_LABEL, PALETTE_KEYS, backgroundSchema, themeSchema, type SiteBlock, type SiteDocument, type SitePage, type SiteSection } from "@/lib/site-engine/site-schemas";

/**
 * Opérations sur un document du moteur de pages (ADR-0034), en fonctions pures : thème, pages,
 * bandes et blocs. Partagées par les outils du site d'événement (spec 084), du portail et du guide
 * du conseiller (spec 094), chacun avec son schéma de document. Les `apply*` modifient une copie
 * sans la valider : la validation (schéma et lisibilité) est unique, en fin de lot.
 */

export interface DocumentUsage {
  /** Schéma du document complet ; ceux des pages, bandes et blocs en sont tirés. */
  schema: z.ZodType;
  lastPage: string;
  automaticPage: string;
  /** Portail et guide : `duplicate` et masquage (`hidden`). Le site d'événement garde ses quatre gestes. */
  extended: boolean;
  /** Le thème est modifiable (pas par les outils du guide). */
  theme: boolean;
  /** Outil de lecture de la structure, cité dans les descriptions. */
  readTool: string;
}

type Direction = "up" | "down";
type Op = "create" | "update" | "move" | "delete" | "duplicate";
export type ThemePatch = z.infer<typeof themePatch>;
export interface PageOperation {
  type: "page";
  op: Op;
  slug?: string;
  page?: Record<string, unknown>;
  direction?: Direction;
}
export interface BlockOperation {
  type: "block";
  op: Op;
  target: "band" | "block";
  page: string;
  band?: number;
  block?: number;
  position?: number;
  direction?: Direction;
  bandFields?: Record<string, unknown>;
  blockData?: Record<string, unknown>;
  markdown?: string;
  hidden?: boolean;
}
export type DocumentOperation = { type: "theme"; theme: ThemePatch } | PageOperation | BlockOperation;

export const themePatch = z
  .object({
    colors: themeSchema.shape.colors.partial().optional(),
    fonts: themeSchema.shape.fonts.partial().optional(),
    background: backgroundSchema.optional(),
    animations: z.boolean().optional().describe("Apparition légère des bandes"),
    logoAssetId: z.string().min(1).nullable().optional().describe("Identifiant d'une image déjà sur le site, ou null pour retirer le logo"),
    headerAssetId: z.string().min(1).nullable().optional().describe("Identifiant d'une image déjà sur le site, ou null pour retirer l'en-tête"),
    headerFit: themeSchema.shape.headerFit.unwrap().nullable().optional().describe("Affichage de l'en-tête : band (hauteur limitée, recadrée sur grand écran) ou full (image entière) ; null = défaut (band)"),
    headerPosition: themeSchema.shape.headerPosition.unwrap().nullable().optional().describe("Partie de l'en-tête gardée visible quand il est recadré : top, center ou bottom ; null = défaut (center)"),
    bookingLabel: themeSchema.shape.bookingLabel
      .unwrap()
      .nullable()
      .optional()
      .describe(`Sites d'événement : texte du bouton d'inscription de l'en-tête (${BOOKING_LABEL_MAX} caractères au plus) ; null = défaut (« ${DEFAULT_BOOKING_LABEL} »)`),
  })
  .strict();

function moveItem<T>(list: T[], index: number, dir: Direction): string | null {
  const j = dir === "up" ? index - 1 : index + 1;
  if (j < 0 || j >= list.length) return dir === "up" ? "Déjà en première position." : "Déjà en dernière position.";
  [list[index], list[j]] = [list[j], list[index]];
  return null;
}

/** Déplacement d'une page parmi ses sœurs (même chapitre parent ; toutes, sans chapitres). */
function movePage(pages: SitePage[], index: number, dir: Direction): string | null {
  const siblings = pages.map((_, i) => i).filter((i) => pages[i].parent === pages[index].parent);
  const other = siblings[siblings.indexOf(index) + (dir === "up" ? -1 : 1)];
  if (other === undefined) return dir === "up" ? "Déjà en première position." : "Déjà en dernière position.";
  [pages[index], pages[other]] = [pages[other], pages[index]];
  return null;
}

/** Une copie ne reprend pas les ancres : elles sont uniques sur une page. */
function withoutAnchor<T extends { anchor?: string }>(value: T): T {
  const copy = structuredClone(value);
  delete copy.anchor;
  return copy;
}

function setHidden(target: { hidden?: boolean }, hidden: boolean) {
  if (hidden) target.hidden = true;
  else delete target.hidden;
}

/**
 * Champs fournis que l'opération n'appliquerait pas : refusés, pour que le résumé montré à la
 * personne n'annonce jamais un effet qui n'aura pas lieu.
 */
function ignoredFields(o: DocumentOperation): string | null {
  if (o.type === "theme") return null;
  const writes = o.op === "create" || o.op === "update";
  const refused: [boolean, string][] =
    o.type === "page"
      ? [
          [o.page !== undefined && (o.op === "move" || o.op === "delete"), "`page`"],
          [o.slug !== undefined && o.op === "create", "`slug` hors de `page` (utilisez `page.slug`)"],
          [o.direction !== undefined && o.op !== "move", "`direction`"],
        ]
      : [
          [o.direction !== undefined && o.op !== "move", "`direction`"],
          [o.position !== undefined && o.op !== "create" && o.op !== "duplicate", "`position`"],
          [o.hidden !== undefined && (o.target === "band" || !writes), o.target === "band" ? "`hidden` sur une bande (utilisez `bandFields.hidden` avec op update)" : "`hidden`"],
          [(o.blockData !== undefined || o.markdown !== undefined) && (o.target === "band" || !writes), "`blockData` / `markdown`"],
          [o.bandFields !== undefined && (o.target === "block" || !writes), "`bandFields`"],
          [o.block !== undefined && (o.target === "band" || o.op === "create"), "`block` (à la création, utilisez `position`)"],
          [o.band !== undefined && o.target === "band" && o.op === "create", "`band` à la création d'une bande (utilisez `position`)"],
          [o.markdown !== undefined && o.blockData !== undefined && (o.blockData.content !== undefined || (o.blockData.kind ?? "richText") !== "richText"), "`markdown` avec un autre contenu dans `blockData`"],
        ];
  const found = refused.filter(([bad]) => bad).map(([, name]) => name);
  return found.length ? `Sans effet avec ${o.op}, retirez : ${found.join(", ")}.` : null;
}

/** Au-delà, le texte montré est coupé, et la coupure annoncée. */
const SHOWN_MAX = 4000;

function shown(label: string, text: string, max = SHOWN_MAX): string[] {
  const length = Array.from(text).length;
  return [`   ${label} : ${quoted(text, max)}`, ...(length > max ? [`   ATTENTION : ${label} tronqué (${max} caractères montrés sur ${length}) ; faites vérifier le texte complet avant l'accord.`] : [])];
}

/** Toutes les destinations d'un contenu : adresses, pages, ancres, démarches, écrans. */
function linksOf(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === "string") {
    for (const match of value.match(/(?:https?:\/\/|mailto:|tel:)[^\s"<>]+|^page:\S+/gi) ?? []) found.add(match);
  } else if (Array.isArray(value)) value.forEach((v) => linksOf(v, found));
  else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if ((key === "target" || key === "link") && v && typeof v === "object" && !("url" in v)) found.add(JSON.stringify(v));
      else linksOf(v, found);
    }
  }
  return found;
}

const linkLines = (value: unknown): string[] => {
  const links = [...linksOf(value)];
  return links.length ? [`   liens (${links.length}) : ${links.map((l) => quoted(l, 2100)).join(" ; ")}`] : [];
};

/** Un bloc en une ligne : son texte (Markdown pour un texte riche), sinon ses champs. */
function blockSummary(block: SiteBlock): string {
  if (block.kind !== "richText") return JSON.stringify(block);
  const { content, ...rest } = block;
  return `${JSON.stringify(rest)} ${richTextToMarkdown(content).replace(/\n+/g, " ⏎ ")}`;
}

/** Ce qu'une suppression fait perdre : chaque bloc, en abrégé. */
const bandContent = (band: SiteSection, rank: number): string[] => [
  `   bande ${rank} : ${band.blocks.length ? `${band.blocks.length} bloc(s)` : "vide"}`,
  ...band.blocks.map((b, i) => `      bloc ${i} : ${quoted(blockSummary(b), 120)}`),
];

/** Résumé d'une opération, d'après le document qu'elle trouve (`before`) et celui qu'elle laisse. */
function stepLines(before: SiteDocument, after: SiteDocument, op: DocumentOperation): string[] {
  const head = describeOperation(op);
  if (op.type === "theme") return [head];
  if (op.type === "page") {
    const page = before.pages.find((p) => p.slug === op.slug);
    return op.op === "delete" && page ? [head, `   contenu supprimé (page ${quoted(page.title, 80)}) :`, ...page.sections.flatMap((section, rank) => bandContent(section, rank))] : [head];
  }
  const band = before.pages.find((p) => p.slug === op.page)?.sections[op.band ?? -1];
  if (op.target === "band") {
    const fields = op.bandFields ? [...shown("champs de la bande", JSON.stringify(op.bandFields)), ...linkLines(op.bandFields)] : [];
    const lost = op.op === "delete" && band ? ["   contenu supprimé :", ...bandContent(band, op.band!)] : [];
    const moved = (op.op === "move" || op.op === "duplicate" || op.op === "update") && band ? ["   bande visée :", ...bandContent(band, op.band!)] : [];
    return [head, ...fields, ...lost, ...moved];
  }
  const target = op.block === undefined ? undefined : band?.blocks[op.block];
  const lines = [head];
  if (op.position !== undefined) lines.push(`   position : ${op.position}`);
  if (op.op === "create" || op.op === "update") {
    const rank = op.op === "create" ? Math.min(op.position ?? band?.blocks.length ?? 0, band?.blocks.length ?? 0) : op.block!;
    const written = after.pages.find((p) => p.slug === op.page)?.sections[op.band ?? -1]?.blocks[rank];
    if (written && (op.blockData !== undefined || op.markdown !== undefined)) lines.push(...shown("nouveau contenu", blockSummary(written)), ...linkLines(written));
    if (target) lines.push(...shown("bloc visé actuellement", blockSummary(target), 300));
  } else if (target) lines.push(...shown(op.op === "delete" ? "contenu supprimé" : "bloc visé actuellement", blockSummary(target), 300));
  return lines;
}

/** Ce que publier changerait par rapport à la version publiée : pages et thème. */
export function documentChanges(published: SiteDocument | null, draft: SiteDocument): string[] {
  const name = (p: SitePage) => `${quoted(p.title, 80)} [${p.slug}]${p.hidden ? " (masquée)" : ""}`;
  if (!published) return [`Première publication. Pages (${draft.pages.length}) : ${draft.pages.map(name).join(", ")}`];
  const before = new Map(published.pages.map((p) => [p.slug, p]));
  const after = new Map(draft.pages.map((p) => [p.slug, p]));
  const added = draft.pages.filter((p) => !before.has(p.slug));
  const removed = published.pages.filter((p) => !after.has(p.slug));
  const changed = draft.pages.filter((p) => before.has(p.slug) && JSON.stringify(before.get(p.slug)) !== JSON.stringify(p));
  const order = (pages: SitePage[], other: Map<string, SitePage>) => pages.filter((p) => other.has(p.slug)).map((p) => p.slug).join();
  return [
    `Pages ajoutées : ${added.map(name).join(", ") || "aucune"}`,
    `Pages retirées : ${removed.map(name).join(", ") || "aucune"}`,
    `Pages modifiées : ${changed.map(name).join(", ") || "aucune"}`,
    ...(order(published.pages, after) !== order(draft.pages, before) ? ["Ordre des pages modifié"] : []),
    `Thème : ${JSON.stringify(published.theme) === JSON.stringify(draft.theme) ? "inchangé" : "modifié"}`,
  ];
}

export function documentOps(usage: DocumentUsage) {
  // Schémas dérivés d'un document dont le type ne connaît pas l'usage.
  type Obj = z.ZodObject<z.ZodRawShape>;
  type ArrayOf<E> = { element: E };
  const root = usage.schema as unknown as { shape: { pages: ArrayOf<Obj> } };
  const pageSchema = root.shape.pages.element;
  const sectionSchema = (pageSchema.shape.sections as unknown as { unwrap: () => ArrayOf<Obj> }).unwrap().element;
  const blockSchema = (sectionSchema.shape.blocks as unknown as ArrayOf<z.ZodType>).element;
  const chapters = "parent" in pageSchema.shape;

  /** Document complet validé comme à l'écran : schéma (liens, pages), puis lisibilité. */
  function validate(input: unknown): SiteDocument | string {
    const parsed = usage.schema.safeParse(input);
    if (!parsed.success) return explainIssues(parsed.error.issues, usage.schema, input);
    const doc = parsed.data as SiteDocument;
    const issues = contrastIssues(doc);
    return issues.length ? issues.map((i) => i.message).join(" ") : doc;
  }

  // ─── Formes des saisies ────────────────────────────────────────────────────
  // Sans valeur par défaut : modifier un seul champ d'une page ou d'une bande ne doit pas réinitialiser les autres.
  const pageFields = pageSchema
    .pick({ title: true, slug: true, inMenu: true, kind: true })
    .partial()
    .extend({
      inMenu: z.boolean().optional().describe("Page présente dans le menu"),
      ...(chapters
        ? {
            parent: z.string().trim().max(40).nullable().optional().describe("Sous-chapitre : adresse du chapitre parent ; null pour en refaire un chapitre"),
            hidden: z.boolean().optional().describe("Chapitre masqué aux lecteurs"),
          }
        : {}),
    });
  const bandFields = z
    .object({
      background: backgroundSchema.optional(),
      textColor: z.enum(PALETTE_KEYS).optional(),
      columns: sectionSchema.shape.columns as z.ZodOptional<z.ZodType<1 | 2>>,
      width: sectionSchema.shape.width as z.ZodOptional<z.ZodType<"normal" | "wide">>,
      hidden: sectionSchema.shape.hidden as z.ZodOptional<z.ZodBoolean>,
    })
    .strict();

  const op = z.enum((usage.extended ? ["create", "update", "move", "delete", "duplicate"] : ["create", "update", "move", "delete"]) as [Op, ...Op[]]);
  const direction = z.enum(["up", "down"]);
  const copies = usage.extended ? ", duplicate" : "";
  const pageShape = {
    op,
    slug: z.string().trim().max(40).optional().describe(`Adresse de la page visée (update, move, delete${copies}), voir ${usage.readTool}`),
    page: pageFields.optional().describe(usage.extended ? "create : title et slug ; update : champs à changer ; duplicate : title et slug de la copie (facultatifs)" : "create : title et slug ; update : champs à changer (title, slug, inMenu, kind)"),
    direction: direction.optional().describe("move : up ou down"),
  };
  const blockShape = {
    op,
    target: z.enum(["band", "block"]),
    page: z.string().trim().max(40).describe("Adresse (slug) de la page"),
    band: z.number().int().min(0).optional().describe("Rang de la bande (tout sauf la création d'une bande)"),
    block: z.number().int().min(0).optional().describe(`Rang du bloc (update, move, delete${copies})`),
    position: z.number().int().min(0).optional().describe("create : rang d'insertion, à la fin par défaut"),
    direction: direction.optional(),
    bandFields: bandFields.optional().describe("Bande : background, textColor, columns, width, hidden"),
    blockData: z.record(z.string(), z.unknown()).optional().describe("Bloc complet avec son `kind`"),
    markdown: z.string().max(20000).optional().describe("Texte riche d'un bloc richText, en Markdown restreint"),
    // Typé partout, présent seulement dans les usages étendus.
    ...(usage.extended
      ? { hidden: z.boolean().optional().describe("Bloc : true le masque, false le réaffiche ; seul avec op update (sans blockData), le contenu ne change pas") }
      : ({} as { hidden: z.ZodOptional<z.ZodBoolean> })),
  };

  /** Une opération : mêmes formes que les outils unitaires, réutilisée par l'outil par lot. */
  const variants = [
    ...(usage.theme ? [z.object({ type: z.literal("theme"), theme: themePatch }).strict()] : []),
    z.object({ type: z.literal("page"), ...pageShape }).strict(),
    z.object({ type: z.literal("block"), ...blockShape }).strict(),
  ] as unknown as [z.ZodObject, z.ZodObject];
  const operationSchema = z.discriminatedUnion("type", variants) as unknown as z.ZodType<DocumentOperation>;

  // ─── Application ───────────────────────────────────────────────────────────
  function applyTheme(doc: SiteDocument, patch: ThemePatch): SiteDocument | string {
    const next = structuredClone(doc);
    if (patch.colors) Object.assign(next.theme.colors, patch.colors);
    if (patch.fonts) Object.assign(next.theme.fonts, patch.fonts);
    if (patch.background) next.theme.background = patch.background;
    if (patch.animations !== undefined) next.theme.animations = patch.animations;
    for (const key of ["logoAssetId", "headerAssetId"] as const) {
      if (patch[key] === null) delete next.theme[key];
      else if (patch[key]) next.theme[key] = patch[key];
    }
    applyHeaderFraming(next.theme, patch);
    if (patch.bookingLabel === null || patch.bookingLabel === DEFAULT_BOOKING_LABEL) delete next.theme.bookingLabel;
    else if (patch.bookingLabel) next.theme.bookingLabel = patch.bookingLabel;
    return next;
  }

  /** Cadrage de l'en-tête : la valeur par défaut n'est jamais écrite (document inchangé pour les autres sites). */
  function applyHeaderFraming(theme: SiteDocument["theme"], patch: ThemePatch) {
    if (patch.headerFit !== undefined) {
      if (patch.headerFit === null || patch.headerFit === "band") delete theme.headerFit;
      else theme.headerFit = patch.headerFit;
    }
    if (patch.headerPosition !== undefined) {
      if (patch.headerPosition === null || patch.headerPosition === "center") delete theme.headerPosition;
      else theme.headerPosition = patch.headerPosition;
    }
  }

  const missingPage = (doc: SiteDocument, slug: string) => `Page « ${slug} » introuvable : pages existantes ${doc.pages.map((p) => p.slug).join(", ")}.`;

  function createPage(doc: SiteDocument, page: Record<string, unknown> | undefined): SiteDocument | string {
    if (!page?.title || !page.slug) return "Pour créer une page, indiquez `page.title` et `page.slug`.";
    const created = pageSchema.safeParse({ kind: "content", ...page });
    if (!created.success) return explainIssues(created.error.issues, pageSchema, page);
    doc.pages.push(created.data as unknown as SitePage);
    return doc;
  }

  function duplicatePage(doc: SiteDocument, index: number, fields: Record<string, unknown>) {
    const source = doc.pages[index];
    const copy = {
      ...structuredClone(source),
      slug: `${source.slug.slice(0, 34)}-copie`.replace("--", "-"),
      title: `${source.title.slice(0, 52)} (copie)`,
      ...fields,
    } as SitePage;
    doc.pages.splice(index + 1, 0, copy);
    return copy;
  }

  function updatePage(doc: SiteDocument, index: number, fields: Record<string, unknown>) {
    const previous = doc.pages[index].slug;
    Object.assign(doc.pages[index], fields);
    // Adresse changée : les sous-chapitres suivent leur chapitre.
    const renamed = doc.pages[index].slug;
    if (chapters && renamed !== previous) for (const p of doc.pages) if (p.parent === previous) p.parent = renamed;
  }

  function applyPage(doc: SiteDocument, o: PageOperation): SiteDocument | string {
    const next = structuredClone(doc);
    // `parent: null` : retirer le rattachement au chapitre.
    const fields = Object.fromEntries(Object.entries(o.page ?? {}).filter(([, v]) => v !== null && v !== undefined));
    const detach = o.page?.parent === null;
    if (o.op === "create") return createPage(next, o.page && fields);
    const index = next.pages.findIndex((p) => p.slug === o.slug);
    if (index < 0) return missingPage(next, o.slug ?? "");
    if (o.op === "delete") {
      if (next.pages.length === 1) return usage.lastPage;
      next.pages.splice(index, 1);
    } else if (o.op === "move") {
      if (!o.direction) return "Indiquez `direction` (up ou down).";
      const error = usage.extended ? movePage(next.pages, index, o.direction) : moveItem(next.pages, index, o.direction);
      if (error) return error;
    } else if (o.op === "duplicate") {
      const copy = duplicatePage(next, index, fields);
      if (detach) delete copy.parent;
    } else {
      if (!o.page || Object.keys(o.page).length === 0) return "Indiquez les champs de `page` à modifier.";
      updatePage(next, index, fields);
      if (detach) delete next.pages[index].parent;
    }
    return next;
  }

  const missingBand = (page: SitePage, band: number | undefined) => `Bande ${band ?? "?"} introuvable : la page en compte ${page.sections.length} (rangs 0 à ${page.sections.length - 1}).`;
  const missingBlock = (band: SiteSection, block: number | undefined) => `Bloc ${block ?? "?"} introuvable dans cette bande (rangs 0 à ${band.blocks.length - 1}).`;
  const insertion = (list: unknown[], position: number | undefined, fallback: number) => Math.min(position ?? fallback, list.length);

  function applyBand(page: SitePage, edit: BlockOperation): string | null {
    if (edit.op === "create") {
      const band = sectionSchema.safeParse({ blocks: [], ...edit.bandFields });
      if (!band.success) return explainIssues(band.error.issues, sectionSchema, edit.bandFields ?? {});
      page.sections.splice(insertion(page.sections, edit.position, page.sections.length), 0, band.data as unknown as SiteSection);
      return null;
    }
    const band = edit.band === undefined ? undefined : page.sections[edit.band];
    if (!band) return missingBand(page, edit.band);
    if (edit.op === "delete") page.sections.splice(edit.band!, 1);
    else if (edit.op === "move") {
      if (!edit.direction) return "Indiquez `direction` (up ou down).";
      return moveItem(page.sections, edit.band!, edit.direction);
    } else if (edit.op === "duplicate") {
      const copy = withoutAnchor(band);
      copy.blocks = copy.blocks.map(withoutAnchor);
      page.sections.splice(insertion(page.sections, edit.position, edit.band! + 1), 0, copy);
    } else {
      if (!edit.bandFields || Object.keys(edit.bandFields).length === 0) return "Indiquez les champs de `bandFields` à modifier.";
      Object.assign(band, edit.bandFields);
    }
    return null;
  }

  /** Bloc saisi (`blockData` ou `markdown`) puis validé seul ; `existing` : le bloc remplacé. */
  function readBlock(edit: BlockOperation, existing: SiteBlock | undefined): { block: SiteBlock; hidden?: boolean } | string {
    let data = edit.blockData;
    if (edit.markdown !== undefined) {
      // Portail et guide : un texte réécrit garde l'ancre, la colonne et le masquage du bloc.
      const base = data ?? (usage.extended && existing?.kind === "richText" ? existing : {});
      try {
        data = { ...base, kind: "richText", content: parseRichText(edit.markdown) };
      } catch (error) {
        if (error instanceof RichTextError) return `Texte refusé : ${error.message}`;
        throw error;
      }
    }
    if (!data) return "Indiquez `blockData` (ou `markdown` pour un bloc de texte).";
    const parsed = blockSchema.safeParse(data);
    if (!parsed.success) return explainIssues(parsed.error.issues, blockSchema, data, "bloc");
    return { block: parsed.data as SiteBlock, hidden: data.hidden as boolean | undefined };
  }

  function writeBlock(band: SiteSection, edit: BlockOperation): string | null {
    const existing = edit.block === undefined ? undefined : band.blocks[edit.block];
    const read = readBlock(edit, edit.op === "update" ? existing : undefined);
    if (typeof read === "string") return read;
    const { block } = read;
    if (edit.op === "create") {
      if (edit.hidden !== undefined) setHidden(block, edit.hidden);
      band.blocks.splice(insertion(band.blocks, edit.position, band.blocks.length), 0, block);
      return null;
    }
    if (!existing) return missingBlock(band, edit.block);
    // Portail et guide : un bloc masqué le reste tant qu'on ne demande pas de l'afficher.
    if (usage.extended) setHidden(block, edit.hidden ?? read.hidden ?? !!existing.hidden);
    band.blocks[edit.block!] = block;
    return null;
  }

  function applyOneBlock(band: SiteSection, edit: BlockOperation): string | null {
    const visibilityOnly = edit.op === "update" && edit.hidden !== undefined && edit.blockData === undefined && edit.markdown === undefined;
    if (!visibilityOnly && (edit.op === "create" || edit.op === "update")) return writeBlock(band, edit);
    const existing = edit.block === undefined ? undefined : band.blocks[edit.block];
    if (!existing) return missingBlock(band, edit.block);
    if (visibilityOnly) setHidden(existing, edit.hidden!);
    else if (edit.op === "delete") band.blocks.splice(edit.block!, 1);
    else if (edit.op === "duplicate") band.blocks.splice(insertion(band.blocks, edit.position, edit.block! + 1), 0, withoutAnchor(existing));
    else {
      if (!edit.direction) return "Indiquez `direction` (up ou down).";
      return moveItem(band.blocks, edit.block!, edit.direction);
    }
    return null;
  }

  function applyBlock(doc: SiteDocument, edit: BlockOperation): SiteDocument | string {
    const next = structuredClone(doc);
    const page = next.pages.find((p) => p.slug === edit.page);
    if (!page) return missingPage(next, edit.page);
    if (page.kind !== "content") return usage.automaticPage;
    if (edit.target === "band") return applyBand(page, edit) ?? next;
    const band = edit.band === undefined ? undefined : page.sections[edit.band];
    if (!band) return missingBand(page, edit.band);
    return applyOneBlock(band, edit) ?? next;
  }

  function applyOne(doc: SiteDocument, o: DocumentOperation): SiteDocument | string {
    const ignored = ignoredFields(o);
    if (ignored) return ignored;
    try {
      if (o.type === "theme") return applyTheme(doc, o.theme);
      return o.type === "page" ? applyPage(doc, o) : applyBlock(doc, o);
    } catch (error) {
      if (error instanceof z.ZodError) return error.issues.map((i) => `${i.path.join(".") || "saisie"} : ${i.message}`).join(" ; ");
      throw error;
    }
  }

  interface Step {
    op: DocumentOperation;
    before: SiteDocument;
    after: SiteDocument;
  }

  /** Opérations appliquées une à une : chacune voit le document laissé par les précédentes. */
  function run(doc: SiteDocument, list: DocumentOperation[]): { steps: Step[]; error?: string } {
    const steps: Step[] = [];
    let current = doc;
    for (const [i, op] of list.entries()) {
      const next = applyOne(current, op);
      if (typeof next === "string") return { steps, error: list.length > 1 ? `Opération ${i + 1} : ${next}` : next };
      steps.push({ op, before: current, after: next });
      current = next;
    }
    return { steps };
  }

  /** Opérations appliquées dans l'ordre sur une copie, puis une seule validation (schéma et lisibilité) : tout ou rien. */
  function apply(doc: SiteDocument, list: DocumentOperation[]): SiteDocument | string {
    const { steps, error } = run(doc, list);
    return error ?? validate(steps.at(-1)?.after ?? doc);
  }

  /**
   * Empreinte d'un lot : la portion que chaque opération touche, lue dans le document **intermédiaire**
   * qu'elle trouve — après une suppression, le rang 0 désigne l'élément suivant.
   */
  function portions(doc: SiteDocument, list: DocumentOperation[]): unknown {
    const { steps, error } = run(doc, list);
    return { error, touched: steps.map((s) => portionOf(s.before, s.op)) };
  }

  /** Résumé montré avant l'accord, opération par opération sur le document intermédiaire. */
  function describe(doc: SiteDocument, list: DocumentOperation[]): string[] {
    return run(doc, list).steps.map((s, i) => `${list.length > 1 ? `${i + 1}. ` : ""}${stepLines(s.before, s.after, s.op).join("\n")}`);
  }

  return { pageSchema, sectionSchema, blockSchema, pageShape, blockShape, operationSchema, validate, apply, portions, describe };
}

/**
 * Portion du brouillon qu'une opération touche : seule elle est comparée entre l'aperçu et la
 * confirmation, si bien que deux aperçus sur des endroits différents restent valides l'un après l'autre.
 */
function portionOf(doc: SiteDocument, op: DocumentOperation): unknown {
  if (op.type === "theme") return { theme: doc.theme };
  const slugs = doc.pages.map((p) => p.slug);
  if (op.type === "page") {
    const page = doc.pages.find((p) => p.slug === op.slug);
    if (op.op === "create" || !page) return { slugs, page: null };
    const whole = op.op === "delete" || op.op === "duplicate";
    return { slugs, page: whole ? page : { ...page, sections: undefined } };
  }
  const page = doc.pages.find((p) => p.slug === op.page);
  if (!page) return { slugs, page: null };
  const base = { slug: op.page, kind: page.kind };
  if (op.target === "band" && op.op === "create") return { ...base, bands: page.sections.length };
  if (op.band === undefined) return { ...base, band: null };
  const neighbour = op.target === "band" && op.op === "move" ? page.sections[op.direction === "up" ? op.band - 1 : op.band + 1] : undefined;
  return { ...base, band: page.sections[op.band] ?? null, neighbour };
}

export function describeOperation(op: DocumentOperation): string {
  if (op.type === "theme") return `Thème : ${JSON.stringify(op.theme)}`;
  if (op.type === "page") return `Page : ${op.op}${op.slug ? ` « ${op.slug} »` : ""}${op.page ? ` ${JSON.stringify(op.page)}` : ""}${op.direction ? ` (${op.direction})` : ""}`;
  let visibility = "";
  if (op.hidden !== undefined) visibility = op.hidden ? " : masquer" : " : afficher";
  return `${op.target === "band" ? "Bande" : "Bloc"} : ${op.op} sur la page « ${op.page} »${op.band !== undefined ? `, bande ${op.band}` : ""}${op.block !== undefined ? `, bloc ${op.block}` : ""}${visibility}`;
}
