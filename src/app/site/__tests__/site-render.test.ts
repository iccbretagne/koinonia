/**
 * Tests — rendu du site d'événement (spec 084, lot 2) : chaque bloc sans HTML brut, pages
 * automatiques sans donnée personnelle, « Événement terminé », document « Dress code ».
 */
import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { assetIdsOf, assetUsagesOf, contrastIssues, siteDocumentSchema, defaultSiteDocument, SITE_ICONS, type PublicEvent, type SiteDocument } from "@/modules/ticketing/schemas";

vi.mock("@/components/site/fonts", () => ({ fontClasses: () => "", fontFamily: () => "sans-serif" }));
const { default: SiteRenderer } = await import("@/components/site/SiteRenderer");

const A = "a".repeat(25);
const B = "b".repeat(25);
const RAW = "<b>x</b>";

const EVENT = {
  id: "e1", churchSlug: "icc", churchName: "ICC", slug: "nuit", title: "Nuit", description: "Une belle nuit",
  location: "Rennes", hasPoster: false, startsAt: "2030-12-31T20:00:00.000Z", endsAt: "2031-01-01T06:00:00.000Z",
  registrationDeadline: null, status: "OPEN", open: true, closedReason: null, seatsRemaining: 10,
  tariffs: [{ ageGroup: "ADULT", price: 10 }], methods: ["WERO", "CASH"], allowUnaccompaniedMinors: false, optionPaymentDeadline: null,
  options: [
    { id: "o1", label: "Repas", description: "Dîner assis", type: "CHOICE", scope: "PARTICIPANT", price: 8, remaining: 5, refundable: true, refundDeadline: null, choiceGroup: null,
      variants: [
        { id: "v1", label: "Poulet", description: null, allergens: "gluten", remaining: 0 },
        { id: "v2", label: "Végétarien", description: "Curry", allergens: null, remaining: null },
      ] },
  ],
  questions: [],
  // Données qui ne doivent jamais sortir : absentes du type public, ajoutées pour vérifier le rendu.
  contactEmail: "secret@example.org", contactPhone: "06 11 22 33 44", attendees: ["Jeanne Dupont"],
} as unknown as PublicEvent;

function render(document: SiteDocument, pageSlug?: string, event: PublicEvent | null = EVENT, ended = false) {
  return renderToString(createElement(SiteRenderer, { document, event, title: "Nuit", churchSlug: "icc", eventSlug: "nuit", ended, pageSlug, assetUrl: (id: string, w?: number) => `/a/${id}${w ? `?w=${w}` : ""}`, pageHref: (s: string) => `/${s}` }));
}

const theme = defaultSiteDocument("Nuit").theme;
const img = { assetId: A, alt: RAW, caption: RAW };

function allBlocks(): SiteDocument {
  return siteDocumentSchema.parse({
    theme,
    pages: [
      {
        title: "Accueil", slug: "accueil", kind: "content",
        sections: [{
          blocks: [
            { kind: "hero", title: RAW, tagline: RAW, showCountdown: true },
            { kind: "richText", content: [{ type: "p", children: [{ text: RAW }] }, { type: "ul", items: [[{ text: RAW, href: "https://example.org" }]] }] },
            { kind: "image", image: img },
            { kind: "gallery", title: RAW, images: [img, { ...img, assetId: B }] },
            { kind: "palette", title: RAW, swatches: [{ label: RAW, color: "#112233" }] },
            { kind: "cards", cards: [{ title: RAW, icon: "shirt", items: [RAW] }] },
            { kind: "doDont", doTitle: RAW, doItems: [RAW], dontTitle: RAW, dontItems: [RAW] },
            { kind: "icons", title: RAW, items: SITE_ICONS.map((icon) => ({ icon, label: RAW })).slice(0, 12) },
            { kind: "faq", items: [{ question: RAW, answer: RAW }] },
            { kind: "button", label: RAW, target: { booking: true } },
            { kind: "banner", background: { kind: "gradient", stops: ["primary", "secondary"], direction: "diagonal" }, title: RAW },
            { kind: "separator", style: "goldDiamond" },
          ],
        }],
      },
    ],
  });
}

describe("rendu des blocs", () => {
  const html = render(allBlocks());

  it("n'insère jamais de HTML saisi : tout est échappé", () => {
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).not.toMatch(/<script/i);
  });

  it("galerie et images en chargement différé, pictogrammes en SVG", () => {
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("<svg");
    expect(html).toContain("/a/" + B);
  });

  it("applique la couleur de texte de la bande", () => {
    const doc = allBlocks();
    doc.pages[0].sections[0].textColor = "accent";
    expect(render(doc)).toContain("color:var(--site-accent)");
  });
});

describe("pages automatiques", () => {
  const doc = siteDocumentSchema.parse({
    theme,
    pages: [
      { title: "Accueil", slug: "accueil", kind: "content", sections: [] },
      { title: "Menus", slug: "menus", kind: "menus" },
      { title: "Infos", slug: "infos", kind: "practical" },
    ],
  });

  it("Menus : plats, allergènes et épuisé, sans coordonnées", () => {
    const html = render(doc, "menus");
    expect(html).toContain("Poulet");
    expect(html).toContain("épuisé");
    expect(html).toContain("gluten");
    expect(html).toContain("Curry");
  });

  it("Infos pratiques : dates, lieu, règles ; aucun email, téléphone ni nom d'inscrit", () => {
    const html = render(doc, "infos");
    expect(html).toContain("Rennes");
    expect(html).toContain("Mineurs");
    expect(html).toContain("Wero");
    for (const page of ["menus", "infos"]) {
      const out = render(doc, page);
      expect(out).not.toContain("secret@example.org");
      expect(out).not.toContain("06 11 22 33 44");
      expect(out).not.toContain("Jeanne Dupont");
    }
  });
});

describe("événement terminé", () => {
  it("n'affiche que « Événement terminé », sans menu ni données", () => {
    const html = render(allBlocks(), undefined, null, true);
    expect(html).toContain("Événement terminé");
    expect(html).not.toContain("Pages du site");
  });
});

describe("page « Dress code » de la Nuit de la traversée", () => {
  const dressCode = {
    theme: { ...theme, colors: { primary: "#6b1d2a", secondary: "#4b5320", accent: "#c9a227", background: "#faf6ee", text: "#2b1a12" } },
    pages: [
      { title: "Accueil", slug: "accueil", kind: "content", sections: [] },
      {
        title: "Dress code", slug: "dress-code", kind: "content",
        sections: [
          { background: { kind: "color", color: "primary" }, textColor: "background", blocks: [{ kind: "banner", background: { kind: "gradient", stops: ["primary", "secondary"], direction: "diagonal" }, title: "Dress code", tagline: "Élégance et sobriété" }] },
          { background: { kind: "none" }, textColor: "text", blocks: [
            { kind: "palette", title: "Notre palette", swatches: [{ label: "Bordeaux", color: "#6b1d2a" }, { label: "Olive", color: "#4b5320" }, { label: "Or", color: "#c9a227" }, { label: "Crème", color: "#faf6ee" }] },
            { kind: "cards", cards: [
              { title: "Elle", icon: "gem", items: ["Robe longue", "Accessoires dorés"] },
              { title: "Lui", icon: "shirt", items: ["Costume sombre", "Cravate ou nœud papillon"] },
              { title: "Enfants", icon: "baby", items: ["Tenue de fête"] },
            ] },
            { kind: "gallery", title: "Inspirations", images: [{ assetId: A, alt: "Inspiration 1" }, { assetId: B, alt: "Inspiration 2" }] },
            { kind: "doDont", doTitle: "À faire", doItems: ["Respecter la palette"], dontTitle: "À éviter", dontItems: ["Le blanc", "Les jeans"] },
          ] },
        ],
      },
    ],
  };

  it("est un document valide, lisible, et se rend", () => {
    const doc = siteDocumentSchema.parse(dressCode);
    expect(contrastIssues(doc)).toEqual([]);
    const html = render(doc, "dress-code");
    for (const text of ["Notre palette", "Bordeaux", "Elle", "Inspirations", "À éviter"]) expect(html).toContain(text);
  });

  // Rétrocompatibilité : les évolutions du schéma ne changent ni le document analysé ni son rendu.
  it("document existant : analyse et rendu inchangés d'une évolution à l'autre", () => {
    const doc = siteDocumentSchema.parse(dressCode);
    expect(JSON.stringify(doc)).toMatchSnapshot("document");
    expect(render(doc, "dress-code")).toMatchSnapshot("rendu");
  });
});

describe("images : variantes et fonds", () => {
  const doc0 = () => withBlocks([]);
  const withBlocks = (blocks: unknown[], section: Record<string, unknown> = {}) =>
    siteDocumentSchema.parse({ theme, pages: [{ title: "Accueil", slug: "accueil", kind: "content", sections: [{ blocks, ...section }] }] });

  it("une image porte un srcset des trois variantes, en chargement différé", () => {
    const html = render(withBlocks([{ kind: "image", image: { assetId: A, alt: "Salle" } }]));
    expect(html).toContain(`/a/${A}?w=640 640w, /a/${A}?w=1280 1280w, /a/${A}?w=2400 2400w`);
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("sizes=");
  });

  it("logo et en-tête : srcset, jamais différés ; en-tête par défaut en bandeau centré (inchangé)", () => {
    const doc = withBlocks([{ kind: "separator", style: "line" }]);
    doc.theme.logoAssetId = A;
    doc.theme.headerAssetId = B;
    const html = render(doc);
    const header = html.match(/<img[^>]*\/a\/b{25}[^>]*>/)![0];
    expect(header).toContain("max-h-80 w-full object-cover object-center");
    expect(header).not.toContain("lazy");
    expect(html.match(/<img[^>]*\/a\/a{25}[^>]*>/)![0]).not.toContain("lazy");
  });

  it("en-tête : partie gardée visible au choix, ou image entière jamais recadrée", () => {
    const header = (theme: Record<string, unknown>) => {
      const doc = withBlocks([{ kind: "separator", style: "line" }]);
      Object.assign(doc.theme, { headerAssetId: B, ...theme });
      return render(siteDocumentSchema.parse(doc)).match(/<img[^>]*\/a\/b{25}[^>]*>/)![0];
    };
    expect(header({ headerPosition: "top" })).toContain("max-h-80 w-full object-cover object-top");
    expect(header({ headerPosition: "bottom" })).toContain("object-cover object-bottom");
    const full = header({ headerFit: "full", headerPosition: "top" });
    expect(full).toContain("block h-auto w-full");
    expect(full).not.toContain("max-h-80");
    expect(full).not.toContain("object-cover");
    expect(siteDocumentSchema.safeParse({ ...doc0(), theme: { ...doc0().theme, headerFit: "zoom" } }).success).toBe(false);
  });

  it("fond image : <img> recadré (cover, centré) sous un voile, en chargement différé", () => {
    const html = render(withBlocks([{ kind: "separator", style: "line" }], { background: { kind: "image", assetId: A, veil: "background", opacity: 0.7, fixed: false } }));
    expect(html).toMatch(/<img[^>]*srcSet|<img[^>]*srcset/i);
    expect(html).toContain("size-full object-cover object-center");
    expect(html).toContain("opacity:0.7");
  });

  it("fond fixe : seulement à partir de 40 rem (défilant sur mobile)", () => {
    const html = render(withBlocks([{ kind: "separator", style: "line" }], { background: { kind: "image", assetId: A, veil: "background", opacity: 0.7, fixed: true } }));
    expect(html).toContain("bg-scroll @min-[40rem]:bg-fixed");
    expect(html).toContain("bg-cover bg-center");
  });

  it("hero avec fond : rendu sous voile, contraste vérifié sur ce fond", () => {
    const bg = { kind: "image", assetId: A, veil: "background", opacity: 0.8, fixed: false };
    const doc = withBlocks([{ kind: "hero", title: "Nuit", background: bg }]);
    expect(contrastIssues(doc)).toEqual([]);
    expect(render(doc)).toContain(`/a/${A}?w=1280`);
    const bad = withBlocks([{ kind: "hero", title: "Nuit", background: { kind: "color", color: "text" } }]);
    expect(contrastIssues(bad).some((i) => i.message.includes("bandeau"))).toBe(true);
  });

  it("l'image d'un fond de hero compte parmi les images du document", () => {
    const doc = withBlocks([{ kind: "hero", title: "Nuit", background: { kind: "image", assetId: A, veil: "background", opacity: 0.8, fixed: false } }]);
    expect([...assetIdsOf(doc)]).toEqual([A]);
    expect(assetUsagesOf(doc)[0].where).toBe("Accueil › bande 1 › bloc 1 (hero) › fond");
  });
});

describe("boutons, ancres et blocs enrichis", () => {
  const page = (blocks: unknown[], section: Record<string, unknown> = {}) =>
    siteDocumentSchema.parse({ theme, pages: [{ title: "Accueil", slug: "accueil", kind: "content", sections: [{ blocks, ...section }] }, { title: "Infos", slug: "infos", kind: "practical" }] });
  const btn = (target: unknown, style?: string) => ({ kind: "button", label: "Aller", target, ...(style ? { style } : {}) });

  it("lien externe : nouvel onglet, noopener noreferrer ; autres liens sans target", () => {
    const html = render(page([btn({ url: "https://exemple.org/x" }), btn({ mailto: "a@b.fr" }), btn({ tel: "+33 6 12 34 56 78" }), btn({ page: "infos" })]));
    expect(html).toMatch(/<a href="https:\/\/exemple.org\/x" target="_blank" rel="noopener noreferrer"/);
    expect(html).toContain('href="mailto:a@b.fr"');
    expect(html).toContain('href="tel:+33612345678"');
    expect(html).toContain('href="/infos"');
    expect(html.match(/target="_blank"/g)).toHaveLength(1);
  });

  it("ancres : id sur la bande et sur le bloc, lien #ancre", () => {
    const html = render(page([{ kind: "hero", title: "T", anchor: "haut" }, btn({ anchor: "haut" })], { anchor: "bande" }));
    expect(html).toMatch(/<section id="bande"/);
    expect(html).toMatch(/<div id="haut"/);
    expect(html).toContain('href="#haut"');
  });

  it("styles : plein (défaut), contour, discret", () => {
    const html = render(page([btn({ booking: true }), btn({ booking: true }, "outline"), btn({ booking: true }, "subtle")]));
    expect(html).toContain("background-color:var(--site-primary)");
    expect(html).toContain("border:2px solid var(--site-primary)");
    expect(html).toContain("underline-offset-4");
  });

  it("bandeau : bouton personnalisé à la place de l'inscription ; sinon comportement actuel", () => {
    const custom = render(page([{ kind: "hero", title: "T", button: { label: "Programme", target: { url: "https://exemple.org/p" } } }]));
    expect(custom).toContain("Programme");
    expect(custom).not.toContain("inscris");
    const legacy = render(page([{ kind: "hero", title: "T", buttonLabel: "Je réserve" }]));
    expect(legacy).toContain("Je réserve");
    expect(legacy).toContain('href="/inscription/icc/nuit" class="inline-block rounded-full');
  });

  it("bannière : ligne secondaire et bouton", () => {
    const html = render(page([{ kind: "banner", background: { kind: "color", color: "primary" }, title: "T", secondary: "Ligne 2", button: { label: "Go", target: { mailto: "a@b.fr" } } }], { textColor: "background" }));
    expect(html).toContain("Ligne 2");
    expect(html).toContain('href="mailto:a@b.fr"');
  });

  it("cartes : titre, texte, colonnes ; pictogrammes : description ; questions : titre", () => {
    const html = render(page([
      { kind: "cards", title: "Tenues", columns: 3, cards: [{ title: "Elle", text: "Sobre", items: ["Robe"] }] },
      { kind: "icons", items: [{ icon: "star", label: "Parking", description: "Gratuit" }] },
      { kind: "faq", title: "Questions", items: [{ question: "Q", answer: "R" }] },
    ]));
    for (const text of ["Tenues", "Sobre", "grid-cols-3", "Gratuit", "Questions"]) expect(html).toContain(text);
    expect(render(page([{ kind: "cards", cards: [{ title: "A", items: ["x"] }] }]))).toContain("@min-[40rem]:grid-cols-2");
  });

  it("galerie ronde : vignettes arrondies ; grille par défaut", () => {
    const images = [{ assetId: A, alt: "Un" }, { assetId: B, alt: "Deux" }];
    expect(render(page([{ kind: "gallery", layout: "round", images }]))).toContain("rounded-full");
    const grid = render(page([{ kind: "gallery", images }])).split("<main")[1];
    expect(grid).not.toContain("rounded-full");
    expect(grid).toContain("aspect-square");
  });

  it("jamais de HTML saisi dans les libellés ni les textes", () => {
    const html = render(page([btn({ url: "https://exemple.org" }), { kind: "cards", cards: [{ title: RAW, text: RAW, items: [RAW] }] }, { kind: "icons", items: [{ icon: "star", label: RAW, description: RAW }] }]));
    expect(html).not.toContain("<b>x</b>");
  });
});

describe("variantes de mise en page (spec 094)", () => {
  const bg = { kind: "color", color: "secondary" };
  const doc = (sections: unknown[], extra: Record<string, unknown> = {}) =>
    siteDocumentSchema.parse({ theme: { ...theme, ...extra }, pages: [{ title: "Accueil", slug: "accueil", kind: "content", sections }] });
  const one = (block: unknown) => render(doc([{ blocks: [block] }]));

  it("bandeau aligné à gauche, portion mise en évidence, contenu au-dessus du fond", () => {
    const html = one({ kind: "hero", title: "Bienvenue dans la famille !", align: "left", highlight: "famille", background: bg });
    expect(html).toContain("text-left");
    expect(html).toMatch(/<span class="underline[^"]*" style="color:var\(--site-accent\)">famille<\/span>/);
    expect(html).toContain('<div class="relative space-y-4"><h1');
  });

  it("titre de section : un h2 entre deux filets décoratifs", () => {
    const html = one({ kind: "heading", title: "Découvrons-nous", subtitle: "Deux portes" });
    expect(html).toMatch(/<h2[^>]*>Découvrons-nous<\/h2>/);
    expect(html.match(/<span aria-hidden="true" class="h-px/g)).toHaveLength(2);
  });

  it("carte cliquable : un seul lien, nommé par le titre ; externe avec rel", () => {
    const html = one({ kind: "cards", variant: "cover", cards: [{ title: "Culte", items: [], image: { assetId: A, alt: "Salle" }, link: { url: "https://exemple.org" } }] });
    expect(html).toMatch(/<h3[^>]*><a href="https:\/\/exemple.org" target="_blank" rel="noopener noreferrer" class="no-underline after:absolute after:inset-0">Culte<\/a><\/h3>/);
    expect(html).toContain('alt="Salle"');
    expect(html).toContain("opacity:0.75");
  });

  it("carte vers une inscription fermée : pas de lien", () => {
    const d = doc([{ blocks: [{ kind: "cards", cards: [{ title: "S'inscrire", items: [], link: { booking: true } }] }] }]);
    expect(render(d, undefined, { ...EVENT, open: false } as PublicEvent)).not.toContain("after:absolute");
  });

  it("inscription fermée : carte, ligne et tuile le disent", () => {
    const booking = { booking: true };
    const d = doc([{ blocks: [
      { kind: "cards", cards: [{ title: "C", items: [], link: booking }] },
      { kind: "schedule", rows: [{ day: "Mardi", title: "L", time: "19 h", link: booking }] },
      { kind: "links", items: [{ label: "T", target: booking }] },
    ] }]);
    const html = render(d, undefined, { ...EVENT, open: false, closedReason: "Complet" } as PublicEvent);
    expect(html.match(/>Complet</g)).toHaveLength(3);
  });

  it("semaine : horaires en pastilles, lignes cliquables ; tuiles nommées par leur libellé", () => {
    const html = render(doc([{ blocks: [
      { kind: "schedule", rows: [{ day: "Mardi", title: "Prière", time: "19 h 30", link: { booking: true } }] },
      { kind: "links", items: [{ network: "youtube", label: "Notre chaîne", target: { url: "https://exemple.org" } }] },
    ] }]));
    expect(html).toContain("19 h 30");
    expect(html).toMatch(/<h3[^>]*><a href="\/inscription\/icc\/nuit"[^>]*>Prière<\/a><\/h3>/);
    expect(html).toMatch(/<a href="https:\/\/exemple.org"[^>]*>Notre chaîne<\/a>/);
  });

  it("deux colonnes : les blocs marqués se répartissent, les autres restent en pleine largeur", () => {
    const html = render(doc([{ columns: 2, width: "wide", blocks: [
      { kind: "heading", title: "Entête" },
      { kind: "heading", title: "Droite", column: "right" },
      { kind: "heading", title: "Gauche", column: "left" },
    ] }]));
    expect(html).toContain("max-w-6xl");
    expect(html).toContain("@min-[48rem]:grid-cols-2");
    expect(html.indexOf("Entête")).toBeLessThan(html.indexOf("Gauche"));
    expect(html.indexOf("Gauche")).toBeLessThan(html.indexOf("Droite"));
  });

  it("colonne sans effet sur une bande à une colonne", () => {
    expect(one({ kind: "heading", title: "T", column: "left" })).not.toContain("grid-cols-2");
  });

  it("bannière horizontale et bouton d'accent au texte lisible", () => {
    const html = one({ kind: "banner", background: bg, title: "Rejoignez-nous", layout: "horizontal", icon: "info", button: { label: "Aller", target: { booking: true }, style: "accent" } });
    expect(html).toContain("@min-[40rem]:flex-row");
    expect(html).toContain("background-color:var(--site-accent)");
  });

  it("couleur de texte propre à la bannière ; l'espacement ne touche pas les calques de fond", () => {
    expect(one({ kind: "banner", background: bg, title: "T", textColor: "background" })).toContain('style="color:var(--site-background)"');
    expect(one({ kind: "hero", title: "T", background: bg })).toContain("relative isolate overflow-hidden rounded-lg px-4 py-10 text-center");
    expect(one({ kind: "cards", variant: "cover", cards: [{ title: "A", items: [], image: { assetId: A, alt: "x" } }] })).not.toContain("justify-end space-y-2");
  });

  it("apparition des bandes : seulement si le thème la demande", () => {
    const sections = [{ blocks: [{ kind: "heading", title: "T" }] }];
    expect(render(doc(sections))).not.toContain("k-site-appear");
    expect(render(doc(sections, { animations: true }))).toContain("k-site-appear");
  });
});

describe("bouton d'inscription de l'en-tête", () => {
  const site = (pages: Record<string, unknown>[], extraTheme: Record<string, unknown> = {}) =>
    siteDocumentSchema.parse({ theme: { ...theme, ...extraTheme }, pages });
  const accueil = { title: "Accueil", slug: "accueil", kind: "content", sections: [] };
  const billetterie = { title: "Billetterie", slug: "billetterie", kind: "tickets" };
  const headerOf = (html: string) => html.match(/<header[\s\S]*?<\/header>/)![0];
  const button = (html: string) => headerOf(html).match(/<a[^>]*data-site-booking="[^"]*"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? null;

  it("inscriptions ouvertes : bouton « S'inscrire », pictogramme billet, couleur d'accent, même adresse qu'avant", () => {
    const b = button(render(site([accueil, billetterie])))!;
    expect(b).toContain('href="/inscription/icc/nuit"');
    expect(b).toContain('data-site-booking="open"');
    expect(b).toContain("lucide-ticket");
    expect(b).toContain("background-color:var(--site-accent)");
    expect(b).toContain("S&#x27;inscrire");
    expect(headerOf(render(site([accueil, billetterie])))).not.toContain("lucide-user-round");
  });

  it("libellé personnalisé par le thème", () => {
    expect(button(render(site([accueil], { bookingLabel: "Réserver ma place" })))).toContain("Réserver ma place");
  });

  it("hors du menu : visible sans menu (mobile fermé) et quand la page Billetterie est retirée du menu", () => {
    const html = render(site([accueil, { ...billetterie, inMenu: false }]));
    const header = headerOf(html);
    expect(button(html)).toContain('data-site-booking="open"');
    expect(header.indexOf("data-site-booking")).toBeLessThan(header.indexOf("<nav") === -1 ? Infinity : header.indexOf("<nav"));
    // La page masquée du menu reste servie à son adresse.
    expect(header).not.toContain('href="/billetterie"');
    expect(render(site([accueil, { ...billetterie, inMenu: false }]), "billetterie")).toContain("Je m&#x27;inscris");
    // Une seule page, rien au menu : le bouton reste.
    expect(button(render(site([{ ...accueil, inMenu: false }])))).not.toBeNull();
  });

  it("inscriptions fermées : plus d'appel à s'inscrire, bouton contour « Ma réservation » vers la même page (retrouver sa réservation)", () => {
    const closed = { ...EVENT, open: false, closedReason: "L'événement est complet." } as PublicEvent;
    const b = button(render(site([accueil, billetterie]), undefined, closed))!;
    expect(b).toContain('data-site-booking="closed"');
    expect(b).toContain('href="/inscription/icc/nuit"');
    expect(b).toContain("Ma réservation");
    expect(b).not.toContain("--site-accent");
    expect(b).toContain("border:2px solid var(--site-primary)");
    expect(b).toContain("rounded-full");
    expect(b).not.toContain("inscrire");
  });

  it("événement terminé ou portail (sans événement) : aucun bouton", () => {
    expect(button(render(site([accueil, billetterie]), undefined, EVENT, true))).toBeNull();
    const portal = renderToString(createElement(SiteRenderer, { document: site([accueil]), title: "Portail", assetUrl: () => "", pageHref: (s: string) => `/${s}` }));
    expect(portal).not.toContain("data-site-booking");
  });

  it("libellé : 30 caractères au plus, jamais vide", () => {
    expect(siteDocumentSchema.safeParse({ theme: { ...theme, bookingLabel: "x".repeat(31) }, pages: [accueil] }).success).toBe(false);
    expect(siteDocumentSchema.safeParse({ theme: { ...theme, bookingLabel: "  " }, pages: [accueil] }).success).toBe(false);
    expect(siteDocumentSchema.safeParse({ theme, pages: [accueil] }).success).toBe(true);
  });
});
