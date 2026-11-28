import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { createAdminSession, createDepartmentHeadSession, createMinisterSession, createSecretarySession, createStarSession, createSuperAdminSession } from "@/__mocks__/auth";

const auth = vi.hoisted(() => ({ requireAuth: vi.fn(), getCurrentChurchId: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => auth);
const storage = vi.hoisted(() => ({ storeFile: vi.fn(), deleteFile: vi.fn(), readStoredFile: vi.fn() }));
vi.mock("@/lib/file-storage", () => storage);

import { contrastIssues } from "@/lib/site-engine/contrast";
import { assetUsagesOf, siteDocumentSchema, type SiteDocument } from "@/lib/site-engine/site-schemas";
import { allManifests } from "@/lib/manifests";
import { defaultPortalDocument, portalDocumentSchema } from "@/modules/portal/schemas";
import { defaultGuideDocument, guideChapters, guideDocumentSchema, readerDocument, searchGuide } from "../guide-schemas";
import { getGuideAccess, requireGuideEdit, requireGuideRead } from "../auth";
import { getPublishedGuide, saveGuideDraft } from "../services/guide";
import { deleteGuideAsset, readGuideAsset, uploadGuideAsset } from "../services/guide-assets";

const ASSET = "a".repeat(24);
const OTHER = "b".repeat(24);
const doc = () => structuredClone(defaultGuideDocument()) as SiteDocument;
const block = (value: Record<string, unknown>, target: SiteDocument = doc()) => {
  (target.pages[0].sections[0].blocks as unknown[]).push(value);
  return target;
};
const pdfBlock = { kind: "document", assetId: ASSET, title: "Fiche d'accueil" };
const status = (promise: Promise<unknown>) => promise.then(() => 200, (e: { statusCode?: number; message: string }) => e.statusCode ?? (e.message === "FORBIDDEN" ? 403 : 500));

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.department.findMany.mockResolvedValue([]);
  prismaMock.memberUserLink.findUnique.mockResolvedValue(null);
  prismaMock.familyLeaderAssignment.count.mockResolvedValue(0);
});

describe("document du guide (spec 094)", () => {
  it("la structure de départ est valide, lisible, sans image ni coordonnée", () => {
    expect(guideDocumentSchema.safeParse(doc()).success).toBe(true);
    expect(contrastIssues(doc())).toEqual([]);
    expect(guideChapters(doc()).length).toBeGreaterThanOrEqual(7);
    const text = JSON.stringify(doc());
    expect(text).not.toMatch(/assetId|AssetId|Rennes|Bretagne|@|https?:|\d{2}[ .]\d{2}[ .]\d{2}/);
  });

  it("ses blocs et la destination « écran » sont refusés par la billetterie et le portail", () => {
    const blocks = [
      { kind: "checklist", items: ["Saluer"] },
      { kind: "verse", text: "Accueillez-vous", reference: "Romains 15.7" },
      { kind: "snippet", title: "Message", text: "Bonjour" },
      pdfBlock,
      { kind: "button", label: "Voir", target: { screen: "dossiers" } },
    ];
    for (const value of blocks) {
      expect(guideDocumentSchema.safeParse(block(value)).success, value.kind).toBe(true);
      expect(siteDocumentSchema.safeParse(block(value)).success, value.kind).toBe(false);
      const portal = structuredClone(defaultPortalDocument("Église")) as SiteDocument;
      expect(portalDocumentSchema.safeParse(block(value, portal)).success, value.kind).toBe(false);
    }
  });

  it("refuse les éléments des autres usages, un écran hors liste et un second niveau", () => {
    expect(guideDocumentSchema.safeParse(block({ kind: "button", label: "Venir", target: { journey: "family" } })).success).toBe(false);
    expect(guideDocumentSchema.safeParse(block({ kind: "button", label: "Venir", target: { booking: true } })).success).toBe(false);
    expect(guideDocumentSchema.safeParse(block({ kind: "button", label: "Admin", target: { screen: "/admin" } })).success).toBe(false);
    const deep = doc();
    const child = deep.pages.find((p) => p.parent)!;
    deep.pages[deep.pages.length - 1].parent = child.slug;
    expect(guideDocumentSchema.safeParse(deep).success).toBe(false);
  });

  it("le lecteur ne reçoit ni chapitre ni bloc masqué, et la recherche ne les trouve pas", () => {
    const source = doc();
    const parent = source.pages.find((p) => source.pages.some((c) => c.parent === p.slug))!;
    parent.hidden = true;
    block({ kind: "text", markdown: "SECRET-MASQUE", hidden: true }, source);
    const read = readerDocument(source);
    expect(read.pages.map((p) => p.slug)).not.toContain(parent.slug);
    expect(read.pages.some((p) => p.parent === parent.slug)).toBe(false);
    expect(JSON.stringify(read)).not.toContain("SECRET-MASQUE");
    expect(searchGuide(read, "secret-masque")).toEqual([]);
  });

  it("le lecteur ne reçoit aucun bouton, carte, tuile ni lien vers un chapitre masqué", () => {
    const source = doc();
    const [home, other] = [source.pages[0], source.pages[source.pages.length - 1]];
    other.hidden = true;
    const to = { page: other.slug };
    const kept = { page: home.slug };
    block({ kind: "button", label: "BOUTON-MORT", target: to }, source);
    block({ kind: "links", items: [{ label: "TUILE-MORTE", target: to }, { label: "TUILE-VIVE", target: kept }] }, source);
    block({ kind: "cards", cards: [{ title: "CARTE-MORTE", link: to }] }, source);
    block({ kind: "schedule", rows: [{ label: "LIGNE", link: to }] }, source);
    block({ kind: "richText", content: [{ type: "p", children: [{ text: "TEXTE-GARDE", href: `page:${other.slug}` }] }] }, source);
    const read = JSON.stringify(readerDocument(source));
    expect(read).not.toContain(`"page":"${other.slug}"`);
    expect(read).not.toContain(`page:${other.slug}`);
    expect(read).not.toMatch(/BOUTON-MORT|TUILE-MORTE|CARTE-MORTE/);
    for (const text of ["TUILE-VIVE", "LIGNE", "TEXTE-GARDE"]) expect(read).toContain(text);
  });

  it("recherche sans accents ni casse", () => {
    const source = block({ kind: "text", markdown: "La prière d'accueil" });
    expect(searchGuide(source, "PRIERE D'ACCUEIL").map((h) => h.slug)).toContain(source.pages[0].slug);
    expect(searchGuide(source, "  ")).toEqual([]);
  });
});

describe("droits du guide", () => {
  const access = (session: ReturnType<typeof createStarSession>) => getGuideAccess(session, "church-1");

  it("administration et secrétariat : lecture et rédaction ; hors église ou sans lien : rien", async () => {
    for (const session of [createSuperAdminSession(), createAdminSession(), createSecretarySession()]) {
      expect(await access(session)).toEqual({ read: true, edit: true });
    }
    expect(await access(createStarSession())).toEqual({ read: false, edit: false });
    expect(await getGuideAccess(createAdminSession(), "autre-eglise")).toEqual({ read: false, edit: false });
  });

  it("responsable de l'intégration : rédige ; membre d'équipe, MSDP ou berger : lit seulement", async () => {
    prismaMock.department.findMany.mockResolvedValue([{ id: "dept-1", function: "INTEGRATION" }]);
    expect(await access(createDepartmentHeadSession([{ id: "dept-1", name: "Intégration" }]))).toEqual({ read: true, edit: true });
    prismaMock.department.findMany.mockResolvedValue([{ id: "dept-1", function: "MSDP" }]);
    expect(await access(createDepartmentHeadSession([{ id: "dept-1", name: "MSDP" }]))).toEqual({ read: true, edit: false });
    prismaMock.memberUserLink.findUnique.mockResolvedValue({ memberId: "m1" });
    prismaMock.memberDepartment.count.mockResolvedValue(1);
    expect(await access(createStarSession())).toEqual({ read: true, edit: false });
    prismaMock.memberDepartment.count.mockResolvedValue(0);
    prismaMock.familyLeaderAssignment.count.mockResolvedValue(1);
    expect(await access(createStarSession())).toEqual({ read: true, edit: false });
  });

  it("Ministre du ministère qui contient l'équipe, sans en être membre : rien", async () => {
    prismaMock.department.findMany.mockResolvedValue([{ id: "dept-1", function: "INTEGRATION" }]);
    const minister = createMinisterSession("min-1");
    minister.user.churchRoles[0].departments = createDepartmentHeadSession([{ id: "dept-1", name: "Intégration" }]).user.churchRoles[0].departments;
    expect(await access(minister)).toEqual({ read: false, edit: false });
  });

  it("sans droit : 404 ; un lecteur qui veut rédiger : refus", async () => {
    auth.requireAuth.mockResolvedValue(createStarSession());
    expect(await status(requireGuideRead("church-1"))).toBe(404);
    expect(await status(requireGuideEdit("church-1"))).toBe(404);
    prismaMock.familyLeaderAssignment.count.mockResolvedValue(1);
    expect(await status(requireGuideRead("church-1"))).toBe(200);
    expect(await status(requireGuideEdit("church-1"))).toBe(403);
  });
});

describe("étanchéité du guide", () => {
  it("jamais publié ou retiré : le lecteur n'a rien, le brouillon n'est pas lu", async () => {
    prismaMock.integrationGuide.findUnique.mockResolvedValue({ published: null, publishedAt: null });
    expect(await getPublishedGuide("church-1")).toBeNull();
    expect(prismaMock.integrationGuide.findUnique.mock.calls[0][0].select).not.toHaveProperty("draft");
  });

  it("un lecteur n'obtient que les fichiers montrés par la version publiée", async () => {
    storage.readStoredFile.mockResolvedValue(Buffer.from("%PDF-1.7"));
    const row = (published: unknown) => ({ key: "k.pdf", variants: null, kind: "PDF", name: "Fiche", guide: { published } });
    const shown = block(pdfBlock);
    const hidden = block({ ...pdfBlock, hidden: true });

    prismaMock.integrationGuideAsset.findFirst.mockResolvedValue(row(shown));
    expect(await readGuideAsset("church-1", ASSET, { editor: false })).not.toBeNull();
    for (const published of [null, doc(), hidden]) {
      prismaMock.integrationGuideAsset.findFirst.mockResolvedValue(row(published));
      expect(await readGuideAsset("church-1", ASSET, { editor: false })).toBeNull();
      expect(await readGuideAsset("church-1", ASSET, { editor: true })).not.toBeNull();
    }
  });

  it("autre église : le fichier est cherché dans la seule église demandée, et n'existe pas", async () => {
    prismaMock.integrationGuideAsset.findFirst.mockResolvedValue(null);
    expect(await readGuideAsset("church-2", ASSET, { editor: true })).toBeNull();
    expect(prismaMock.integrationGuideAsset.findFirst.mock.calls[0][0].where).toMatchObject({ id: ASSET, guide: { churchId: "church-2" } });
    expect(await status(deleteGuideAsset("church-2", ASSET, "u1"))).toBe(404);
    expect(storage.readStoredFile).not.toHaveBeenCalled();
    expect(storage.deleteFile).not.toHaveBeenCalled();
  });

  it("un brouillon ne peut référencer ni le fichier d'un autre guide ni une image comme document", async () => {
    prismaMock.integrationGuide.findUnique.mockResolvedValue({ id: "g1", draft: doc() });
    const save = (value: SiteDocument) => status(saveGuideDraft("church-1", "u1", value, new Date().toISOString()));
    prismaMock.integrationGuideAsset.findMany.mockResolvedValue([]);
    expect(await save(block({ ...pdfBlock, assetId: OTHER }))).toBe(400);
    prismaMock.integrationGuideAsset.findMany.mockResolvedValue([{ id: ASSET, kind: "IMAGE" }]);
    expect(await save(block(pdfBlock))).toBe(400);
    expect(prismaMock.integrationGuide.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.integrationGuideAsset.findMany.mock.calls[0][0].where.guideId).toBe("g1");
  });

  it("le portail ne peut référencer aucun PDF ni bloc du guide", () => {
    expect(assetUsagesOf(block(pdfBlock))).toEqual([expect.objectContaining({ assetId: ASSET, pdf: true })]);
    const portal = structuredClone(defaultPortalDocument("Église")) as SiteDocument;
    expect(portalDocumentSchema.safeParse(block(pdfBlock, portal)).success).toBe(false);
    // Les images des deux usages vivent dans des tables distinctes, chacune lue par son module seul.
    expect(readFileSync("src/modules/portal/services/assets.ts", "utf8")).not.toMatch(/integrationGuide/i);
    expect(readFileSync("src/modules/integration/services/guide-assets.ts", "utf8")).not.toMatch(/churchPortal/i);
  });

  it("refuse un faux PDF avant tout enregistrement", async () => {
    expect(await status(uploadGuideAsset("church-1", "u1", Buffer.from("<html><script>alert(1)</script>"), { kind: "pdf", name: "piege.pdf" }))).toBe(400);
    expect(prismaMock.integrationGuideAsset.create).not.toHaveBeenCalled();
    expect(storage.storeFile).not.toHaveBeenCalled();
  });

  it("aucune route du guide n'est publique", () => {
    const publicRoutes = allManifests.flatMap((m) => m.routes?.public ?? []).map((r) => JSON.stringify(r));
    expect(publicRoutes.filter((r) => /guide/.test(r) && /integration/.test(r))).toEqual([]);
    expect(publicRoutes.filter((r) => /\/personnes|\/api\/integration\/guide/.test(r))).toEqual([]);
  });

  it("le service worker ne garde ni les pages ni les fichiers du guide", () => {
    const listeners: Record<string, (e: unknown) => void> = {};
    const self = { addEventListener: (type: string, fn: (e: unknown) => void) => void (listeners[type] = fn), location: { origin: "https://k.test" } };
    new Function("self", "caches", readFileSync("public/sw.js", "utf8"))(self, {});
    for (const path of ["/personnes/integration/guide", "/personnes/integration/guide/ressources-pratiques", "/personnes/integration/guide?_rsc=1", `/api/integration/guide/assets/${ASSET}`]) {
      const respondWith = vi.fn();
      listeners.fetch({ request: { method: "GET", url: `https://k.test${path}` }, respondWith });
      expect(respondWith, path).not.toHaveBeenCalled();
    }
  });
});
