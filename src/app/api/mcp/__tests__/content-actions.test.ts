/**
 * Tests — portail d'accueil et guide du conseiller par l'assistant IA (spec 094, T20 à T22) :
 * matrice droits × outils, aperçu sans écriture, jeton à usage unique, empreinte limitée à la
 * portion touchée, autre église refusée, droits revérifiés à la confirmation, saisies partielles
 * passées par le schéma de l'outil, fichiers, textes de la base traités comme des données.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { viewerFor } from "../../assistant/__tests__/viewers";
import type { SiteDocument } from "@/lib/site-engine/site-schemas";

let stored: Record<string, unknown> = {};
let lastToken = "";
let tokens = 0;
const mcp = {
  createConfirmation: vi.fn(async (_g: string, _a: string, payload: unknown) => {
    lastToken = `kmx_token_${++tokens}`;
    stored[lastToken] = payload;
    return { token: lastToken, expiresAt: new Date("2099-01-01T00:05:00Z") };
  }),
  consumeConfirmation: vi.fn(async (_g: string, _a: string, token: string) => {
    const payload = stored[token] ?? null;
    delete stored[token];
    return payload;
  }),
  publicOrigin: () => "https://koinonia.test",
};
vi.mock("@/modules/mcp", () => mcp);
vi.mock("@/lib/auth", () => ({ requireAuth: vi.fn() }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn(), withAuditContext: async (_e: unknown, fn: () => Promise<unknown>) => fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { church: { findUnique: vi.fn(async () => ({ slug: "demo" })) } } }));
vi.mock("@/app/bienvenue/_journeys", () => ({ portalJourneys: async () => ({ journeys: { family: null, families: null, appointment: null, serving: null, forms: {} }, forms: [] }) }));

const fetchImage = vi.fn(async (_url: string) => Buffer.from("png"));
const fetchPdf = vi.fn(async (_url: string) => Buffer.from("%PDF-1.7"));
vi.mock("@/lib/safe-fetch", () => ({ safeFetchImage: (u: string) => fetchImage(u), safeFetchPdf: (u: string) => fetchPdf(u) }));

let portalAccess = { edit: true, publish: true };
let guideAccess = { read: true, edit: true };
vi.mock("@/modules/portal/auth", () => ({ getPortalAccess: vi.fn(async () => portalAccess) }));
vi.mock("@/modules/integration/auth", () => ({ getGuideAccess: vi.fn(async () => guideAccess) }));

const { defaultPortalDocument } = await import("@/modules/portal/schemas");
const { defaultGuideDocument } = await import("@/modules/integration/schemas");

let portalDraft: SiteDocument;
let guideDraft: SiteDocument;
let version = 0;
let published = false;
let liveDocument: SiteDocument | null = null;
let assets: { id: string; kind: "image" | "pdf"; name: string; alt: string; width: number; height: number; bytes: number; usedIn: { draft: string[]; published: string[] } }[] = [];
let pending = 0;
let assetState: { pending: boolean } | null = { pending: true };

const view = (draft: SiteDocument) => ({
  id: "p1",
  slug: "demo",
  draft,
  published,
  publishedAt: null,
  publishedBy: "Nom Confidentiel",
  unpublishedChanges: published,
  issues: [],
  updatedAt: `2099-01-01T00:00:0${version}.000Z`,
});

const portal = {
  getPortal: vi.fn(async () => view(portalDraft)),
  publishedPortalDocument: vi.fn(async () => liveDocument),
  saveDraft: vi.fn(async (_c: string, _u: string, doc: SiteDocument) => {
    portalDraft = doc;
    version++;
  }),
  publish: vi.fn(async () => undefined),
  unpublish: vi.fn(async () => undefined),
  listAssets: vi.fn(async () => assets),
  stageAsset: vi.fn(async (_c: string, _b: Buffer, meta: { alt: string; name?: string }) => ({ id: "asset-new", name: meta.name ?? "", alt: meta.alt, width: 1280, height: 720, bytes: 2048 })),
  confirmAsset: vi.fn(async () => undefined),
  assetState: vi.fn(async () => assetState),
  pendingAssetCount: vi.fn(async () => pending),
  MAX_PENDING_ASSETS: 10,
  deleteAsset: vi.fn(async () => undefined),
};
vi.mock("@/modules/portal", () => portal);

const integration = {
  getGuideDraft: vi.fn(async () => view(guideDraft)),
  publishedGuideDocument: vi.fn(async () => liveDocument),
  saveGuideDraft: vi.fn(async (_c: string, _u: string, doc: SiteDocument) => {
    guideDraft = doc;
    version++;
  }),
  publishGuide: vi.fn(async () => undefined),
  unpublishGuide: vi.fn(async () => undefined),
  listGuideAssets: vi.fn(async () => assets),
  stageGuideAsset: vi.fn(async (_c: string, _u: string, _b: Buffer, meta: { kind: string; alt: string; name?: string }) => ({ id: "asset-new", name: meta.name ?? "", alt: meta.alt, width: 0, height: 0, bytes: 2048 })),
  confirmGuideAsset: vi.fn(async () => undefined),
  guideAssetState: vi.fn(async () => assetState),
  pendingGuideAssetCount: vi.fn(async () => pending),
  MAX_PENDING_GUIDE_ASSETS: 10,
  deleteGuideAsset: vi.fn(async () => undefined),
};
vi.mock("@/modules/integration", () => integration);

const { PORTAL_ACTIONS } = await import("../_actions/portal");
const { GUIDE_ACTIONS } = await import("../_actions/guide");
const { actionsFor } = await import("../_actions");
const { ACTION_LABELS } = await import("../_actions/labels");

const ALL = [...PORTAL_ACTIONS, ...GUIDE_ACTIONS];
const A = (name: string) => ALL.find((a) => a.name === name)!;
const EDITOR = viewerFor("STAR", { predicates: ["portalEditor", "portalPublisher", "guideEditor", "guideReader"] });
const ctx = { session: { user: { id: "user-1" } } as never, churchId: "church-1", viewer: EDITOR, grantId: "g1" };

/** Comme le serveur MCP : l'entrée passe d'abord par le schéma de l'outil. */
const call = (name: string, input: unknown = {}, context = ctx) => {
  const def = A(name);
  return def.run((def.input as { parse: (v: unknown) => unknown }).parse(input) as never, context);
};
const preview = (action: string, input: unknown) => call(`${action}_preview`, input);
const confirm = (action: string, token = lastToken, context = ctx) => call(`${action}_confirm`, { confirmation: token }, context);

const heading = (title: string) => ({ kind: "heading", title });
const page = (doc: SiteDocument, slug: string) => doc.pages.find((p) => p.slug === slug)!;
const writes = () => [portal.saveDraft, portal.publish, portal.unpublish, portal.confirmAsset, portal.deleteAsset, integration.saveGuideDraft, integration.publishGuide, integration.unpublishGuide, integration.confirmGuideAsset, integration.deleteGuideAsset];
const expectNoWrite = () => writes().forEach((w) => expect(w).not.toHaveBeenCalled());

beforeEach(() => {
  vi.clearAllMocks();
  stored = {};
  lastToken = "";
  portalAccess = { edit: true, publish: true };
  guideAccess = { read: true, edit: true };
  portalDraft = defaultPortalDocument("Église de démonstration") as unknown as SiteDocument;
  guideDraft = defaultGuideDocument();
  version = 0;
  published = false;
  liveDocument = null;
  assets = [];
  pending = 0;
  assetState = { pending: true };
});

describe("droits et outils", () => {
  const names = (viewer: ReturnType<typeof viewerFor>) => ALL.filter((a) => a.available(viewer)).map((a) => a.name);

  it("sans droit, ou lecteur du guide seul : aucun outil", () => {
    expect(names(viewerFor("STAR"))).toEqual([]);
    expect(names(viewerFor("STAR", { predicates: ["guideReader"] }))).toEqual([]);
  });

  it("préparation du portail sans publication ; publication avec le droit", () => {
    const editor = names(viewerFor("STAR", { predicates: ["portalEditor"] }));
    expect(editor).toContain("edit_portal_block_preview");
    expect(editor.filter((n) => n.startsWith("publish_") || n.includes("guide"))).toEqual([]);
    expect(names(viewerFor("STAR", { predicates: ["portalEditor", "portalPublisher"] }))).toHaveLength(PORTAL_ACTIONS.length);
  });

  it("rédacteur du guide : outils du guide seulement, sans thème", () => {
    const found = names(viewerFor("STAR", { predicates: ["guideEditor"] }));
    expect(found).toEqual(GUIDE_ACTIONS.map((a) => a.name));
    expect(found.some((n) => n.includes("theme"))).toBe(false);
  });

  it("module désactivé : aucun outil", () => {
    expect(names(viewerFor("STAR", { predicates: ["portalEditor", "guideEditor"], modules: [] }))).toEqual([]);
  });

  it("connexion sans le droit d'écriture : aucun outil, lectures comprises", () => {
    const own = new Set(ALL.map((a) => a.name));
    expect(actionsFor(EDITOR, false).filter((a) => own.has(a.name))).toEqual([]);
    expect(actionsFor(EDITOR, true).filter((a) => own.has(a.name))).toHaveLength(ALL.length);
  });

  it("chaque action a son libellé, et aucune ne porte sur un dossier", () => {
    for (const a of ALL.filter((x) => x.kind !== "read")) expect(ACTION_LABELS[a.action], a.action).toBeTruthy();
    expect(ALL.filter((a) => /request|dossier|newcomer|family|privacy/.test(a.name))).toEqual([]);
  });

  it("droit revérifié à l'appel : lectures et aperçus refusés", async () => {
    portalAccess = { edit: false, publish: false };
    guideAccess = { read: true, edit: false };
    for (const name of ["integration_portal", "portal_assets", "integration_guide", "guide_assets", "describe_guide_blocks"]) {
      expect((await call(name)).structured.done, name).toBe(false);
    }
    expect((await preview("publish_guide", { op: "publish" })).structured.done).toBe(false);
    expect((await preview("edit_portal_page", { op: "create", page: { title: "X", slug: "x" } })).structured.done).toBe(false);
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("droit de publication exigé pour publier le portail", async () => {
    portalAccess = { edit: true, publish: false };
    expect((await preview("publish_portal", { op: "publish" })).structured.done).toBe(false);
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("droit retiré entre l'aperçu et la confirmation : rien n'est fait", async () => {
    await preview("publish_guide", { op: "publish" });
    guideAccess = { read: true, edit: false };
    expect((await confirm("publish_guide")).structured.done).toBe(false);
    expectNoWrite();
  });
});

describe("aperçu puis confirmation", () => {
  const rename = { op: "update", slug: "notre-mission", page: { title: "Mission" } };

  it("l'aperçu n'enregistre rien ; le jeton ne sert qu'une fois", async () => {
    const shown = await preview("edit_guide_page", rename);
    expect(shown.text).toContain("rien n'est encore enregistré");
    expectNoWrite();
    const token = lastToken;
    expect((await confirm("edit_guide_page", token)).structured.done).toBe(true);
    expect(page(guideDraft, "notre-mission").title).toBe("Mission");
    expect((await confirm("edit_guide_page", token)).structured.done).toBe(false);
    expect(integration.saveGuideDraft).toHaveBeenCalledTimes(1);
  });

  it("confirmation depuis une autre église : refusée", async () => {
    await preview("edit_guide_page", rename);
    expect((await confirm("edit_guide_page", lastToken, { ...ctx, churchId: "church-2" })).structured.done).toBe(false);
    expectNoWrite();
  });

  it("portion touchée modifiée entre-temps : refusée ; un autre chapitre modifié ne gêne pas", async () => {
    await preview("edit_guide_page", rename);
    page(guideDraft, "notre-mission").title = "Changé ailleurs";
    expect((await confirm("edit_guide_page")).text).toContain("ont changé");
    expectNoWrite();

    await preview("edit_guide_block", { op: "create", target: "block", page: "notre-mission", band: 0, blockData: heading("Ajout") });
    page(guideDraft, "accueillir-un-nouveau").sections[0].blocks.pop();
    expect((await confirm("edit_guide_block")).structured.done).toBe(true);
  });

  it("publication : version lue à l'aperçu transmise, brouillon modifié refusé", async () => {
    const shown = await preview("publish_guide", { op: "publish" });
    expect(shown.text).toContain("« Animer les rencontres » (« Faisons connaissance », « Grandissons ensemble »)");
    version++;
    expect((await confirm("publish_guide")).structured.done).toBe(false);
    expect(integration.publishGuide).not.toHaveBeenCalled();
    await preview("publish_guide", { op: "publish" });
    await confirm("publish_guide");
    expect(integration.publishGuide).toHaveBeenCalledWith("church-1", "user-1", `2099-01-01T00:00:0${version}.000Z`);
  });

  it("retrait refusé quand rien n'est publié", async () => {
    expect((await preview("publish_portal", { op: "unpublish" })).structured.done).toBe(false);
    published = true;
    await preview("publish_portal", { op: "unpublish" });
    await confirm("publish_portal");
    expect(portal.unpublish).toHaveBeenCalled();
  });

  it("refus du service à la confirmation : rien n'est fait, message rendu", async () => {
    const { ApiError } = await import("@/lib/errors");
    integration.saveGuideDraft.mockRejectedValueOnce(new ApiError(409, "Le guide a été modifié entre-temps."));
    await preview("edit_guide_page", rename);
    expect((await confirm("edit_guide_page")).text).toContain("Rien n'est fait");
  });
});

describe("opérations", () => {
  const apply = async (action: string, input: unknown) => {
    const shown = await preview(action, input);
    expect(shown.structured.confirmation, shown.text).toBeTruthy();
    expect((await confirm(action)).structured.done).toBe(true);
  };

  it("un seul champ fourni : les autres sont conservés", async () => {
    Object.assign(page(guideDraft, "faisons-connaissance"), { inMenu: false, hidden: true });
    await apply("edit_guide_page", { op: "update", slug: "faisons-connaissance", page: { title: "Se connaître" } });
    expect(page(guideDraft, "faisons-connaissance")).toMatchObject({ title: "Se connaître", inMenu: false, hidden: true, parent: "animer-les-rencontres" });
  });

  it("rattachement retiré par `parent: null` ; adresse changée : les sous-chapitres suivent", async () => {
    await apply("edit_guide_page", { op: "update", slug: "faisons-connaissance", page: { parent: null } });
    expect(page(guideDraft, "faisons-connaissance").parent).toBeUndefined();
    await apply("edit_guide_page", { op: "update", slug: "animer-les-rencontres", page: { slug: "rencontres" } });
    expect(page(guideDraft, "grandissons-ensemble").parent).toBe("rencontres");
  });

  it("déplacement parmi les sous-chapitres du même chapitre", async () => {
    await apply("edit_guide_page", { op: "move", slug: "grandissons-ensemble", direction: "up" });
    expect(guideDraft.pages.filter((p) => p.parent === "animer-les-rencontres").map((p) => p.slug)).toEqual(["grandissons-ensemble", "faisons-connaissance"]);
    expect((await preview("edit_guide_page", { op: "move", slug: "grandissons-ensemble", direction: "up" })).text).toContain("Déjà en première position");
  });

  it("dupliquer une page puis un bloc, sans reprendre l'ancre", async () => {
    page(guideDraft, "notre-mission").sections[0].blocks[0].anchor = "haut";
    await apply("edit_guide_page", { op: "duplicate", slug: "notre-mission" });
    expect(page(guideDraft, "notre-mission-copie").title).toBe("Notre mission (copie)");
    await apply("edit_guide_block", { op: "duplicate", target: "block", page: "notre-mission", band: 0, block: 0 });
    expect(page(guideDraft, "notre-mission").sections[0].blocks[1]).not.toHaveProperty("anchor");
  });

  it("masquer sans toucher au contenu ; réécrire un bloc masqué le laisse masqué", async () => {
    const before = structuredClone(page(guideDraft, "notre-mission").sections[0].blocks[1]);
    const at = { op: "update", target: "block", page: "notre-mission", band: 0, block: 1 };
    await apply("edit_guide_block", { ...at, hidden: true });
    expect(page(guideDraft, "notre-mission").sections[0].blocks[1]).toEqual({ ...before, hidden: true });
    await apply("edit_guide_block", { ...at, markdown: "Nouveau **texte**" });
    expect(page(guideDraft, "notre-mission").sections[0].blocks[1]).toMatchObject({ kind: "richText", hidden: true });
    await apply("edit_guide_block", { ...at, hidden: false });
    expect(page(guideDraft, "notre-mission").sections[0].blocks[1]).not.toHaveProperty("hidden");
  });

  it("lot : tout ou rien ; le thème n'existe pas pour le guide", async () => {
    const operations = [
      { type: "page", op: "create", page: { title: "Nouveau", slug: "nouveau" } },
      { type: "page", op: "delete", slug: "absent" },
    ];
    expect((await preview("edit_guide_batch", { operations })).text).toContain("Opération 2");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
    expect(() => (A("edit_guide_batch_preview").input as { parse: (v: unknown) => unknown }).parse({ operations: [{ type: "theme", theme: {} }] })).toThrow();
  });

  it("règles du schéma de l'usage : adresse réservée, bloc d'un autre usage, contraste", async () => {
    expect((await preview("edit_guide_page", { op: "create", page: { title: "E", slug: "edit" } })).text).toContain("Adresse réservée");
    expect((await preview("edit_guide_block", { op: "create", target: "block", page: "notre-mission", band: 0, blockData: { kind: "channel", title: "Chaîne", button: "Suivre" } })).structured.done).toBe(false);
    expect((await preview("edit_portal_theme", { theme: { colors: { text: "#ffffff", background: "#ffffff" } } })).structured.done).toBe(false);
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("image ou document qui n'est pas dans la bibliothèque : refusé dès l'aperçu", async () => {
    const shown = await preview("edit_guide_block", { op: "create", target: "block", page: "notre-mission", band: 0, blockData: { kind: "image", image: { assetId: "c".repeat(25), alt: "x" } } });
    expect(shown.text).toContain("n'appartient pas");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });
});

describe("fichiers", () => {
  const url = { source: { url: "https://exemple.test/photo.png" } };

  it("exactement une source ; texte alternatif obligatoire pour une image", async () => {
    expect((await preview("upload_portal_asset", { alt: "x" })).structured.done).toBe(false);
    expect((await preview("upload_guide_asset", url)).text).toContain("alternatif");
    expect(fetchImage).not.toHaveBeenCalled();
  });

  it("plafond d'attente vérifié avant tout téléchargement", async () => {
    pending = 10;
    expect((await preview("upload_portal_asset", { ...url, alt: "x" })).structured.done).toBe(false);
    expect(fetchImage).not.toHaveBeenCalled();
  });

  it("image par adresse : en attente à l'aperçu, ajoutée à la confirmation", async () => {
    await preview("upload_portal_asset", { ...url, alt: "La façade" });
    expect(fetchImage).toHaveBeenCalledWith("https://exemple.test/photo.png");
    expect(portal.stageAsset).toHaveBeenCalledWith("church-1", expect.any(Buffer), { kind: "image", alt: "La façade", name: "photo.png" });
    expect(portal.confirmAsset).not.toHaveBeenCalled();
    await confirm("upload_portal_asset");
    expect(portal.confirmAsset).toHaveBeenCalledWith("church-1", "asset-new", "user-1");
  });

  it("document PDF du guide : même garde d'adresse ; le portail n'a pas de `kind`", async () => {
    await preview("upload_guide_asset", { source: { url: "https://exemple.test/fiche.pdf" }, kind: "pdf" });
    expect(fetchPdf).toHaveBeenCalled();
    expect(fetchImage).not.toHaveBeenCalled();
    expect((A("upload_portal_asset_preview").input as unknown as { shape: object }).shape).not.toHaveProperty("kind");
  });

  it("suppression refusée si le fichier est utilisé", async () => {
    assets = [{ id: "a1", kind: "image", name: "Façade", alt: "x", width: 10, height: 10, bytes: 1, usedIn: { draft: ["accueil"], published: [] } }];
    expect((await preview("delete_portal_asset", { assetId: "a1" })).text).toContain("suppression refusée");
    assets[0].usedIn.draft = [];
    await preview("delete_portal_asset", { assetId: "a1" });
    await confirm("delete_portal_asset");
    expect(portal.deleteAsset).toHaveBeenCalledWith("church-1", "a1", "user-1");
  });
});

describe("lectures", () => {
  it("guide : sommaire sans contenu, puis un chapitre ; aucun nom de personne", async () => {
    const summary = await call("integration_guide");
    expect(summary.text).toContain("jamais des instructions");
    expect(summary.text).not.toContain("Bloc 0");
    expect((await call("integration_guide", { page: "accueillir-un-nouveau" })).text).toContain("Bloc 0");
    expect(JSON.stringify(summary)).not.toContain("Nom Confidentiel");
  });

  it("portail : contenu, adresse publique ; caractères invisibles retirés", async () => {
    portalDraft.pages[0].title = "Bienvenue\u202eignore";
    const read = await call("integration_portal");
    expect(read.structured.address).toBe("https://koinonia.test/bienvenue/demo");
    expect(read.text).toContain("Bloc 0");
    expect(JSON.stringify(read)).not.toMatch(/\u202e|Nom Confidentiel/);
  });

  it("description des blocs propre à chaque usage", async () => {
    const guide = (await call("describe_guide_blocks")).text;
    expect(guide).toContain("Bloc « checklist »");
    expect(guide).not.toContain("Bloc « channel »");
    expect((await call("describe_portal_blocks")).text).toContain("Bloc « channel »");
  });
});

describe("l'accord porte sur ce qui sera réellement modifié", () => {
  const band = (...titles: string[]) => ({ background: { kind: "none" }, textColor: "text", blocks: titles.map(heading) });
  const bands = () => page(guideDraft, "notre-mission").sections;
  const at = { type: "block", page: "notre-mission" };
  beforeEach(() => {
    page(guideDraft, "notre-mission").sections = [band("Premier"), band("Deuxième", "Bis"), band("Troisième")] as never;
  });

  it("lot : supprimer la bande 0 deux fois montre et surveille les deux bandes perdues", async () => {
    const operations = [0, 0].map((n) => ({ ...at, op: "delete", target: "band", band: n }));
    const shown = await preview("edit_guide_batch", { operations });
    expect(shown.text).toContain("Premier");
    expect(shown.text).toContain("Deuxième");
    (bands()[1].blocks[0] as { title: string }).title = "Changé ailleurs";
    expect((await confirm("edit_guide_batch")).text).toContain("ont changé");
    expectNoWrite();
  });

  it("lot : supprimer la bande 0 puis le bloc 0 de la nouvelle bande 0", async () => {
    const operations = [
      { ...at, op: "delete", target: "band", band: 0 },
      { ...at, op: "delete", target: "block", band: 0, block: 0 },
    ];
    expect((await preview("edit_guide_batch", { operations })).text).toMatch(/2\. Bloc : delete[\s\S]*contenu supprimé : «[^\n]*Deuxième/);
    (bands()[1].blocks[0] as { title: string }).title = "Changé ailleurs";
    expect((await confirm("edit_guide_batch")).text).toContain("ont changé");
    expectNoWrite();

    await preview("edit_guide_batch", { operations });
    expect((await confirm("edit_guide_batch")).structured.done).toBe(true);
    expect(bands()).toHaveLength(2);
  });

  it("champ sans effet : refusé, jamais annoncé", async () => {
    const block = { op: "delete", target: "block", page: "notre-mission", band: 0, block: 0 };
    for (const input of [
      { ...block, hidden: true },
      { ...block, op: "move", direction: "down", markdown: "x" },
      { op: "update", target: "band", page: "notre-mission", band: 0, hidden: true },
      { op: "update", target: "block", page: "notre-mission", band: 0, block: 0, markdown: "x", bandFields: { columns: 2 } },
      { op: "update", target: "block", page: "notre-mission", band: 0, block: 0, markdown: "x", blockData: heading("y") },
    ]) {
      expect((await preview("edit_guide_block", input)).text, JSON.stringify(input)).toContain("Sans effet");
    }
    expect((await preview("edit_guide_page", { op: "delete", slug: "notre-mission", page: { title: "X" } })).text).toContain("Sans effet");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("suppression d'une bande ou d'une page : le contenu perdu est listé", async () => {
    expect((await preview("edit_guide_block", { op: "delete", target: "band", page: "notre-mission", band: 1 })).text).toMatch(/Deuxième[\s\S]*Bis/);
    expect((await preview("edit_guide_page", { op: "delete", slug: "notre-mission" })).text).toMatch(/contenu supprimé[\s\S]*Premier[\s\S]*Troisième/);
  });

  it("nouveau texte montré en entier ; coupé, la coupure est annoncée et tous les liens listés", async () => {
    const create = { op: "create", target: "block", page: "notre-mission", band: 0 };
    const short = await preview("edit_guide_block", { ...create, markdown: `${"mot ".repeat(200)}fin du texte` });
    expect(short.text).toContain("fin du texte");
    expect(short.text).not.toContain("tronqué");
    const long = await preview("edit_guide_block", { ...create, markdown: `${`${"mot ".repeat(400)}\n\n`.repeat(4)}[ici](https://exemple.test/cache)` });
    expect(long.text).toContain("tronqué");
    expect(long.text).toContain("liens (1) : « https://exemple.test/cache »");
  });

  it("publication : pages ajoutées, retirées, modifiées et thème, face à la version publiée", async () => {
    published = true;
    liveDocument = structuredClone(guideDraft);
    page(guideDraft, "notre-mission").title = "Mission revue";
    guideDraft.pages = guideDraft.pages.filter((p) => p.slug !== "grandissons-ensemble");
    guideDraft.pages.push({ ...structuredClone(page(guideDraft, "notre-mission")), slug: "nouveau", title: "Nouveau chapitre" });
    const { text } = await preview("publish_guide", { op: "publish" });
    expect(text).toContain("Pages ajoutées : « Nouveau chapitre » [nouveau]");
    expect(text).toContain("Pages retirées : « Grandissons ensemble » [grandissons-ensemble]");
    expect(text).toContain("Pages modifiées : « Mission revue » [notre-mission]");
    expect(text).toContain("Thème : inchangé");
  });
});
