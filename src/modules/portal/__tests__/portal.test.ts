import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { createAdminSession, createDepartmentHeadSession, createMinisterSession, createSecretarySession, createStarSession, createSuperAdminSession } from "@/__mocks__/auth";

const auth = vi.hoisted(() => ({ requireAuth: vi.fn(), getCurrentChurchId: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => auth);
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
const storage = vi.hoisted(() => ({ storeFile: vi.fn(), deleteFile: vi.fn(), readStoredFile: vi.fn() }));
vi.mock("@/lib/file-storage", () => storage);

import { contrastIssues } from "@/lib/site-engine/contrast";
import { siteDocumentSchema, visibleDocument, type JourneyLinks, type SiteDocument } from "@/lib/site-engine/site-schemas";
import { portalWarnings } from "@/app/(auth)/personnes/portail-accueil/warnings";
import { defaultPortalDocument, portalDocumentSchema } from "../schemas";
import { getPortalAccess, requirePortalEdit, requirePortalPublish } from "../auth";
import { getPortal, publicPortal } from "../services/portal";
import { registry } from "@/lib/registry";
import { readPublishedAsset } from "../services/assets";

const doc = () => defaultPortalDocument("Église Test");
const withBlock = (block: Record<string, unknown>) => {
  const d = doc() as unknown as { pages: { sections: { blocks: unknown[] }[] }[] };
  d.pages[0].sections[0].blocks.push(block);
  return d;
};
const ASSET = "a".repeat(24);
type Sections = SiteDocument["pages"][number]["sections"];
const NO_JOURNEY: JourneyLinks = { family: null, families: null, appointment: null, serving: null, forms: {} };

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.department.findMany.mockResolvedValue([]);
  prismaMock.memberUserLink.findUnique.mockResolvedValue(null);
});

describe("document du portail (spec 094)", () => {
  it("le document de départ est valide, lisible et sans image", () => {
    expect(contrastIssues(doc())).toEqual([]);
    expect(JSON.stringify(doc())).not.toMatch(/assetId|AssetId/);
  });

  it("chaîne WhatsApp : adresse de chaîne seulement, jamais un lien de groupe", () => {
    const channel = (url: string) => portalDocumentSchema.safeParse(withBlock({ kind: "channel", title: "Chaîne", label: "Suivre", url })).success;
    expect(channel("https://whatsapp.com/channel/0029VaAbc")).toBe(true);
    expect(channel("https://chat.whatsapp.com/AbCdEf")).toBe(false);
    expect(channel("https://wa.me/33600000000")).toBe(false);
  });

  it("un bloc ou une destination d'un autre usage est refusé", () => {
    expect(siteDocumentSchema.safeParse(withBlock({ kind: "channel", title: "Chaîne", label: "Suivre" })).success).toBe(false);
    const journey = { kind: "button", label: "Venir", target: { journey: "family" } };
    expect(portalDocumentSchema.safeParse(withBlock(journey)).success).toBe(true);
    expect(siteDocumentSchema.safeParse(withBlock(journey)).success).toBe(false);
    const booking = { kind: "button", label: "Venir", target: { booking: true } };
    expect(portalDocumentSchema.safeParse(withBlock(booking)).success).toBe(false);
    expect(portalDocumentSchema.safeParse(withBlock({ kind: "hero", title: "T", showCountdown: true })).success).toBe(false);
    expect(portalDocumentSchema.safeParse(withBlock({ kind: "hero", title: "T", buttonLabel: "S'inscrire" })).success).toBe(false);
    const plain = withBlock({ kind: "separator", style: "line" }) as unknown as { theme: object };
    expect(portalDocumentSchema.safeParse({ ...plain, theme: { ...plain.theme, bookingLabel: "Réserver" } }).success).toBe(false);
  });

  it("l'intention ne vaut que pour « Rejoindre une famille »", () => {
    const target = (t: unknown) => portalDocumentSchema.safeParse(withBlock({ kind: "button", label: "Venir", target: t })).success;
    expect(target({ journey: "family", intention: "discover" })).toBe(true);
    expect(target({ journey: "serving", intention: "discover" })).toBe(false);
  });

  it("un bloc vide ou une bande de blocs vides reste ; seul « hidden » masque", () => {
    const source = doc();
    source.pages[0].sections = [{ blocks: [{ kind: "richText", content: [] }] }] as unknown as Sections;
    expect(visibleDocument(source).pages[0].sections).toEqual(source.pages[0].sections);
    source.pages[0].sections = [{ blocks: [{ kind: "richText", content: [], hidden: true }] }] as unknown as Sections;
    expect(visibleDocument(source).pages[0].sections).toEqual([]);
  });

  it("un bouton vers une ancre absente du rendu n'est pas affiché", () => {
    const button = (anchor: string, own?: string) => ({ kind: "button" as const, label: `vers-${anchor}`, target: { anchor }, anchor: own });
    const source = doc();
    source.pages[0].sections = [
      { blocks: [button("masquee"), button("relais"), button("visible")] },
      { anchor: "masquee", hidden: true, blocks: [] },
      { blocks: [button("masquee", "relais")] },
      { anchor: "visible", blocks: [] },
    ] as unknown as Sections;
    const shown = JSON.stringify(visibleDocument(source));
    expect(shown).not.toContain("vers-masquee");
    expect(shown).not.toContain("vers-relais");
    expect(shown).toContain("vers-visible");
  });

  it("une carte retirée ne laisse pas de colonne vide", () => {
    const card = (title: string, link?: unknown) => ({ title, link });
    const source = doc();
    const cards = [card("a"), card("b"), card("c"), card("d", { journey: "families" })];
    source.pages[0].sections = [{ blocks: [{ kind: "cards", columns: 4, cards }, { kind: "cards", columns: 4, cards: cards.slice(0, 2) }] }] as unknown as Sections;
    const [filtered, untouched] = visibleDocument(source, NO_JOURNEY).pages[0].sections[0].blocks;
    expect(filtered).toMatchObject({ columns: 3 });
    expect(untouched).toMatchObject({ columns: 4 });
  });

  it("masque les démarches indisponibles et la chaîne sans adresse, et le signale à l'écran", () => {
    const source = portalDocumentSchema.parse(withBlock({ kind: "channel", title: "CHAINE-SANS-ADRESSE", label: "Suivre" })) as unknown as SiteDocument;
    const shown = JSON.stringify(visibleDocument(source, NO_JOURNEY));
    expect(shown).not.toContain('"journey"');
    expect(shown).not.toContain("CHAINE-SANS-ADRESSE");
    const warnings = portalWarnings(source, () => false).join(" ");
    expect(warnings).toContain("Démarche indisponible");
    expect(warnings).toContain("chaîne WhatsApp");
  });
});

describe("droits du portail", () => {
  const department = { id: "d-int", name: "Intégration" };

  it.each([
    ["Super Admin", createSuperAdminSession()],
    ["Admin", createAdminSession()],
    ["Secrétaire", createSecretarySession()],
  ])("%s prépare et publie", async (_, session) => {
    await expect(getPortalAccess(session, "church-1", prismaMock as never)).resolves.toEqual({ edit: true, publish: true });
  });

  it("responsable du département intégration : prépare et publie ; d'un autre département : rien", async () => {
    prismaMock.department.findMany.mockResolvedValue([{ id: "d-int" }]);
    await expect(getPortalAccess(createDepartmentHeadSession([department]), "church-1", prismaMock as never)).resolves.toEqual({ edit: true, publish: true });
    await expect(getPortalAccess(createDepartmentHeadSession([{ id: "d-son", name: "Son" }]), "church-1", prismaMock as never)).resolves.toEqual({ edit: false, publish: false });
  });

  it("membre de l'équipe (fiche liée) : prépare sans publier", async () => {
    prismaMock.department.findMany.mockResolvedValue([{ id: "d-int" }]);
    prismaMock.memberUserLink.findUnique.mockResolvedValue({ memberId: "m1" });
    prismaMock.memberDepartment.count.mockResolvedValue(1);
    auth.requireAuth.mockResolvedValue(createStarSession());
    await expect(requirePortalEdit("church-1")).resolves.toMatchObject({ access: { edit: true, publish: false } });
    await expect(requirePortalPublish("church-1")).rejects.toThrow("FORBIDDEN");
  });

  it("Ministre du ministère qui contient l'équipe : rien, sauf s'il en est membre", async () => {
    prismaMock.department.findMany.mockResolvedValue([{ id: "d-int" }]);
    const minister = createMinisterSession("min-1");
    minister.user.churchRoles[0].departments = [{ department }];
    await expect(getPortalAccess(minister, "church-1", prismaMock as never)).resolves.toEqual({ edit: false, publish: false });
    prismaMock.memberUserLink.findUnique.mockResolvedValue({ memberId: "m1" });
    prismaMock.memberDepartment.count.mockResolvedValue(1);
    await expect(getPortalAccess(minister, "church-1", prismaMock as never)).resolves.toEqual({ edit: true, publish: false });
  });

  it("sans droit, ou depuis une autre église : 404", async () => {
    auth.requireAuth.mockResolvedValue(createStarSession());
    await expect(requirePortalEdit("church-1")).rejects.toMatchObject({ statusCode: 404 });
    auth.requireAuth.mockResolvedValue(createAdminSession("church-1"));
    await expect(requirePortalEdit("church-2")).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("ce que le public peut lire", () => {
  const church = { name: "Église Test", slug: "eglise-test" };
  const image = (hidden: boolean) => {
    const d = withBlock({ kind: "image", image: { assetId: ASSET, alt: "Accueil" } }) as unknown as { pages: { sections: { blocks: { hidden?: boolean }[] }[] }[] };
    d.pages[0].sections[0].blocks.at(-1)!.hidden = hidden;
    return portalDocumentSchema.parse(d);
  };
  const asset = (published: unknown) => {
    prismaMock.churchPortalAsset.findFirst.mockResolvedValue({ key: "portal/church-1/image.webp", variants: [], portal: { published } });
    storage.readStoredFile.mockResolvedValue(Buffer.from("x"));
  };

  it("jamais publié ou adresse inconnue : rien, et le brouillon n'est pas lu", async () => {
    prismaMock.churchPortal.findUnique.mockResolvedValue({ published: null, churchId: "church-1", church });
    await expect(publicPortal("eglise-test")).resolves.toBeNull();
    expect(prismaMock.churchPortal.findUnique.mock.calls[0][0].select).not.toHaveProperty("draft");
    prismaMock.churchPortal.findUnique.mockResolvedValue(null);
    await expect(publicPortal("inconnue")).resolves.toBeNull();
  });

  it("module inactif : rien, même publié", async () => {
    prismaMock.churchPortal.findUnique.mockResolvedValue({ published: doc(), churchId: "church-1", church });
    await expect(publicPortal("eglise-test")).resolves.not.toBeNull();
    const has = vi.spyOn(registry, "has").mockReturnValue(false);
    await expect(publicPortal("eglise-test")).resolves.toBeNull();
    has.mockRestore();
  });

  it("adresse créée sans point ni caractère hors [a-z0-9-]", async () => {
    prismaMock.churchPortal.findUnique.mockResolvedValue(null);
    prismaMock.church.findUniqueOrThrow.mockResolvedValue({ name: "Église Test", slug: "Église.St_Paul.json" });
    prismaMock.churchPortal.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "p1", published: null, publishedAt: null, publishedById: null, updatedAt: new Date(), ...data,
    }));
    await expect(getPortal("church-1", "u1")).resolves.toMatchObject({ slug: "eglise-st-paul-json" });
  });

  it("image : servie seulement si la version publiée la montre", async () => {
    asset(image(false));
    await expect(readPublishedAsset("eglise-test", ASSET)).resolves.not.toBeNull();
    asset(image(true));
    await expect(readPublishedAsset("eglise-test", ASSET)).resolves.toBeNull();
    asset(doc());
    await expect(readPublishedAsset("eglise-test", ASSET)).resolves.toBeNull();
    asset(null);
    await expect(readPublishedAsset("eglise-test", ASSET)).resolves.toBeNull();
  });
});
