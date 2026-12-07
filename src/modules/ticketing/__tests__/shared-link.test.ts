/** Tests — lien de l'Aperçu (getSharedLink) : site en ligne, préparé ou absent, sans jamais créer de site. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const flag = vi.hoisted(() => ({ on: true }));
const prisma = vi.hoisted(() => ({
  ticketingSite: { findUnique: vi.fn(), create: vi.fn() },
  ticketingSiteSettings: { findUnique: vi.fn() },
}));
vi.mock("@/lib/ticketing-sites-flag", () => ({ ticketingSitesEnabled: () => flag.on }));
vi.mock("@/lib/prisma", () => ({ prisma }));

import { getSharedLink } from "../services/site";

const REG = "https://app.exemple.org/inscription/rennes/nuit";
const SITE = { slug: "nuit", churchId: "c1", publishedAt: new Date("2026-12-01"), domain: null };

beforeEach(() => {
  flag.on = true;
  vi.clearAllMocks();
  vi.stubEnv("SITE_BASE_DOMAIN", "evenements.exemple.org");
  prisma.ticketingSiteSettings.findUnique.mockResolvedValue({ enabled: true });
});
afterEach(() => vi.unstubAllEnvs());

describe("getSharedLink", () => {
  it("fonction des sites coupée : inscription, sans lire la base", async () => {
    flag.on = false;
    expect(await getSharedLink("e1", REG)).toEqual({ primary: { kind: "registration", url: REG }, registrationUrl: null, sitePending: false });
    expect(prisma.ticketingSite.findUnique).not.toHaveBeenCalled();
  });

  it("aucun site : inscription, et aucun site créé", async () => {
    prisma.ticketingSite.findUnique.mockResolvedValue(null);
    expect((await getSharedLink("e1", REG)).primary).toEqual({ kind: "registration", url: REG });
    expect(prisma.ticketingSite.create).not.toHaveBeenCalled();
  });

  it("site publié et activé : sous-domaine en premier", async () => {
    prisma.ticketingSite.findUnique.mockResolvedValue(SITE);
    expect(await getSharedLink("e1", REG)).toEqual({ primary: { kind: "site", url: "https://nuit.evenements.exemple.org" }, registrationUrl: REG, sitePending: false });
  });

  it("domaine dédié approuvé : prioritaire ; domaine en attente ignoré", async () => {
    prisma.ticketingSite.findUnique.mockResolvedValue({ ...SITE, domain: { host: "nuitdelatraversee.fr", status: "APPROVED" } });
    expect((await getSharedLink("e1", REG)).primary.url).toBe("https://nuitdelatraversee.fr");
    prisma.ticketingSite.findUnique.mockResolvedValue({ ...SITE, domain: { host: "nuitdelatraversee.fr", status: "PENDING" } });
    expect((await getSharedLink("e1", REG)).primary.url).toBe("https://nuit.evenements.exemple.org");
  });

  it("site non publié ou église sans sites : inscription, site signalé", async () => {
    prisma.ticketingSite.findUnique.mockResolvedValue({ ...SITE, publishedAt: null });
    expect(await getSharedLink("e1", REG)).toMatchObject({ primary: { kind: "registration" }, sitePending: true });
    prisma.ticketingSite.findUnique.mockResolvedValue(SITE);
    prisma.ticketingSiteSettings.findUnique.mockResolvedValue({ enabled: false });
    expect(await getSharedLink("e1", REG)).toMatchObject({ primary: { kind: "registration" }, sitePending: true });
  });
});
