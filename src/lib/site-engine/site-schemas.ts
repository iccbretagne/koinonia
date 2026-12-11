import { z } from "zod";

/**
 * Document d'un site d'événement (spec 084) : thème, pages, sections et blocs typés. Schémas purs,
 * partagés par les services, les contrats d'API et l'éditeur. Aucune valeur de style libre : les
 * couleurs des fonds et du texte sont des **clés de la palette du thème**, les directions, polices,
 * séparateurs et pictogrammes des listes fermées ; le texte riche est un arbre (`rich-text.ts`).
 */

export const PALETTE_KEYS = ["primary", "secondary", "accent", "background", "text"] as const;
export type PaletteKey = (typeof PALETTE_KEYS)[number];
export const PALETTE_LABEL: Record<PaletteKey, string> = {
  primary: "Principale",
  secondary: "Secondaire",
  accent: "Accent",
  background: "Fond",
  text: "Texte",
};

export const SITE_FONTS = ["montserrat", "playfair", "cormorant", "lora", "inter", "sourceSans", "cinzel"] as const;
export type SiteFont = (typeof SITE_FONTS)[number];
export const SITE_FONT_LABEL: Record<SiteFont, string> = {
  montserrat: "Montserrat",
  playfair: "Playfair Display",
  cormorant: "Cormorant Garamond",
  lora: "Lora",
  inter: "Inter",
  sourceSans: "Source Sans 3",
  cinzel: "Cinzel",
};

export const GRADIENT_DIRECTIONS = ["vertical", "horizontal", "diagonal", "radial"] as const;
export const BUTTON_STYLES = ["filled", "accent", "outline", "subtle"] as const;
export const BUTTON_STYLE_LABEL: Record<(typeof BUTTON_STYLES)[number], string> = { filled: "Plein", accent: "Plein, couleur d'accent", outline: "Contour", subtle: "Discret" };
export const GALLERY_LAYOUTS = ["grid", "round"] as const;
export const SEPARATOR_STYLES = ["line", "goldDiamond", "wave"] as const;

// Variantes de mise en page (spec 094) : listes fermées, toutes facultatives.
export const HERO_ALIGNS = ["center", "left"] as const;
export const HERO_ALIGN_LABEL: Record<(typeof HERO_ALIGNS)[number], string> = { center: "Centré", left: "Aligné à gauche" };
export const CARD_VARIANTS = ["outline", "elevated", "cover"] as const;
export const CARD_VARIANT_LABEL: Record<(typeof CARD_VARIANTS)[number], string> = { outline: "Contour", elevated: "En relief", cover: "Image pleine sous voile" };
/** Voile d'une carte « image pleine » : opacité fixe ; le texte est noir ou blanc, au plus lisible sur le voile. */
export const COVER_VEIL_OPACITY = 0.75;
export const COVER_VEIL_DEFAULT = "secondary" as const;
export const BANNER_LAYOUTS = ["centered", "horizontal"] as const;
export const BANNER_LAYOUT_LABEL: Record<(typeof BANNER_LAYOUTS)[number], string> = { centered: "Centrée", horizontal: "Horizontale" };
export const BLOCK_COLUMNS = ["left", "right"] as const;
export const BLOCK_COLUMN_LABEL: Record<(typeof BLOCK_COLUMNS)[number], string> = { left: "Colonne de gauche", right: "Colonne de droite" };
export const SECTION_WIDTHS = ["normal", "wide"] as const;
export const SECTION_WIDTH_LABEL: Record<(typeof SECTION_WIDTHS)[number], string> = { normal: "Normale", wide: "Large" };
/** Réseaux et ressources d'un bloc `links` : pictogrammes génériques, jamais un logo de marque. */
export const SOCIAL_NETWORKS = ["instagram", "youtube", "facebook", "tiktok", "whatsapp", "x", "web", "application"] as const;
export const SOCIAL_NETWORK_LABEL: Record<(typeof SOCIAL_NETWORKS)[number], string> = {
  instagram: "Instagram", youtube: "YouTube", facebook: "Facebook", tiktok: "TikTok", whatsapp: "WhatsApp", x: "X", web: "Site web", application: "Application",
};

/** Pictogrammes proposés (bibliothèque fermée, noms lucide). */
export const SITE_ICONS = [
  "shirt", "gem", "users", "camera", "check", "x", "star", "heart", "music", "utensils",
  "coffee", "cake", "gift", "calendar", "clock", "map-pin", "car", "bus", "parking-circle", "accessibility",
  "baby", "ticket", "phone", "mail", "info", "sparkles", "sun", "moon", "flame", "crown",
] as const;

export const SITE_LIMITS = { pages: 8, sections: 12, blocks: 20, gallery: 24, cards: 6, swatches: 8, listItems: 12, faq: 20 } as const;

const hex = z
  .string()
  .describe("Couleur #RRGGBB")
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Couleur au format #RRGGBB")
  .transform((v) => v.toLowerCase());
const assetId = z.string().regex(/^[a-z0-9]{20,40}$/, "Image inconnue").describe("Identifiant d'une image déjà téléversée sur le site");
const line = (max: number, d?: string) => {
  const f = z.string().trim().min(1).max(max);
  return d ? f.describe(d) : f;
};
const optionalLine = (max: number, d?: string) => {
  const f = z.string().trim().max(max).optional();
  return d ? f.describe(d) : f;
};
const palette = z.enum(PALETTE_KEYS).describe("Clé de la palette du thème (jamais une couleur libre)");
/** Identifiant d'ancre d'une bande ou d'un bloc (cible d'un bouton `{ anchor }`). */
export const anchorSlug = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Ancre : lettres minuscules, chiffres et tirets")
  .max(40);
const anchorField = { anchor: anchorSlug.optional().describe("Ancre (identifiant court, unique sur la page) pour qu'un bouton y mène") };
export const pageSlug = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Adresse de page : lettres minuscules, chiffres et tirets")
  .max(40);

// ─── Fonds ───────────────────────────────────────────────────────────────────

export const backgroundSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }).strict(),
  z.object({ kind: z.literal("color"), color: palette }).strict(),
  z
    .object({
      kind: z.literal("gradient"),
      stops: z.array(palette).min(2).max(3).describe("2 ou 3 clés de palette, dans l'ordre du dégradé"),
      direction: z.enum(GRADIENT_DIRECTIONS).describe("Sens du dégradé"),
    })
    .strict(),
  z
    .object({
      kind: z.literal("image"),
      assetId,
      veil: palette.describe("Couleur du voile posé sur l'image (lisibilité du texte)"),
      opacity: z.number().min(0.2).max(0.9).describe("Opacité du voile, de 0.2 à 0.9"),
      fixed: z.boolean().default(false).describe("Image fixe au défilement (désactivé sur mobile)"),
    })
    .strict(),
]);
export type SiteBackground = z.infer<typeof backgroundSchema>;
const NONE: SiteBackground = { kind: "none" };

// ─── Texte riche (arbre) ─────────────────────────────────────────────────────

/** Lien autorisé : https, mailto ou une page du site (`page:slug`). */
export const linkSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https:\/\/[^\s]+$/.test(v) || /^mailto:[^\s@]+@[^\s@]+$/.test(v) || /^page:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v), "Lien refusé : https, mailto ou page du site seulement");

export const inlineSchema = z
  .object({
    text: z.string().max(2000),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    href: linkSchema.optional(),
  })
  .strict();
export type RichInline = z.infer<typeof inlineSchema>;

const inlines = z.array(inlineSchema).max(200);
export const richNodeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["p", "h2", "h3"]), children: inlines }).strict(),
  z.object({ type: z.enum(["ul", "ol"]), items: z.array(inlines).min(1).max(30) }).strict(),
]);
export type RichNode = z.infer<typeof richNodeSchema>;
export const richTextSchema = z.array(richNodeSchema).max(60);

// ─── Blocs ───────────────────────────────────────────────────────────────────

const imageRef = z.object({ assetId, alt: line(200, "Texte alternatif (accessibilité), obligatoire"), caption: optionalLine(200, "Légende sous l'image") }).strict();
const items = z.array(line(200)).max(SITE_LIMITS.listItems);

/** Démarches existantes de l'église (portail) : le serveur les traduit en lien ou les masque. */
export const JOURNEYS = ["family", "families", "appointment", "serving"] as const;
export type Journey = (typeof JOURNEYS)[number];
export const JOURNEY_LABEL: Record<Journey, string> = {
  family: "Rejoindre une famille",
  families: "Trouver une Famille d'Impact",
  appointment: "Demander un rendez-vous",
  serving: "Servir dans un département",
};
/** Intention annoncée au formulaire « Rejoindre une famille » (`?intention=`). */
export const JOURNEY_INTENTIONS = ["discover", "accompany", "family"] as const;
export type JourneyIntention = (typeof JOURNEY_INTENTIONS)[number];
export const JOURNEY_INTENTION_LABEL: Record<JourneyIntention, string> = {
  discover: "Faire connaissance",
  accompany: "Grandir, être accompagné",
  family: "Rejoindre une famille",
};

/** Destinations communes aux usages : page, lien https, courriel, téléphone, ancre. */
export const linkTargets = [
  z.object({ page: pageSlug }).strict(),
  z.object({ url: z.string().trim().max(500).regex(/^https:\/\/[^\s]+$/, "Lien externe en https seulement").describe("Lien externe, https seulement") }).strict(),
  z.object({ mailto: z.string().trim().max(200).regex(/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, "Adresse email invalide").describe("Adresse email") }).strict(),
  z.object({ tel: z.string().trim().regex(/^\+?[0-9][0-9 .-]{3,24}$/, "Numéro : chiffres, espaces, +, - et . seulement").describe("Numéro de téléphone (chiffres, espaces, +, -, .)") }).strict(),
  z.object({ anchor: anchorSlug.describe("Ancre d'une bande ou d'un bloc de la même page") }).strict(),
] as const;
const bookingTargetSchema = z.object({ booking: z.literal(true) }).strict();
export const formSlugSchema = z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Adresse de formulaire invalide").max(80);
export const journeyTargetSchema = z
  .object({
    journey: z.union([z.enum(JOURNEYS), z.object({ form: formSlugSchema }).strict()]).describe("Démarche de l'église"),
    intention: z.enum(JOURNEY_INTENTIONS).optional().describe("Avec journey = family seulement"),
  })
  .strict()
  .refine((t) => !t.intention || t.journey === "family", { message: "L'intention ne vaut que pour « Rejoindre une famille »", path: ["intention"] });
export type JourneyTarget = z.infer<typeof journeyTargetSchema>;

/** Écrans de Koinonia qu'un guide peut désigner (liste fermée) ; l'application les traduit en adresse. */
export const SCREEN_TARGETS = ["dossiers", "bergers", "parcours", "statistiques", "parametres", "portail", "calendrier", "mes-demandes", "mon-planning", "aide"] as const;
export type ScreenTarget = (typeof SCREEN_TARGETS)[number];
export const SCREEN_TARGET_LABEL: Record<ScreenTarget, string> = {
  dossiers: "Dossiers d'intégration",
  bergers: "Bergers de famille",
  parcours: "Suivi des arrivants",
  statistiques: "Statistiques d'intégration",
  parametres: "Paramètres d'intégration",
  portail: "Portail d'accueil",
  calendrier: "Calendrier de l'église",
  "mes-demandes": "Mes demandes",
  "mon-planning": "Mon planning",
  aide: "Guide d'utilisation de Koinonia",
};
export const screenTargetSchema = z.object({ screen: z.enum(SCREEN_TARGETS).describe("Écran de Koinonia (le lien ne donne aucun droit)") }).strict();

/** Toute destination du moteur : sert à revérifier au rendu ; chaque usage n'en accepte qu'une partie. */
export const buttonTargetSchema = z.union([...linkTargets, bookingTargetSchema, journeyTargetSchema, screenTargetSchema]);
export type ButtonTarget = z.infer<typeof buttonTargetSchema>;
/** Destinations d'un site d'événement : pas de démarche. */
const eventTargetSchema = z.union([...linkTargets, bookingTargetSchema]);
const buttonStyle = z.enum(BUTTON_STYLES).optional().describe("filled : plein, couleur principale (défaut) ; accent : plein, couleur d'accent ; outline : contour ; subtle : discret");
// Champs communs à tous les blocs.
const blockFields = {
  ...anchorField,
  hidden: z.boolean().optional().describe("Masqué : conservé dans le brouillon, non affiché au public"),
  column: z.enum(BLOCK_COLUMNS).optional().describe("Bande à 2 colonnes : colonne du bloc (left, right) ; absent = pleine largeur. Sans effet sur une bande à une colonne"),
};
/** Bouton imbriqué (bandeau, bannière). */
const buttonOf = <T extends z.ZodType>(target: T) => z.object({ label: line(40, "Texte du bouton"), target, style: buttonStyle }).strict();

/** Blocs communs aux usages, avec les destinations que l'usage permet. */
export const blockOptions = <T extends z.ZodType>(target: T) => {
  const button = buttonOf(target);
  return [
  z
    .object({
      kind: z.literal("hero"),
      title: line(120, "Titre du bandeau"),
      tagline: optionalLine(240, "Phrase d'accroche sous le titre"),
      showDateLocation: z.boolean().default(true).describe("Afficher la date et le lieu (vrai par défaut)"),
      showCountdown: z.boolean().default(false).describe("Afficher un compte à rebours"),
      buttonLabel: optionalLine(40, "Libellé du bouton d'inscription"),
      background: backgroundSchema.optional().describe("Fond du bandeau (couleur, dégradé ou image sous voile)"),
      button: button.optional().describe("Bouton du bandeau ; à défaut, sur un site d'événement, le bouton d'inscription (buttonLabel)"),
      secondButton: button.optional().describe("Second bouton du bandeau"),
      align: z.enum(HERO_ALIGNS).optional().describe("center (défaut) ou left : contenu aligné à gauche, bandeau plus haut"),
      highlight: optionalLine(120, "Portion exacte du titre mise en évidence (couleur d'accent et soulignement)"),
      ...blockFields,
    })
    .strict(),
  z.object({ kind: z.literal("richText"), content: richTextSchema.describe("Arbre de texte (outil MCP : fournir `markdown`)"), ...blockFields }).strict(),
  z.object({ kind: z.literal("image"), image: imageRef, ...blockFields }).strict(),
  z
    .object({
      kind: z.literal("gallery"),
      title: optionalLine(120, "Titre de la galerie"),
      layout: z.enum(GALLERY_LAYOUTS).optional().describe("grid (défaut) : grille carrée ; round : vignettes rondes"),
      images: z.array(imageRef).min(1).max(SITE_LIMITS.gallery),
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("palette"),
      title: optionalLine(120, "Titre du bloc"),
      // Seule couleur libre : affichée en pastille, jamais appliquée au texte ni à un fond.
      swatches: z.array(z.object({ label: line(60, "Nom de la couleur"), color: hex }).strict()).describe("Pastilles de couleur").min(1).max(SITE_LIMITS.swatches),
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("cards"),
      title: optionalLine(120, "Titre de la section de cartes"),
      columns: z.number().int().min(2).max(4).optional().describe("Nombre de colonnes sur grand écran : 2 (défaut), 3 ou 4"),
      variant: z.enum(CARD_VARIANTS).optional().describe("outline (défaut) : bordure ; elevated : relief, fond et texte du thème ; cover : image en fond sous voile, texte par-dessus"),
      veil: palette.optional().describe("Variante cover : couleur du voile (secondary par défaut) ; le texte est noir ou blanc, au plus lisible"),
      cards: z
        .array(
          z
            .object({
              title: line(120, "Titre de la carte"),
              text: optionalLine(300, "Texte court sous le titre"),
              icon: z.enum(SITE_ICONS).optional().describe("Pictogramme de la carte"),
              image: imageRef.optional().describe("Image de la carte"),
              items: items.describe("Lignes de la carte"),
              link: target.optional().describe("Destination : la carte entière devient cliquable (mêmes formes que la cible d'un bouton)"),
            })
            .strict()
        )
        .min(1)
        .max(SITE_LIMITS.cards)
        .describe("Cartes côte à côte"),
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("doDont"),
      doTitle: line(80, "Titre de la colonne « à faire »"),
      doItems: items.describe("Éléments à faire"),
      dontTitle: line(80, "Titre de la colonne « à éviter »"),
      dontItems: items.describe("Éléments à éviter"),
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("icons"),
      title: optionalLine(120, "Titre du bloc"),
      items: z
        .array(z.object({ icon: z.enum(SITE_ICONS).describe("Pictogramme"), label: line(120, "Libellé"), description: optionalLine(200, "Précision sous le libellé") }).strict())
        .min(1)
        .max(SITE_LIMITS.listItems),
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("faq"),
      title: optionalLine(120, "Titre de la section de questions"),
      items: z.array(z.object({ question: line(200, "Question"), answer: z.string().trim().min(1).max(2000).describe("Réponse (texte simple)") }).strict()).min(1).max(SITE_LIMITS.faq),
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("button"),
      label: line(40, "Texte du bouton"),
      target,
      style: buttonStyle,
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("banner"),
      background: backgroundSchema,
      title: line(120, "Titre de la bannière"),
      tagline: optionalLine(240, "Phrase sous le titre"),
      secondary: optionalLine(240, "Ligne secondaire sous la phrase"),
      button: button.optional().describe("Bouton de la bannière"),
      layout: z.enum(BANNER_LAYOUTS).optional().describe("centered (défaut) ou horizontal : pictogramme, texte, bouton sur une ligne sur grand écran"),
      icon: z.enum(SITE_ICONS).optional().describe("Pictogramme de la bannière"),
      textColor: palette.optional().describe("Couleur du texte de la bannière ; à défaut, celle de la bande"),
      ...blockFields,
    })
    .strict(),
  z.object({ kind: z.literal("separator"), style: z.enum(SEPARATOR_STYLES).describe("Style du séparateur"), ...blockFields }).strict(),
  z.object({ kind: z.literal("heading"), title: line(120, "Titre de section, centré entre deux filets"), subtitle: optionalLine(240, "Sous-titre"), ...blockFields }).strict(),
  z
    .object({
      kind: z.literal("schedule"),
      title: optionalLine(120, "Titre du bloc"),
      rows: z
        .array(
          z
            .object({
              icon: z.enum(SITE_ICONS).optional().describe("Pictogramme de la ligne"),
              day: line(40, "Jour (texte libre)"),
              title: line(120, "Nom du rendez-vous"),
              time: line(40, "Horaire, affiché en pastille (texte libre)"),
              description: optionalLine(200, "Précision"),
              link: target.optional().describe("Destination de la ligne"),
            })
            .strict()
        )
        .min(1)
        .max(SITE_LIMITS.listItems)
        .describe("Rendez-vous habituels : contenu éditorial, ni calendrier ni calcul de date"),
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("links"),
      title: optionalLine(120, "Titre du bloc"),
      items: z
        .array(
          z
            .object({
              icon: z.enum(SITE_ICONS).optional().describe("Pictogramme (ou network, pas les deux)"),
              network: z.enum(SOCIAL_NETWORKS).optional().describe("Réseau ou ressource, avec son pictogramme (ou icon, pas les deux)"),
              label: line(60, "Libellé de la tuile"),
              description: optionalLine(120, "Précision sous le libellé"),
              target: target.describe("Destination de la tuile"),
            })
            .strict()
            .refine((t) => !(t.icon && t.network), { message: "Choisissez un pictogramme (icon) ou un réseau (network), pas les deux", path: ["network"] })
        )
        .min(1)
        .max(SITE_LIMITS.listItems)
        .describe("Tuiles cliquables"),
      ...blockFields,
    })
    .strict(),
] as const;
};

/** Adresse publique d'une chaîne WhatsApp ; une invitation de groupe (chat.whatsapp.com) est refusée. */
export const CHANNEL_URL = /^https:\/\/whatsapp\.com\/channel\/[A-Za-z0-9_-]+\/?$/;
/** Bloc « Chaîne WhatsApp » (portail). Sans adresse, il n'est pas rendu au public. */
export const channelBlockSchema = z
  .object({
    kind: z.literal("channel"),
    title: line(120, "Titre du bloc"),
    text: optionalLine(300, "Texte sous le titre"),
    label: line(40, "Texte du bouton"),
    url: z.string().trim().max(200).regex(CHANNEL_URL, "Adresse d'une chaîne seulement : https://whatsapp.com/channel/… (jamais un lien de groupe)").optional(),
    ...blockFields,
  })
  .strict();

/** Blocs propres au guide (spec 094) : refusés par le site d'événement et par le portail. */
export const guideBlockOptions = [
  z
    .object({
      kind: z.literal("checklist"),
      title: optionalLine(120, "Titre de la liste"),
      items: z.array(line(200)).min(1).max(30).describe("Cases à cocher ; rien n'est enregistré"),
      ...blockFields,
    })
    .strict(),
  z.object({ kind: z.literal("verse"), text: z.string().trim().min(1).max(1000).describe("Texte du verset"), reference: line(80, "Référence (Jean 3:16)"), ...blockFields }).strict(),
  z
    .object({
      kind: z.literal("snippet"),
      title: line(120, "Nom du message"),
      text: z.string().trim().min(1).max(2000).describe("Message à copier (WhatsApp, relance), texte simple"),
      ...blockFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal("document"),
      assetId,
      title: line(120, "Titre du document"),
      description: optionalLine(200, "Précision sous le titre"),
      ...blockFields,
    })
    .strict(),
] as const;

/** Blocs d'un site d'événement : ni chaîne WhatsApp ni démarche. */
export const blockSchema = z.discriminatedUnion("kind", blockOptions(eventTargetSchema));
/** Union de tous les blocs du moteur : type du rendu et de l'éditeur. */
const engineBlockSchema = z.discriminatedUnion("kind", [...blockOptions(buttonTargetSchema), channelBlockSchema, ...guideBlockOptions]);
export const buttonSchema = buttonOf(buttonTargetSchema);
export type SiteButton = z.infer<typeof buttonSchema>;
export type SiteBlock = z.infer<typeof engineBlockSchema>;
export type SiteBlockKind = SiteBlock["kind"];

// ─── Sections, pages, thème, document ────────────────────────────────────────

const sectionOf = <B extends z.ZodType>(block: B) => z
  .object({
    background: backgroundSchema.default(NONE).describe("Fond de la bande"),
    /** Couleur du texte posé sur ce fond (contrôle de lisibilité). */
    textColor: palette.default("text").describe("Couleur du texte posé sur ce fond (contrôle de lisibilité)"),
    blocks: z.array(block).max(SITE_LIMITS.blocks),
    hidden: z.boolean().optional().describe("Bande masquée : non affichée au public"),
    columns: z.union([z.literal(1), z.literal(2)]).optional().describe("2 : deux colonnes sur grand écran, réparties par `column` de chaque bloc ; 1 ou absent : une colonne"),
    width: z.enum(SECTION_WIDTHS).optional().describe("normal (défaut) ou wide : bande plus large sur grand écran"),
    ...anchorField,
  })
  .strict();
export const sectionSchema = sectionOf(blockSchema);
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- sert au type ci-dessous
const engineSectionSchema = sectionOf(engineBlockSchema);
export type SiteSection = z.infer<typeof engineSectionSchema>;

export const PAGE_KINDS = ["content", "tickets", "menus", "practical"] as const;
export const PAGE_KIND_LABEL: Record<(typeof PAGE_KINDS)[number], string> = {
  content: "Page composée",
  tickets: "Billetterie (automatique)",
  menus: "Menus (automatique)",
  practical: "Infos pratiques (automatique)",
};

const pageOf = <B extends z.ZodType, K extends z.ZodType>(block: B, kind: K, extra: z.ZodRawShape = {}) =>
  z
    .object({
      title: line(60, "Titre de la page"),
      slug: pageSlug.describe("Adresse de la page (minuscules, chiffres, tirets), unique"),
      inMenu: z.boolean().default(true).describe("Page présente dans le menu"),
      kind,
      sections: z.array(sectionOf(block)).max(SITE_LIMITS.sections).default([]),
      ...extra,
    })
    .strict();
const anyPageKind = z.enum(PAGE_KINDS).describe("content : page composée de bandes et blocs ; tickets, menus, practical : pages automatiques");
export const pageSchema = pageOf(blockSchema, anyPageKind);
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- sert au type ci-dessous
const enginePageSchema = pageOf(engineBlockSchema, anyPageKind);
/** `parent` et `hidden` : chapitres du guide seulement (son schéma les déclare). */
export type SitePage = z.infer<typeof enginePageSchema> & { parent?: string; hidden?: boolean };

/** Partie de l'image d'en-tête gardée visible quand elle est recadrée (bandeau, grands écrans). */
export const HEADER_POSITIONS = ["top", "center", "bottom"] as const;
export const HEADER_POSITION_LABEL: Record<(typeof HEADER_POSITIONS)[number], string> = { top: "Haut", center: "Centre", bottom: "Bas" };
/** Affichage de l'image d'en-tête : bandeau de hauteur plafonnée (recadré) ou image entière. */
export const HEADER_FITS = ["band", "full"] as const;
export const HEADER_FIT_LABEL: Record<(typeof HEADER_FITS)[number], string> = { band: "Bandeau (hauteur limitée)", full: "Image entière" };

/** Bouton d'inscription de l'en-tête d'un site d'événement : libellé par défaut et longueur maximale. */
export const DEFAULT_BOOKING_LABEL = "S'inscrire";
export const BOOKING_LABEL_MAX = 30;

export const themeSchema = z
  .object({
    colors: z.object(Object.fromEntries(PALETTE_KEYS.map((k) => [k, hex])) as Record<PaletteKey, typeof hex>).strict(),
    fonts: z.object({ heading: z.enum(SITE_FONTS).describe("Police des titres"), body: z.enum(SITE_FONTS).describe("Police du texte") }).strict(),
    logoAssetId: assetId.optional().describe("Logo (image du site)"),
    headerAssetId: assetId.optional().describe("Image d'en-tête (image du site)"),
    headerFit: z
      .enum(HEADER_FITS)
      .optional()
      .describe("Affichage de l'en-tête : band (défaut) = hauteur limitée, recadrée sur grand écran ; full = image entière, jamais recadrée"),
    headerPosition: z
      .enum(HEADER_POSITIONS)
      .optional()
      .describe("Partie de l'en-tête gardée visible quand il est recadré (bandeau) : top, center (défaut) ou bottom"),
    background: backgroundSchema.default(NONE).describe("Fond de page"),
    animations: z.boolean().optional().describe("Apparition légère des bandes (coupée si la personne demande moins d'animations)"),
    bookingLabel: line(BOOKING_LABEL_MAX)
      .optional()
      .describe(`Sites d'événement : texte du bouton d'inscription de l'en-tête (défaut « ${DEFAULT_BOOKING_LABEL} »)`),
  })
  .strict();
export type SiteTheme = z.infer<typeof themeSchema>;

/** Liens d'un arbre de texte. */
function linksOf(nodes: RichNode[]): string[] {
  const inl = nodes.flatMap((n) => ("children" in n ? n.children : n.items.flat()));
  return inl.flatMap((i) => (i.href ? [i.href] : []));
}

/**
 * Document complet. La première page est l'accueil (servie à la racine du site). Contrôles
 * transverses : adresses de page uniques, liens et boutons vers des pages qui existent.
 */
function checkDocument(doc: SiteDocument, ctx: z.RefinementCtx) {
    const slugs = doc.pages.map((p) => p.slug);
    slugs.forEach((slug, i) => {
      if (slugs.indexOf(slug) !== i) ctx.addIssue({ code: "custom", path: ["pages", i, "slug"], message: `Adresse de page en double : « ${slug} »` });
    });
    const known = new Set(slugs);
    doc.pages.forEach((page, p) => {
      const anchors = new Set<string>();
      const buttons: { target: ButtonTarget; path: (string | number)[] }[] = [];
      const declare = (anchor: string | undefined, path: (string | number)[]) => {
        if (!anchor) return;
        if (anchors.has(anchor)) ctx.addIssue({ code: "custom", path: [...path, "anchor"], message: `Ancre en double sur la page « ${page.slug} » : « ${anchor} »` });
        anchors.add(anchor);
      };
      page.sections.forEach((section, s) => {
        declare(section.anchor, ["pages", p, "sections", s]);
        section.blocks.forEach((block, b) => {
          const path = ["pages", p, "sections", s, "blocks", b];
          declare(block.anchor, path);
          if (block.kind === "button") buttons.push({ target: block.target, path: [...path, "target"] });
          if (block.kind === "cards") block.cards.forEach((card, i) => card.link && buttons.push({ target: card.link, path: [...path, "cards", i, "link"] }));
          if (block.kind === "schedule") block.rows.forEach((row, i) => row.link && buttons.push({ target: row.link, path: [...path, "rows", i, "link"] }));
          if (block.kind === "links") block.items.forEach((item, i) => buttons.push({ target: item.target, path: [...path, "items", i, "target"] }));
          if (block.kind === "hero" && block.highlight && !block.title.includes(block.highlight)) ctx.addIssue({ code: "custom", path: [...path, "highlight"], message: `La mise en évidence « ${block.highlight} » doit reprendre une portion exacte du titre` });
          if ((block.kind === "hero" || block.kind === "banner") && block.button) buttons.push({ target: block.button.target, path: [...path, "button", "target"] });
          if (block.kind === "hero" && block.secondButton) buttons.push({ target: block.secondButton.target, path: [...path, "secondButton", "target"] });
          if (block.kind === "richText") {
            for (const h of linksOf(block.content).filter((h) => h.startsWith("page:"))) if (!known.has(h.slice(5))) ctx.addIssue({ code: "custom", path, message: `Lien vers une page qui n'existe pas : « ${h.slice(5)} »` });
          }
        });
      });
      for (const { target, path } of buttons) {
        if ("page" in target && !known.has(target.page)) ctx.addIssue({ code: "custom", path, message: `Lien vers une page qui n'existe pas : « ${target.page} »` });
        if ("anchor" in target && !anchors.has(target.anchor)) ctx.addIssue({ code: "custom", path, message: `Ancre introuvable sur cette page : « ${target.anchor} » (ancres existantes : ${[...anchors].join(", ") || "aucune"})` });
      }
    });
}

/** Document d'un usage : ses blocs et ses types de page, avec les contrôles transverses du moteur. */
export const documentSchemaOf = <B extends z.ZodType, K extends z.ZodType>(block: B, kind: K, options: { maxPages?: number; pageFields?: z.ZodRawShape } = {}) =>
  z
    .object({
      theme: themeSchema,
      pages: z.array(pageOf(block, kind, options.pageFields)).min(1).max(options.maxPages ?? SITE_LIMITS.pages),
    })
    .strict()
    .superRefine((doc, ctx) => checkDocument(doc as unknown as SiteDocument, ctx));

/** Document d'un site d'événement. */
export const siteDocumentSchema = documentSchemaOf(blockSchema, anyPageKind);
/** Document du moteur (tous usages). */
export type SiteDocument = {
  theme: SiteTheme;
  pages: SitePage[];
};

/** Boutons d'un bloc, avec le fond sur lequel leur texte est posé. */
function buttonsOf(block: SiteBlock, sectionBg: SiteBackground): { label: string; style: (typeof BUTTON_STYLES)[number]; on: SiteBackground }[] {
  if (block.kind === "button") return [{ label: block.label, style: block.style ?? "filled", on: sectionBg }];
  if (block.kind === "hero") return [block.button, block.secondButton].flatMap((b) => (b ? [{ label: b.label, style: b.style ?? "filled", on: block.background ?? sectionBg }] : []));
  if (block.kind === "banner" && block.button) return [{ label: block.button.label, style: block.button.style ?? "filled", on: block.background }];
  return [];
}

export interface TextOnBackground {
  where: string;
  background: SiteBackground;
  /** Clé de palette, ou `auto` : noir ou blanc choisi sur la couleur du fond (carte « image pleine »). */
  text: PaletteKey | "auto";
  /** Texte de grande taille : seuil WCAG abaissé. */
  large?: boolean;
}

/** Fonds du document, avec leur emplacement et la couleur de texte posée dessus. */
export function backgroundsOf(doc: SiteDocument): TextOnBackground[] {
  const out: TextOnBackground[] = [{ where: "Fond de page", background: doc.theme.background, text: "text" }];
  for (const page of doc.pages) {
    page.sections.forEach((section, i) => {
      out.push({ where: `${page.title} › bande ${i + 1}`, background: section.background, text: section.textColor });
      // Un bloc sans fond (`none` compris) est posé sur celui de la bande.
      const under = (b: SiteBackground | undefined) => (b && b.kind !== "none" ? b : section.background);
      section.blocks.forEach((block) => {
        if (block.kind === "hero" && block.background) out.push({ where: `${page.title} › bandeau « ${block.title} »`, background: under(block.background), text: section.textColor });
        // Bouton « contour » ou « discret » : son texte est la couleur principale, posée sur le fond du bloc.
        for (const b of buttonsOf(block, section.background)) {
          if (b.style === "outline" || b.style === "subtle") out.push({ where: `${page.title} › bouton « ${b.label} »`, background: b.on, text: "primary" });
        }
        if (block.kind === "banner") out.push({ where: `${page.title} › bannière « ${block.title} »`, background: under(block.background), text: block.textColor ?? section.textColor });
        if (block.kind === "hero" && block.highlight) out.push({ where: `${page.title} › mise en évidence « ${block.highlight} »`, background: under(block.background), text: "accent", large: true });
        if (block.kind === "cards" && block.variant === "elevated") out.push({ where: `${page.title} › cartes en relief`, background: { kind: "color", color: "background" }, text: "text" });
        if (block.kind === "cards" && block.variant === "cover") {
          const veil = block.veil ?? COVER_VEIL_DEFAULT;
          for (const card of block.cards) {
            const background: SiteBackground = card.image ? { kind: "image", assetId: card.image.assetId, veil, opacity: COVER_VEIL_OPACITY, fixed: false } : { kind: "color", color: veil };
            out.push({ where: `${page.title} › carte « ${card.title} »`, background, text: "auto" });
          }
        }
      });
    });
  }
  return out;
}

/** Emplacements où chaque image est utilisée : thème (logo, en-tête, fond), page › bande › bloc. */
export function assetUsagesOf(doc: SiteDocument): { assetId: string; where: string; pdf?: true }[] {
  const out: { assetId: string; where: string; pdf?: true }[] = [];
  const add = (assetId: string | undefined, where: string) => assetId && out.push({ assetId, where });
  const bg = (b: SiteBackground | undefined, where: string) => b?.kind === "image" && add(b.assetId, where);
  add(doc.theme.logoAssetId, "thème › logo");
  add(doc.theme.headerAssetId, "thème › en-tête");
  bg(doc.theme.background, "thème › fond de page");
  for (const page of doc.pages)
    page.sections.forEach((section, s) => {
      const band = `${page.title} › bande ${s + 1}`;
      bg(section.background, `${band} › fond`);
      section.blocks.forEach((block, b) => {
        const at = `${band} › bloc ${b + 1} (${block.kind})`;
        if (block.kind === "document") out.push({ assetId: block.assetId, where: at, pdf: true });
        if (block.kind === "image") add(block.image.assetId, at);
        if (block.kind === "gallery") block.images.forEach((i) => add(i.assetId, at));
        if (block.kind === "cards") block.cards.forEach((c) => add(c.image?.assetId, at));
        if (block.kind === "banner") bg(block.background, `${at} › fond`);
        if (block.kind === "hero") bg(block.background, `${at} › fond`);
      });
    });
  return out;
}

/** Copie du document dont chaque identifiant d'image est remplacé (duplication, import) ; un identifiant absent de la table est conservé. */
export function remapAssetIds(doc: SiteDocument, map: ReadonlyMap<string, string>): SiteDocument {
  const next = structuredClone(doc);
  const id = (value: string) => map.get(value) ?? value;
  const bg = (b: SiteBackground | undefined) => {
    if (b?.kind === "image") b.assetId = id(b.assetId);
  };
  if (next.theme.logoAssetId) next.theme.logoAssetId = id(next.theme.logoAssetId);
  if (next.theme.headerAssetId) next.theme.headerAssetId = id(next.theme.headerAssetId);
  bg(next.theme.background);
  for (const page of next.pages)
    for (const section of page.sections) {
      bg(section.background);
      for (const block of section.blocks) {
        if (block.kind === "document") block.assetId = id(block.assetId);
        if (block.kind === "image") block.image.assetId = id(block.image.assetId);
        if (block.kind === "gallery") block.images.forEach((i) => void (i.assetId = id(i.assetId)));
        if (block.kind === "cards") block.cards.forEach((c) => c.image && void (c.image.assetId = id(c.image.assetId)));
        if (block.kind === "banner" || block.kind === "hero") bg(block.background);
      }
    }
  return next;
}

/** Images référencées par le document (thème, fonds, blocs). */
export function assetIdsOf(doc: SiteDocument): Set<string> {
  return new Set(assetUsagesOf(doc).map((u) => u.assetId));
}

/** Document de départ d'un nouveau site : thème sobre lisible, accueil avec bandeau, page Billetterie. */
export function defaultSiteDocument(title: string): SiteDocument {
  return siteDocumentSchema.parse({
    theme: {
      colors: { primary: "#5e17eb", secondary: "#1f2937", accent: "#b8860b", background: "#ffffff", text: "#1f2937" },
      fonts: { heading: "montserrat", body: "sourceSans" },
      background: { kind: "none" },
    },
    pages: [
      { title: "Accueil", slug: "accueil", kind: "content", sections: [{ blocks: [{ kind: "hero", title: title.slice(0, 120) }] }] },
      { title: "Billetterie", slug: "billetterie", kind: "tickets" },
    ],
  });
}

// ─── Démarches et contenu visible ────────────────────────────────────────────

/** Adresses des démarches disponibles, calculées par le serveur ; `null` ou absent : indisponible. */
export interface JourneyLinks {
  family: string | null;
  families: string | null;
  appointment: string | null;
  serving: string | null;
  /** Formulaires ouverts au public, par adresse. */
  forms: Record<string, string>;
}

/** Adresse d'une démarche, ou `null` si elle est indisponible. */
export function journeyHref(links: JourneyLinks | undefined, target: JourneyTarget): string | null {
  if (!links) return null;
  if (typeof target.journey !== "string") return Object.hasOwn(links.forms, target.journey.form) ? links.forms[target.journey.form] : null;
  const href = links[target.journey];
  return href && target.intention ? `${href}?intention=${target.intention}` : href;
}

/** Boutons, cartes et tuiles d'un bloc retirés quand leur destination manque ; `null` : bloc non affiché. */
function visibleBlock(block: SiteBlock, ok: (t: ButtonTarget | undefined) => boolean): SiteBlock | null {
  if (block.hidden) return null;
  switch (block.kind) {
    case "channel":
      return block.url ? block : null;
    case "button":
      return ok(block.target) ? block : null;
    case "hero":
      return { ...block, button: ok(block.button?.target) ? block.button : undefined, secondButton: ok(block.secondButton?.target) ? block.secondButton : undefined };
    case "banner":
      return { ...block, button: ok(block.button?.target) ? block.button : undefined };
    case "cards": {
      const cards = block.cards.filter((c) => ok(c.link));
      // Carte retirée : pas de colonne vide sur grand écran.
      const columns = cards.length < block.cards.length && block.columns && block.columns > cards.length ? Math.max(2, cards.length) : block.columns;
      return cards.length || !block.cards.length ? { ...block, cards, ...(columns ? { columns } : {}) } : null;
    }
    case "links": {
      const items = block.items.filter((i) => ok(i.target));
      return items.length || !block.items.length ? { ...block, items } : null;
    }
    case "schedule":
      return { ...block, rows: block.rows.map((r) => (ok(r.link) ? r : { ...r, link: undefined })) };
    default:
      return block;
  }
}

/** Document sans ses bandes ni ses blocs masqués : ce qu'une image publiée peut encore montrer. */
export function withoutHidden(doc: SiteDocument): SiteDocument {
  return { ...doc, pages: doc.pages.map((page) => ({ ...page, sections: page.sections.filter((s) => !s.hidden).map((s) => ({ ...s, blocks: s.blocks.filter((b) => !b.hidden) })) })) };
}

/**
 * Ce que voit le public : sans bandes ni blocs masqués, sans chaîne WhatsApp sans adresse, sans les
 * démarches indisponibles ni les boutons vers une ancre absente du rendu. Une bande dont tous les
 * blocs sont ainsi retirés disparaît. Un bloc ou une bande simplement vide reste tel quel.
 */
export function visibleDocument(doc: SiteDocument, journeys?: JourneyLinks): SiteDocument {
  return { ...doc, pages: doc.pages.map((page) => visiblePage(page, journeys)) };
}

function visiblePage(page: SitePage, journeys?: JourneyLinks): SitePage {
  const anchorsOf = (sections: SiteSection[]) => new Set(sections.flatMap((s) => [s.anchor, ...s.blocks.map((b) => b.anchor)]).filter((a): a is string => !!a));
  let anchors = anchorsOf(page.sections);
  // Retirer un bouton peut retirer un bloc, donc une ancre visée par un autre : on repasse.
  for (;;) {
    const ok = (t: ButtonTarget | undefined) => !t || ("journey" in t ? journeyHref(journeys, t) !== null : !("anchor" in t) || anchors.has(t.anchor));
    const sections = page.sections.flatMap((section) => {
      if (section.hidden) return [];
      const blocks = section.blocks.flatMap((b) => visibleBlock(b, ok) ?? []);
      return blocks.length || !section.blocks.length ? [{ ...section, blocks }] : [];
    });
    const remaining = anchorsOf(sections);
    if (remaining.size === anchors.size) return { ...page, sections };
    anchors = remaining;
  }
}
