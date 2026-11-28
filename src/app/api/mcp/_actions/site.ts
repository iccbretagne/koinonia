import { z } from "zod";
import {
  assetIdsOf,
  describeSite,
  describeSiteText,
  SITE_SUBJECTS,
  richTextToMarkdown,
  siteDocumentSchema,
} from "@/modules/ticketing/schemas";
import { ApiError } from "@/lib/api-utils";
import { safeFetchImage } from "@/lib/safe-fetch";
import { publicOrigin } from "@/modules/mcp";
import { type ActionContext, type ActionResult, type McpActionDef, refusal } from "./common";
import { eventAction, eventFor, eventRef, type Prepared } from "./ticketing";
import { describeOperation, documentOps, portionOf, themePatch, type DocumentOperation } from "./document-ops";
import { paths } from "@/lib/paths";

/**
 * Site d'événement par l'assistant (spec 084, lot 4) : lecture du document avec ses identifiants
 * (pages par `slug`, bandes et blocs par rang à partir de 0), modification du thème, des pages, des
 * bandes et des blocs, publication, et demande de domaine dédié. Mêmes règles que l'éditeur : chaque
 * aperçu valide le **document complet** (schéma, liens, lisibilité) et refuse dès l'aperçu ; la
 * confirmation repasse par `saveDraft` (qui revérifie tout, dont l'appartenance des images). Pas de
 * téléversement : seules les images déjà présentes sur le site sont référencées. Le texte riche est
 * fourni en Markdown restreint. Rôle `site` (Organisateur, Communication) ; le domaine engage
 * l'église : rôle `configure` (Organisateur).
 */

const ticketing = () => import("@/modules/ticketing");
const readAvailable = (viewer: ActionContext["viewer"]) => viewer.modules.includes("ticketing") && viewer.predicates.includes("ticketing");
const previewDesc = (what: string) => `Aperçu : ${what}. N'enregistre rien. Montrez le résumé et attendez l'accord explicite de la personne avant l'outil de confirmation.`;
const confirmDesc = (what: string) => `Confirme et exécute : ${what}, avec le jeton de l'aperçu, après l'accord explicite de la personne.`;
const jsonify = <T>(v: T): T => JSON.parse(JSON.stringify(v));

// ─── Lecture ─────────────────────────────────────────────────────────────────

const eventInput = z.object({ event: eventRef });

/** Contenu complet d'un bloc pour l'assistant : JSON compact, ou Markdown pour un texte riche. */
function blockText(b: { kind: string; block: number; markdown?: string } & Record<string, unknown>): string {
  const { block: _rank, markdown, ...rest } = b;
  if (b.kind === "richText") return `richText\n${(markdown ?? "").split("\n").map((l) => `      ${l}`).join("\n")}`;
  return JSON.stringify(rest);
}

async function readSite(input: z.infer<typeof eventInput>, ctx: ActionContext): Promise<ActionResult> {
  const found = await eventFor(ctx, input.event, "site");
  if (typeof found === "string") return refusal(found);
  const m = await ticketing();
  const site = await m.getSite(found.id);
  // Le domaine n'est montré qu'à qui peut le gérer (rôle `configure`).
  const domain = m.canDo(found.access, "configure") ? await m.getDomain(found.id) : null;
  const pages = site.draft.pages.map((p) => ({
    slug: p.slug,
    title: p.title,
    kind: p.kind,
    inMenu: p.inMenu,
    sections: p.sections.map((s, band) => ({
      band,
      background: s.background,
      textColor: s.textColor,
      columns: s.columns,
      width: s.width,
      blocks: s.blocks.map((b, block) => ({ block, ...b, ...(b.kind === "richText" ? { markdown: richTextToMarkdown(b.content) } : {}) })),
    })),
  }));
  const status = await m.getSiteStatus(found.id);
  const lines = [
    `Site de « ${found.title} » — ${site.published ? "publié" : "non publié"} (adresse ${status.url ?? "aucune pour l'instant"})`,
    ...status.warnings.map((w) => `ATTENTION : ${w}`),
    `Thème : couleurs ${Object.entries(site.draft.theme.colors).map(([k, v]) => `${k} ${v}`).join(", ")} ; polices ${site.draft.theme.fonts.heading} / ${site.draft.theme.fonts.body}`,
    ...pages.flatMap((p) => [
      `Page « ${p.title} » [${p.slug}] (${p.kind}${p.inMenu ? "" : ", hors menu"}) : ${p.sections.map((s) => `bande ${s.band} (${s.blocks.map((b) => b.kind).join(", ") || "vide"})`).join(" ; ") || "—"}`,
      ...p.sections.flatMap((s) => [
        `  Bande ${s.band} : fond ${JSON.stringify(s.background)}, texte ${s.textColor}${s.columns === 2 ? ", 2 colonnes" : ""}${s.width === "wide" ? ", large" : ""}`,
        ...s.blocks.map((b) => `    Bloc ${b.block} : ${blockText(b)}`),
      ]),
    ]),
    site.issues.length ? `Lisibilité à corriger : ${site.issues.join(" ")}` : "Lisibilité : rien à corriger.",
    ...(domain ? [`Domaine dédié : ${domain.host} (${domain.status})`] : []),
  ];
  return {
    text: lines.join("\n"),
    structured: {
      id: found.id,
      published: site.published,
      publishedAt: site.publishedAt,
      updatedAt: site.updatedAt,
      address: status.url,
      warnings: status.warnings,
      theme: site.draft.theme,
      pages,
      images: [...assetIdsOf(site.draft)],
      contrastIssues: site.issues,
      domain,
    },
  };
}

const describeInput = z.object({ subject: z.string().trim().max(40).optional().describe("Un `kind` de bloc, ou theme, band, page, background ; tous par défaut") });

async function describeBlocks(input: z.infer<typeof describeInput>): Promise<ActionResult> {
  const all = describeSite();
  const picked = input.subject ? all.filter((d) => d.subject === input.subject) : all;
  if (!picked.length) return refusal(`« ${input.subject} » inconnu : kind de bloc ${all.filter((d) => d.kind === "block").map((d) => d.subject).join(", ")} ; structures ${SITE_SUBJECTS.join(", ")}.`);
  return { text: describeSiteText(picked), structured: { subjects: picked } };
}

async function readAssets(input: z.infer<typeof eventInput>, ctx: ActionContext): Promise<ActionResult> {
  const found = await eventFor(ctx, input.event, "site");
  if (typeof found === "string") return refusal(found);
  const m = await ticketing();
  const site = await m.getSite(found.id);
  const assets = await m.listAssets(site.id);
  const where = (a: (typeof assets)[number]) => [...a.usedIn.draft.map((w) => `brouillon › ${w}`), ...a.usedIn.published.map((w) => `publié › ${w}`)];
  const lines = assets.map(
    (a) => `- ${a.id} « ${a.name || "sans nom"} » ${a.width}×${a.height}, ${Math.round(a.bytes / 1024)} Ko, variantes ${a.variants.map((v) => v.w).join("/") || "aucune"} ; texte alternatif : ${a.alt || "(aucun)"} ; ${where(a).length ? `utilisée : ${where(a).join(" ; ")}` : "inutilisée"}`
  );
  return { text: assets.length ? `Images du site de « ${found.title} » :\n${lines.join("\n")}` : `Aucune image sur le site de « ${found.title} ».`, structured: { images: assets.map((a) => ({ ...a, usedIn: a.usedIn })) } };
}

async function uploadLink(input: z.infer<typeof eventInput>, ctx: ActionContext): Promise<ActionResult> {
  const found = await eventFor(ctx, input.event, "site");
  if (typeof found === "string") return refusal(found);
  const url = `${publicOrigin()}${paths.billetterie.images(found.id)}`;
  return {
    text: `Page de dépôt des images du site de « ${found.title} » : ${url}\nLa personne s'y connecte, dépose ses fichiers avec un texte alternatif pour chacun ; ensuite, relisez ticketing_site_assets pour retrouver les identifiants.`,
    structured: { url },
  };
}

export const SITE_READS: McpActionDef[] = [
  {
    name: "ticketing_site_upload_link",
    action: "ticketing_site_upload_link",
    kind: "read",
    description: "Adresse de la page « Images du site » où la personne dépose plusieurs images d'un coup (connexion habituelle). À proposer quand l'import direct d'un fichier n'est pas possible ; relire ensuite ticketing_site_assets.",
    input: eventInput,
    available: readAvailable,
    run: uploadLink as McpActionDef["run"],
  },
  {
    name: "ticketing_site_assets",
    action: "ticketing_site_assets",
    kind: "read",
    description: "Images du site d'un événement : identifiant (à utiliser dans theme.logoAssetId, headerAssetId, un fond ou un bloc image), nom, dimensions, poids, texte alternatif, variantes et emplacements qui les utilisent (brouillon et version publiée).",
    input: eventInput,
    available: readAvailable,
    run: readAssets as McpActionDef["run"],
  },
  {
    name: "describe_site_blocks",
    action: "describe_site_blocks",
    kind: "read",
    description:
      "Description des éléments du site d'événement, générée depuis les schémas de validation : pour chaque kind de bloc (hero, richText, image, gallery, palette, cards, doDont, icons, faq, button, banner, separator, heading, schedule, links) et pour theme, band, page, background : champs, types, obligatoire ou non, bornes, valeurs permises (icônes, polices, clés de palette, directions de dégradé…). À lire avant de composer un `blockData`.",
    input: describeInput,
    available: readAvailable,
    run: describeBlocks as McpActionDef["run"],
  },
  {
    name: "ticketing_site",
    action: "ticketing_site",
    kind: "read",
    description:
      "Site d'un événement de billetterie (brouillon) : thème, pages (par adresse `slug`), bandes et blocs (par rang à partir de 0, texte riche en Markdown), état de publication, adresse, images utilisées et problèmes de lisibilité. À lire avant toute modification.",
    input: eventInput,
    available: readAvailable,
    run: readSite as McpActionDef["run"],
  },
];

// ─── Modification du document (fonctions partagées, `document-ops.ts`) ───────

const site = documentOps({
  schema: siteDocumentSchema,
  lastPage: "Un site garde au moins une page.",
  automaticPage: "Cette page est automatique : seules les pages composées ont des bandes et des blocs.",
  extended: false,
  theme: true,
  readTool: "ticketing_site",
});
const { pageShape, blockShape, operationSchema } = site;
export type SiteOperation = DocumentOperation;

/** Document complet validé comme à l'écran : schéma (liens, pages), puis lisibilité. */
export const validateDocument = site.validate;
export const applyOperations = site.apply;

// ─── Actions ─────────────────────────────────────────────────────────────────

interface OpsPayload {
  eventId: string;
  ops: SiteOperation[];
  [key: string]: unknown;
}

/** Empreinte : la portion du brouillon que les opérations touchent n'a pas bougé depuis l'aperçu. */
const opsState = async (p: { eventId?: string; ops?: SiteOperation[] }) => {
  const { draft } = await (await ticketing()).getSite(p.eventId!);
  return (p.ops ?? []).map((op) => portionOf(draft, op));
};

async function prepareOps(event: { id: string; title: string }, ops: SiteOperation[]): Promise<Prepared<OpsPayload> | string> {
  const site = await (await ticketing()).getSite(event.id);
  const next = applyOperations(site.draft, ops);
  if (typeof next === "string") return next;
  const lines = ops.length === 1 ? [describeOperation(ops[0])] : ops.map((op, i) => `${i + 1}. ${describeOperation(op)}`);
  return { lines: [`Site de « ${event.title} » (brouillon, non publié tant que vous ne le publiez pas)`, ...lines], payload: { eventId: event.id, ops: jsonify(ops) } };
}

/** Les opérations sont réappliquées sur le brouillon courant : un document devenu invalide ou illisible est refusé. */
async function saveOps(p: OpsPayload, ctx: ActionContext) {
  const m = await ticketing();
  const next = applyOperations((await m.getSite(p.eventId)).draft, p.ops);
  if (typeof next === "string") throw new ApiError(422, next);
  await m.saveDraft(p.eventId, ctx.session.user.id, next);
  return { text: "Brouillon du site enregistré (pas encore publié).", vue: "site" };
}

const themeAction = eventAction({
  action: "edit_ticketing_site_theme",
  role: "site",
  description: previewDesc("modifier le thème du site d'un événement (couleurs #RRGGBB, polices, fond, logo, en-tête parmi les images du site) ; refuse un texte peu lisible dès l'aperçu"),
  confirmDescription: confirmDesc("enregistrer le thème du brouillon du site"),
  input: z.object({ event: eventRef, theme: themePatch }),
  prepare: (input, _ctx, event) => prepareOps(event!, [{ type: "theme", theme: input.theme }]),
  state: opsState,
  execute: saveOps,
});

const pageAction = eventAction({
  action: "edit_ticketing_site_page",
  role: "site",
  description: previewDesc("créer, modifier, déplacer ou supprimer une page du site (8 au plus ; types content, tickets, menus, practical) ; la première page est l'accueil"),
  confirmDescription: confirmDesc("enregistrer les pages du brouillon du site"),
  input: z.object({ event: eventRef, ...pageShape }),
  prepare: (input, _ctx, event) => {
    const { event: _e, ...rest } = input;
    return prepareOps(event!, [{ type: "page", ...rest }]);
  },
  state: opsState,
  execute: saveOps,
});

const blockAction = eventAction({
  action: "edit_ticketing_site_block",
  role: "site",
  description: previewDesc(
    "créer, modifier, déplacer ou supprimer une bande (target band : fond, couleur du texte, columns 1 ou 2, width normal ou wide) ou un bloc (target block) d'une page composée. blockData : un bloc complet (kind hero, richText, image, gallery, palette, cards, doDont, icons, faq, button, banner, separator, heading, schedule, links) ; pour un texte, `markdown` (Markdown restreint : ## titre, ### sous-titre, listes, **gras**, *italique*, liens https/mailto/page:adresse, aucun HTML). Rangs à partir de 0, voir ticketing_site. Champs et valeurs permises de chaque bloc : describe_site_blocks ; images du site : ticketing_site_assets, upload_ticketing_site_asset"
  ),
  confirmDescription: confirmDesc("enregistrer les bandes et blocs du brouillon du site"),
  input: z.object({ event: eventRef, ...blockShape }),
  prepare: (input, _ctx, event) => {
    const { event: _e, ...rest } = input;
    return prepareOps(event!, [{ type: "block", ...rest }]);
  },
  state: opsState,
  execute: saveOps,
});

const batchAction = eventAction({
  action: "edit_ticketing_site_batch",
  role: "site",
  description: previewDesc(
    "appliquer d'un coup 1 à 50 opérations au brouillon du site, dans l'ordre, en tout ou rien (validation finale unique : schéma et lisibilité). Chaque opération a un `type` : theme (clé theme), page (op, slug, page, direction) ou block (op, target, page, band, block, position, direction, bandFields, blockData, markdown), avec les mêmes champs que les outils unitaires (describe_site_blocks décrit les blocs)"
  ),
  confirmDescription: confirmDesc("enregistrer d'un coup les opérations du lot sur le brouillon du site"),
  input: z.object({ event: eventRef, operations: z.array(operationSchema).min(1).max(50).describe("Opérations appliquées dans l'ordre") }),
  prepare: (input, _ctx, event) => prepareOps(event!, input.operations),
  state: opsState,
  execute: saveOps,
});

const IMAGE_HINT = "JPEG, PNG, WebP ou SVG (rastérisé), 8 Mo au plus, 16 à 8000 px";

const uploadAction = eventAction({
  action: "upload_ticketing_site_asset",
  role: "site",
  description: previewDesc(
    `ajouter une image au site d'un événement, depuis un fichier de la conversation (file, si le client le transmet), une adresse https publique (source.url) ou en base64 (source.base64, data-URL acceptée, filename facultatif) : un seul de file et source par appel ; ${IMAGE_HINT}. Si l'import direct échoue ou n'est pas disponible, proposer le lien de dépôt de ticketing_site_upload_link. Le texte alternatif (alt, 1 à 200 caractères) est obligatoire. L'aperçu télécharge, vérifie et traite l'image (variantes WebP 640, 1280 et 2400 px, sans métadonnées) ; elle n'est ajoutée qu'à la confirmation, qui renvoie l'identifiant à utiliser`
  ),
  confirmDescription: confirmDesc("ajouter l'image au site (identifiant renvoyé)"),
  meta: { "openai/fileParams": ["file"] },
  input: z.object({
    event: eventRef,
    file: z
      .object({
        download_url: z.string().url().describe("Adresse de téléchargement du fichier, fournie par le client"),
        file_id: z.string().describe("Identifiant du fichier côté client"),
        mime_type: z.string().optional(),
        file_name: z.string().optional(),
      })
      .strict()
      .optional()
      .describe("Fichier image de la conversation (client IA compatible)"),
    source: z.union([
      z.object({ url: z.string().trim().min(1).max(2000).describe("Adresse https publique de l'image (aucune redirection suivie)") }).strict(),
      z.object({ base64: z.string().min(1).max(11_500_000).describe("Contenu de l'image en base64 ou data-URL"), filename: z.string().trim().max(120).optional() }).strict(),
    ]).optional(),
    alt: z.string().trim().min(1).max(200).describe("Texte alternatif de l'image (accessibilité), obligatoire"),
    name: z.string().trim().max(120).optional().describe("Nom lisible de l'image"),
  }),
  prepare: async (input, _ctx, event): Promise<Prepared<{ eventId: string; siteId: string; assetId: string }> | string> => {
    const m = await ticketing();
    const site = await m.getSite(event!.id);
    const { source, file } = input;
    if (Boolean(source) === Boolean(file)) return "Fournissez exactement une source : `file` (fichier de la conversation) ou `source` (url ou base64). À défaut, proposez le lien de ticketing_site_upload_link.";
    // L'aperçu stocke déjà l'image (en attente) : plafond par site, avant tout téléchargement.
    if ((await m.pendingAssetCount(site.id)) >= m.MAX_PENDING_ASSETS) {
      return `Déjà ${m.MAX_PENDING_ASSETS} images en attente de confirmation sur ce site : confirmez-les, ou attendez leur purge (1 heure), avant un nouvel aperçu.`;
    }
    const urlName = (u: string) => {
      try {
        return decodeURIComponent(new URL(u).pathname.split("/").pop() ?? "");
      } catch {
        return "";
      }
    };
    let buffer: Buffer;
    let fallbackName: string;
    if (file) {
      try {
        buffer = await safeFetchImage(file.download_url);
      } catch (error) {
        if (error instanceof ApiError) return `${error.message} Fichier inaccessible, expiré ou hors limites : proposez le lien de dépôt de ticketing_site_upload_link.`;
        throw error;
      }
      fallbackName = file.file_name ?? "";
    } else if ("url" in source!) {
      buffer = await safeFetchImage(source.url);
      fallbackName = urlName(source.url);
    } else {
      buffer = m.decodeBase64Image(source!.base64);
      fallbackName = source!.filename ?? "";
    }
    const staged = await m.stageAsset(site.id, buffer, { alt: input.alt, name: input.name || fallbackName });
    return {
      lines: [
        `Ajouter l'image « ${staged.name || "sans nom"} » au site de « ${event!.title} » (${staged.source} → WebP ${staged.width}×${staged.height}, ${Math.round(staged.bytes / 1024)} Ko)`,
        `Variantes : ${staged.variants.map((v) => `${v.w} px`).join(", ")}`,
        `Texte alternatif : ${staged.alt}`,
        "L'image n'est ajoutée qu'à la confirmation (en attente 1 heure au plus).",
      ],
      payload: { eventId: event!.id, siteId: site.id, assetId: staged.id },
    };
  },
  state: async (p) => (await ticketing()).assetState(p.siteId, p.assetId),
  execute: async (p, ctx) => {
    const done = await (await ticketing()).confirmAsset(p.siteId, p.assetId, ctx.session.user.id);
    return { text: `Image ajoutée au site (identifiant ${done.id}, ${done.width}×${done.height}). Utilisez cet identifiant comme assetId (logo, en-tête, fond, bloc image).`, vue: "site", data: done };
  },
});

const deleteAssetAction = eventAction({
  action: "delete_ticketing_site_asset",
  role: "site",
  description: previewDesc("supprimer une image du site ; refusée si elle est utilisée dans le brouillon ou la version publiée (l'aperçu indique où)"),
  confirmDescription: confirmDesc("supprimer l'image du site"),
  input: z.object({ event: eventRef, assetId: z.string().trim().min(1).max(40).describe("Identifiant de l'image, voir ticketing_site_assets") }),
  prepare: async (input, _ctx, event): Promise<Prepared<{ eventId: string; siteId: string; assetId: string }> | string> => {
    const m = await ticketing();
    const site = await m.getSite(event!.id);
    const asset = (await m.listAssets(site.id)).find((a) => a.id === input.assetId);
    if (!asset) return "Image introuvable sur ce site : voir ticketing_site_assets.";
    const used = [...asset.usedIn.draft.map((w) => `brouillon › ${w}`), ...asset.usedIn.published.map((w) => `version publiée › ${w}`)];
    if (used.length) return `Image utilisée, suppression refusée : ${used.join(" ; ")}. Retirez-la d'abord (et republiez si elle est dans la version publiée).`;
    return { lines: [`Supprimer l'image « ${asset.name || asset.id} » (${asset.width}×${asset.height}) du site de « ${event!.title} » : définitif`], payload: { eventId: event!.id, siteId: site.id, assetId: asset.id } };
  },
  state: async (p) => {
    const asset = (await (await ticketing()).listAssets(p.siteId)).find((a) => a.id === p.assetId);
    return asset && { id: asset.id, usedIn: asset.usedIn };
  },
  execute: async (p, ctx) => {
    await (await ticketing()).deleteAsset(p.siteId, p.assetId, ctx.session.user.id);
    return { text: "Image supprimée.", vue: "site" };
  },
});

const publishState = async (p: { eventId?: string }) => {
  const site = await (await ticketing()).getSite(p.eventId!);
  return { updatedAt: site.updatedAt, published: site.published, publishedAt: site.publishedAt };
};

const publishAction = eventAction({
  action: "publish_ticketing_site",
  role: "site",
  description: previewDesc("publier le brouillon du site (visible du public, si l'Admin de l'église a activé les sites) ou le dépublier"),
  confirmDescription: confirmDesc("publier ou dépublier le site de l'événement"),
  input: z.object({ event: eventRef, op: z.enum(["publish", "unpublish"]) }),
  prepare: async (input, _ctx, event): Promise<Prepared<{ eventId: string; op: "publish" | "unpublish" }> | string> => {
    const site = await (await ticketing()).getSite(event!.id);
    if (input.op === "unpublish") {
      if (!site.published) return "Le site n'est pas publié.";
      return { lines: [`Dépublier le site de « ${event!.title} » : il n'est plus visible du public`], payload: { eventId: event!.id, op: "unpublish" } };
    }
    const checked = validateDocument(site.draft);
    if (typeof checked === "string") return checked;
    const { url, warnings } = await (await ticketing()).getSiteStatus(event!.id);
    return {
      lines: [
        ...warnings.map((w) => `ATTENTION : ${w}`),
        `${site.published ? "Republier" : "Publier"} le brouillon du site de « ${event!.title} » : ${warnings.length ? "la version publiée sera servie dès que ces conditions seront remplies" : "il devient visible du public"}`,
        `Adresse publique : ${url ?? "aucune pour l'instant"}`,
      ],
      payload: { eventId: event!.id, op: "publish" },
      structured: { warnings, address: url },
    };
  },
  state: publishState,
  execute: async (p, ctx) => {
    const m = await ticketing();
    if (p.op === "publish") {
      await m.publishSite(p.eventId, ctx.session.user.id);
      const { url, warnings } = await m.getSiteStatus(p.eventId);
      return { text: `Site publié. Adresse publique : ${url ?? "aucune pour l'instant"}.${warnings.map((w) => `\nATTENTION : ${w}`).join("")}`, vue: "site", structured: { warnings, address: url } };
    }
    await m.unpublishSite(p.eventId, ctx.session.user.id);
    return { text: "Site dépublié.", vue: "site" };
  },
});

const domainAction = eventAction({
  action: "request_ticketing_site_domain",
  role: "configure",
  description: previewDesc(
    "demander, vérifier (DNS) ou supprimer le domaine dédié du site ; réservé à l'organisateur. La demande renvoie l'enregistrement TXT et le CNAME à créer ; l'approbation reste celle de l'administration de la plateforme"
  ),
  confirmDescription: confirmDesc("agir sur le domaine dédié du site"),
  input: z.object({ event: eventRef, op: z.enum(["request", "verify", "remove"]), host: z.string().trim().max(253).optional().describe("request : le domaine, par exemple fete.exemple.org") }),
  prepare: async (input, _ctx, event): Promise<Prepared<{ eventId: string; op: "request" | "verify" | "remove"; host?: string }> | string> => {
    const m = await ticketing();
    const current = await m.getDomain(event!.id);
    if (input.op === "request") {
      if (!input.host) return "Indiquez `host`.";
      if (current) return `Ce site a déjà le domaine ${current.host} : supprimez-le avant d'en demander un autre.`;
      return { lines: [`Demander le domaine dédié ${input.host} pour « ${event!.title} » (DNS à configurer, puis approbation de la plateforme)`], payload: { eventId: event!.id, op: "request", host: input.host } };
    }
    if (!current) return "Aucun domaine dédié sur ce site.";
    return { lines: [`${input.op === "verify" ? "Vérifier le DNS de" : "Supprimer"} ${current.host} (état : ${current.status})`], payload: { eventId: event!.id, op: input.op } };
  },
  state: async (p) => {
    const d = await (await ticketing()).getDomain(p.eventId!);
    return d && { id: d.id, host: d.host, status: d.status };
  },
  execute: async (p, ctx) => {
    const m = await ticketing();
    const userId = ctx.session.user.id;
    if (p.op === "request") {
      await m.getSite(p.eventId);
      const d = await m.requestDomain(p.eventId, userId, p.host!);
      return { text: `Domaine demandé. Créez ces enregistrements : ${d.records.map((r) => `${r.type} ${r.name} → ${r.value}`).join(" ; ")}. Puis vérifiez le DNS.`, vue: "site" };
    }
    if (p.op === "verify") {
      const d = await m.verifyDomain(p.eventId, userId);
      return { text: d.lastError ? `Vérification : ${d.lastError}` : `Domaine ${d.host} : ${d.status === "VERIFIED" ? "DNS vérifié, en attente d'approbation" : d.status}.`, vue: "site" };
    }
    await m.removeDomain(p.eventId, userId);
    return { text: "Domaine supprimé.", vue: "site" };
  },
});

/**
 * Les outils du site ne sont proposés que si le drapeau d'instance des sites est actif (coupé par
 * défaut, actif en recette) : prédicat `ticketingSites`, calculé côté serveur
 * (`assistant/_viewer.ts`). La diffusion publique dépend en plus de l'activation par l'église.
 */
const whenSitesEnabled = (def: McpActionDef): McpActionDef => ({ ...def, available: (viewer) => def.available(viewer) && viewer.predicates.includes("ticketingSites") });

export const SITE_ACTIONS: McpActionDef[] = [...SITE_READS, ...themeAction, ...pageAction, ...blockAction, ...batchAction, ...uploadAction, ...deleteAssetAction, ...publishAction, ...domainAction].map(whenSitesEnabled);
