/**
 * Tests — photos d'événements par l'assistant IA (spec 095, ADR-0035) : création d'événements
 * médias (doublons, événements du calendrier proposés, lien vérifié), ticket d'import (droits
 * envoyer ET valider, jeton rendu une seule fois à la confirmation), révocation, état des imports
 * (jamais le jeton) et question de données `media.events`.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { isDataRefusal } from "@/core/assistant";
import { viewerFor } from "../../assistant/__tests__/viewers";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn(), withAuditContext: async (_e: unknown, fn: () => unknown) => fn() }));
const rights = { view: true, upload: true, review: true };
const perms = new Set<string>();
vi.mock("@/lib/auth", () => ({
  canMediaView: vi.fn(async () => rights.view),
  canMediaUpload: vi.fn(async () => rights.upload),
  canMediaReview: vi.fn(async () => rights.review),
  hasChurchPermission: vi.fn(async (_s: unknown, p: string) => perms.has(p)),
}));
let stored: unknown = null;
const mcp = {
  createConfirmation: vi.fn(async (_g: string, _a: string, payload: unknown) => {
    stored = payload;
    return { token: "kmx_tok", expiresAt: new Date("2099-01-01T00:05:00Z") };
  }),
  consumeConfirmation: vi.fn(async () => stored),
  publicOrigin: () => "https://koinonia.test",
};
vi.mock("@/modules/mcp", () => mcp);
const media = {
  createMediaEvent: vi.fn(async (input: { name: string }) => ({ id: `me-${input.name}`, name: input.name })),
  findDuplicateMediaEvents: vi.fn(async (_c: string, list: unknown[]) => list.map(() => null) as unknown[]),
  createImportTicket: vi.fn(async (input: { maxFiles: number }) => ({
    token: `kmi_${"Z".repeat(43)}`,
    ticket: { id: "t1", maxFiles: input.maxFiles, expiresAt: new Date("2099-01-01T18:00:00Z") },
  })),
  getImportTicket: vi.fn(),
  revokeImportTicket: vi.fn(async () => true),
  importStatus: vi.fn(async () => [] as unknown[]),
};
vi.mock("@/modules/media", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/modules/media")>()), ...media }));

const a = await import("../_actions/media");
const { MEDIA_QUESTIONS } = await import("../../assistant/_data/media");

const ctx = (role = "ADMIN") => ({ session: { user: { id: "u1" } } as never, churchId: "c1", viewer: viewerFor(role), grantId: "g1" });
const action = (name: string) => a.MEDIA_ACTIONS.find((x) => x.name === name)!;
const run = (name: string, input: unknown, c = ctx()) => action(name).run(input as never, c);

beforeEach(() => {
  vi.clearAllMocks();
  stored = null;
  rights.view = rights.upload = rights.review = true;
  perms.clear();
  prismaMock.event.findMany.mockResolvedValue([]);
  prismaMock.mediaEvent.findFirst.mockResolvedValue({ id: "me1", name: "Culte", date: new Date("2099-12-06T09:00:00Z") });
});

describe("disponibilité", () => {
  it("par prédicat : lecteur (état), envoyeur (événements, révocation), importateur (ticket)", () => {
    const names = (predicates: string[]) => a.MEDIA_ACTIONS.filter((x) => x.available(viewerFor("STAR", { predicates }))).map((x) => x.name);
    expect(names([])).toEqual([]);
    expect(names(["mediaPhotosViewer"])).toEqual(["media_import_status"]);
    expect(names(["mediaPhotosViewer", "mediaPhotosUploader"])).toEqual(expect.arrayContaining(["create_media_events_preview", "revoke_media_import_ticket_confirm"]));
    expect(names(["mediaPhotosViewer", "mediaPhotosUploader"])).not.toContain("media_import_ticket_preview");
    expect(names(["mediaPhotosImporter"])).toEqual(["media_import_ticket_preview", "media_import_ticket_confirm"]);
    expect(a.MEDIA_ACTIONS.filter((x) => x.available(viewerFor("ADMIN", { predicates: ["mediaPhotosImporter"], modules: [] })))).toEqual([]);
  });
});

describe("créer des événements médias", () => {
  it("aperçu : doublon signalé et non recréé, événements du calendrier du jour proposés ; rien de créé", async () => {
    media.findDuplicateMediaEvents.mockResolvedValueOnce([{ id: "meX", name: "Culte", date: new Date() }, null]);
    prismaMock.event.findMany.mockResolvedValue([{ id: "ev1", title: "Culte de célébration", date: new Date("2099-12-13T09:00:00Z") }]);
    const out = await run("create_media_events_preview", { events: [{ name: "Culte", date: "2099-12-06" }, { name: "Baptêmes", date: "2099-12-13" }] });
    expect(out.text).toContain("existe déjà (mediaEventId meX), non recréé");
    expect(out.text).toContain("Culte de célébration à 10:00 [planningEventId ev1]");
    expect(out.text).toContain("1 événement(s) médias à créer");
    expect(media.createMediaEvent).not.toHaveBeenCalled();
  });

  it("événement du calendrier d'une autre église : refus", async () => {
    prismaMock.event.findMany.mockResolvedValue([]);
    const out = await run("create_media_events_preview", { events: [{ name: "Culte", date: "2099-12-06", planningEventId: "evOther" }] });
    expect(out.text).toContain("inconnu dans cette église");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("confirmation : crée au nom de la personne ; doublon apparu entre-temps ⇒ rien de fait", async () => {
    await run("create_media_events_preview", { events: [{ name: "Culte", date: "2099-12-06" }] });
    const done = await run("create_media_events_confirm", { confirmation: "kmx_tok" });
    expect(media.createMediaEvent).toHaveBeenCalledWith(expect.objectContaining({ churchId: "c1", name: "Culte", date: "2099-12-06", createdById: "u1", planningEventId: null }));
    expect(done.text).toContain("mediaEventId me-Culte");

    vi.clearAllMocks();
    await run("create_media_events_preview", { events: [{ name: "Culte", date: "2099-12-06" }] });
    media.findDuplicateMediaEvents.mockResolvedValueOnce([{ id: "meY", name: "Culte", date: new Date() }]);
    expect((await run("create_media_events_confirm", { confirmation: "kmx_tok" })).text).toContain("ont changé");
    expect(media.createMediaEvent).not.toHaveBeenCalled();
  });

  it("sans droit d'envoyer : refus", async () => {
    rights.upload = false;
    expect((await run("create_media_events_preview", { events: [{ name: "Culte", date: "2099-12-06" }] })).text).toContain("pas ce droit");
  });
});

describe("ticket d'import", () => {
  it("aperçu : événement, plafond, durée, validées à votre nom ; aucun jeton", async () => {
    const out = await run("media_import_ticket_preview", { mediaEventId: "me1", maxFiles: 300 });
    expect(out.text).toContain("Jusqu'à 300 photos");
    expect(out.text).toContain("validées, à votre nom");
    expect(out.text).not.toContain("kmi_");
    expect(media.createImportTicket).not.toHaveBeenCalled();
  });

  it("Secrétaire (envoie sans valider) : refus explicite", async () => {
    rights.review = false;
    const out = await run("media_import_ticket_preview", { mediaEventId: "me1" });
    expect(out.text).toContain("valider des photos");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("événement d'une autre église : introuvable", async () => {
    prismaMock.mediaEvent.findFirst.mockResolvedValue(null);
    expect((await run("media_import_ticket_preview", { mediaEventId: "meX" })).text).toContain("introuvable");
    expect(prismaMock.mediaEvent.findFirst.mock.calls[0][0].where).toEqual({ id: "meX", churchId: "c1" });
  });

  it("confirmation : jeton rendu une fois avec la commande et l'adresse du script ; droits revérifiés", async () => {
    await run("media_import_ticket_preview", { mediaEventId: "me1" });
    const out = await run("media_import_ticket_confirm", { confirmation: "kmx_tok" });
    expect(media.createImportTicket).toHaveBeenCalledWith(expect.objectContaining({ churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: "g1", maxFiles: 2000 }));
    expect(out.text).toContain(`$env:KOINONIA_TICKET = 'kmi_${"Z".repeat(43)}'`);
    expect(out.text).toContain("powershell -NoProfile -ExecutionPolicy Bypass -File .\\koinonia-import-photos.ps1 -Source '");
    expect(out.text).toContain("-Koinonia 'https://koinonia.test'");
    expect(out.text).toContain("-Appliquer");
    expect(out.text).toContain("https://koinonia.test/outils/koinonia-import-photos.ps1");

    vi.clearAllMocks();
    await run("media_import_ticket_preview", { mediaEventId: "me1" });
    rights.review = false;
    expect((await run("media_import_ticket_confirm", { confirmation: "kmx_tok" })).text).toContain("valider des photos");
    expect(media.createImportTicket).not.toHaveBeenCalled();
  });
});

describe("révocation et état", () => {
  const ticket = { id: "t1", churchId: "c1", createdById: "u2", revokedAt: null, createdAt: new Date(), mediaEvent: { name: "Culte" } };

  it("ni auteur ni media:manage : refus ; media:manage : révoque", async () => {
    media.getImportTicket.mockResolvedValue(ticket);
    expect((await run("revoke_media_import_ticket_preview", { ticketId: "t1" })).text).toContain("ni son auteur");
    perms.add("media:manage");
    await run("revoke_media_import_ticket_preview", { ticketId: "t1" });
    await run("revoke_media_import_ticket_confirm", { confirmation: "kmx_tok" });
    expect(media.revokeImportTicket).toHaveBeenCalledWith("t1", "u1");
  });

  it("ticket d'une autre église : introuvable", async () => {
    media.getImportTicket.mockResolvedValue({ ...ticket, churchId: "c2", createdById: "u1" });
    expect((await run("revoke_media_import_ticket_preview", { ticketId: "t1" })).text).toContain("introuvable");
  });

  it("état : compteurs et motifs, jamais le jeton ; sans droit de voir : refus", async () => {
    media.importStatus.mockResolvedValue([
      {
        id: "t1", state: "ACTIVE", author: { id: "u1", name: "Marie" }, createdAt: new Date(), expiresAt: new Date(), maxFiles: 10,
        received: 1, processed: 3, duplicates: 2, rejected: 1, mediaEvent: { id: "me1", name: "Culte", date: new Date() },
        rejections: [{ filename: "x.gif", reason: "Contenu non reconnu comme une photo JPEG, PNG ou WebP", at: new Date() }],
      },
    ]);
    const out = await run("media_import_status", { mediaEventId: "me1" });
    expect(media.importStatus).toHaveBeenCalledWith({ churchId: "c1", ticketId: undefined, mediaEventId: "me1" });
    expect(out.text).toContain("3 traitée(s), 1 en cours de réception, 2 déjà présente(s), 1 refusée(s)");
    expect(out.text).toContain("x.gif");
    expect(JSON.stringify(out)).not.toMatch(/kmi_|hash/);
    rights.view = false;
    expect((await run("media_import_status", {})).text).toContain("pas ce droit");
  });
});

describe("question de données media.events", () => {
  const q = MEDIA_QUESTIONS[0];
  const runQ = (predicates: string[], params = {}) =>
    q.run({ session: { user: { id: "u1" } } as never, churchId: "c1", viewer: viewerFor("STAR", { predicates }), params: params as never });

  it("sans le prédicat de l'écran : refus, aucune requête", async () => {
    const out = await runQ([]);
    expect(prismaMock.mediaEvent.findMany).not.toHaveBeenCalled();
    expect(isDataRefusal(out)).toBe(true);
  });

  it("identifiants, événement lié et photos par état, dans l'église de la connexion", async () => {
    prismaMock.mediaEvent.findMany.mockResolvedValue([
      { id: "me1", name: "Culte", date: new Date("2099-12-06T09:00:00Z"), planningEvent: { title: "Culte de célébration", date: new Date("2099-12-06T09:00:00Z") } },
    ]);
    prismaMock.mediaPhoto.groupBy.mockResolvedValue([
      { mediaEventId: "me1", status: "PENDING", _count: { _all: 2 } },
      { mediaEventId: "me1", status: "APPROVED", _count: { _all: 5 } },
    ]);
    const out = JSON.stringify(await runQ(["mediaPhotosViewer"], { month: "2099-12" }));
    expect(prismaMock.mediaEvent.findMany.mock.calls[0][0].where.churchId).toBe("c1");
    expect(out).toContain("mediaEventId me1");
    expect(out).toContain("Culte de célébration");
    expect(out).toContain("7 photo(s) : 2 en attente, 5 validées");
  });
});
