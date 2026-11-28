/**
 * Tests — variantes de mise en page du moteur de pages (spec 094, PR 2) : schémas, liens internes,
 * images, lisibilité. Le rendu est couvert par `src/app/site/__tests__/site-render.test.ts`.
 */
import { describe, it, expect } from "vitest";
import {
  assetIdsOf,
  assetUsagesOf,
  blockSchema,
  contrastIssues,
  defaultSiteDocument,
  describeSite,
  remapAssetIds,
  siteDocumentSchema,
  type SiteDocument,
} from "../schemas";

const A = "a".repeat(25);
const B = "b".repeat(25);
const theme = defaultSiteDocument("N").theme;

const input = (blocks: unknown[], section: Record<string, unknown> = {}) => ({
  theme,
  pages: [{ title: "Accueil", slug: "accueil", kind: "content", sections: [{ blocks, ...section }] }],
});
const parse = (blocks: unknown[], section?: Record<string, unknown>) => siteDocumentSchema.safeParse(input(blocks, section));
const doc = (blocks: unknown[], section?: Record<string, unknown>): SiteDocument => siteDocumentSchema.parse(input(blocks, section));

const card = { title: "Culte", items: [] };
const row = { day: "Dimanche", title: "Culte", time: "10 h" };
const tile = { network: "youtube", label: "Chaîne", target: { url: "https://exemple.org" } };

describe("schémas des variantes", () => {
  it.each([
    { kind: "hero", title: "Bienvenue dans la famille !", align: "left", highlight: "famille" },
    { kind: "heading", title: "Découvrons-nous", subtitle: "Deux portes" },
    { kind: "cards", variant: "cover", veil: "primary", cards: [{ ...card, link: { url: "https://exemple.org" } }] },
    { kind: "cards", variant: "elevated", cards: [card] },
    { kind: "schedule", title: "La semaine", rows: [{ ...row, icon: "calendar", description: "Salle 1", link: { booking: true } }] },
    { kind: "links", items: [tile, { icon: "mail", label: "Écrire", target: { mailto: "a@exemple.org" } }] },
    { kind: "banner", background: { kind: "color", color: "primary" }, title: "T", layout: "horizontal", icon: "info" },
    { kind: "button", label: "Aller", target: { booking: true }, style: "accent" },
  ])("accepte $kind", (block) => {
    expect(parse([block], { columns: 2, width: "wide" }).success).toBe(true);
    expect(parse([{ ...block, column: "left" }]).success).toBe(true);
  });

  it.each([
    ["alignement inconnu", { kind: "hero", title: "T", align: "right" }],
    ["mise en évidence absente du titre", { kind: "hero", title: "Bienvenue", highlight: "famille" }],
    ["variante de carte inconnue", { kind: "cards", variant: "neon", cards: [card] }],
    ["voile hors palette", { kind: "cards", variant: "cover", veil: "#ff0000", cards: [card] }],
    ["lien de carte non https", { kind: "cards", cards: [{ ...card, link: { url: "javascript:alert(1)" } }] }],
    ["semaine vide", { kind: "schedule", rows: [] }],
    ["réseau inconnu", { kind: "links", items: [{ ...tile, network: "myspace" }] }],
    ["pictogramme et réseau à la fois", { kind: "links", items: [{ ...tile, icon: "mail" }] }],
    ["tuile sans destination", { kind: "links", items: [{ label: "x" }] }],
    ["style libre", { kind: "heading", title: "T", className: "x" }],
    ["colonne inconnue", { kind: "separator", style: "line", column: "middle" }],
  ])("refuse : %s", (_name, block) => expect(parse([block]).success).toBe(false));

  it("refuse une bande à trois colonnes ou une largeur libre", () => {
    expect(parse([], { columns: 3 }).success).toBe(false);
    expect(parse([], { width: "100vw" }).success).toBe(false);
  });

  it.each([
    ["carte", { kind: "cards", cards: [{ ...card, link: { page: "inconnue" } }] }],
    ["ligne de la semaine", { kind: "schedule", rows: [{ ...row, link: { anchor: "inconnue" } }] }],
    ["tuile", { kind: "links", items: [{ ...tile, target: { page: "inconnue" } }] }],
  ])("refuse un lien interne vers une page ou une ancre inconnue : %s", (_name, block) => {
    const r = parse([block]);
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].message).toContain("inconnue");
  });

  it("décrit les nouveaux blocs pour l'assistant", () => {
    const subjects = describeSite().map((d) => d.subject);
    expect(subjects).toEqual(expect.arrayContaining(["heading", "schedule", "links"]));
    for (const kind of ["heading", "schedule", "links"]) expect(blockSchema.options.some((o) => o.shape.kind.value === kind)).toBe(true);
  });
});

describe("images des variantes", () => {
  it("l'image d'une carte « image pleine » liée est comptée et remappée", () => {
    const d = doc([{ kind: "cards", variant: "cover", cards: [{ ...card, image: { assetId: A, alt: "x" }, link: { booking: true } }] }], { columns: 2 });
    expect(assetIdsOf(d)).toContain(A);
    expect(assetUsagesOf(d).some((u) => u.assetId === A)).toBe(true);
    const next = remapAssetIds(d, new Map([[A, B]]));
    expect([...assetIdsOf(next)]).toEqual([B]);
  });
});

describe("lisibilité des variantes", () => {
  const colors = { primary: "#5e17eb", secondary: "#1d1145", accent: "#ffeb05", background: "#ffffff", text: "#111111" };
  const issues = (block: unknown, section?: Record<string, unknown>) => {
    const d = doc([block], section);
    d.theme.colors = { ...colors };
    return contrastIssues(d).map((i) => i.message);
  };
  const violet = { background: { kind: "color", color: "secondary" }, textColor: "background" };

  it("accent jaune sur fond foncé : lisible ; sur blanc : signalé au seuil des grands titres", () => {
    expect(issues({ kind: "hero", title: "La famille", highlight: "famille" }, violet)).toEqual([]);
    const out = issues({ kind: "hero", title: "La famille", highlight: "famille" });
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("mise en évidence");
    expect(out[0]).toContain("3:1");
  });

  it("bloc sans fond (`none`) : comparé au fond de la bande, pas à la couleur de fond", () => {
    const none = { kind: "none" };
    expect(issues({ kind: "hero", title: "La famille", highlight: "famille", background: none }, violet)).toEqual([]);
    expect(issues({ kind: "banner", title: "T", background: none }, violet)).toEqual([]);
  });

  it("carte « image pleine » : voile foncé lisible, voile moyen signalé", () => {
    const block = { kind: "cards", variant: "cover", cards: [{ ...card, image: { assetId: A, alt: "x" } }] };
    expect(issues(block)).toEqual([]);
    const d = doc([block]);
    d.theme.colors = { ...colors, secondary: "#808080" };
    expect(contrastIssues(d).map((i) => i.where)).toEqual(["Accueil › carte « Culte »"]);
  });

  it("le bouton d'accent, plein, n'est pas traité comme un bouton contour", () => {
    expect(issues({ kind: "button", label: "Aller", target: { booking: true }, style: "accent" })).toEqual([]);
  });
});
