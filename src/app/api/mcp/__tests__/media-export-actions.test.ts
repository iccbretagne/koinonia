/**
 * Tests — export de photos par l'assistant IA (spec 096, ADR-0035) : audience (prédicat
 * `mediaPhotosExporter`), aperçu sans écriture, événement sans photo validée refusé, empreinte
 * périmée ⇒ CHANGED, jeton rendu une seule fois, statut sans jeton ni nom de fichier, droits de
 * révocation, libellés, et « exportables » dans `media.events`.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { viewerFor } from "../../assistant/__tests__/viewers";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a), withAuditContext: async (_e: unknown, fn: () => unknown) => fn() }));
const rights = { gallery: true };
const perms = new Set<string>();
vi.mock("@/lib/auth", () => ({
  canMediaView: vi.fn(async () => true),
  canMediaUpload: vi.fn(async () => true),
  canMediaReview: vi.fn(async () => true),
  canMediaGallery: vi.fn(async () => rights.gallery),
  hasChurchPermission: vi.fn(async (_s: unknown, p: string) => perms.has(p)),
}));
let stored: unknown = null;
const mcp = {
  createConfirmation: vi.fn(async (_g: string, _a: string, payload: unknown) => {
    stored = payload;
    return { token: "kmx_tok", expiresAt: new Date("2099-01-01T00:05:00Z") };
  }),
  // Usage unique : la confirmation est effacée à la première lecture.
  consumeConfirmation: vi.fn(async () => {
    const s = stored;
    stored = null;
    return s;
  }),
  publicOrigin: () => "https://koinonia.test",
};
vi.mock("@/modules/mcp", () => mcp);
const exportable = { count: 12, bytes: 25 * 1024 * 1024 };
const media = {
  exportablePhotos: vi.fn(async () => ({ ...exportable })),
  createExportTicket: vi.fn(async (input: { maxFiles: number }) => ({
    token: `kme_${"Z".repeat(43)}`,
    ticket: { id: "t1", maxFiles: input.maxFiles, expiresAt: new Date("2099-01-01T18:00:00Z") },
  })),
  getExportTicket: vi.fn(),
  revokeExportTicket: vi.fn(async () => true),
  exportStatus: vi.fn(async () => [] as unknown[]),
};
vi.mock("@/modules/media", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/modules/media")>()), ...media }));

const a = await import("../_actions/media");
const { ACTION_LABELS } = await import("../_actions/labels");
const { MEDIA_QUESTIONS } = await import("../../assistant/_data/media");

const ctx = (role = "ADMIN") => ({ session: { user: { id: "u1" } } as never, churchId: "c1", viewer: viewerFor(role), grantId: "g1" });
const action = (name: string) => a.MEDIA_ACTIONS.find((x) => x.name === name)!;
const run = (name: string, input: unknown, c = ctx()) => action(name).run(input as never, c);

beforeEach(() => {
  vi.clearAllMocks();
  stored = null;
  rights.gallery = true;
  perms.clear();
  exportable.count = 12;
  exportable.bytes = 25 * 1024 * 1024;
  prismaMock.mediaEvent.findFirst.mockResolvedValue({ id: "me1", name: "Culte", date: new Date("2099-12-06T09:00:00Z") });
});

describe("audience et libellés", () => {
  it("prédicat mediaPhotosExporter : ticket, révocation et statut d'export ; rien sans le module", () => {
    const names = (predicates: string[], modules?: string[]) =>
      a.MEDIA_ACTIONS.filter((x) => x.available(viewerFor("STAR", { predicates, ...(modules ? { modules } : {}) }))).map((x) => x.name);
    expect(names(["mediaPhotosExporter"])).toEqual([
      "media_export_ticket_preview",
      "media_export_ticket_confirm",
      "revoke_media_export_ticket_preview",
      "revoke_media_export_ticket_confirm",
      "media_export_status",
    ]);
    expect(names(["mediaPhotosImporter"])).not.toContain("media_export_ticket_preview");
    expect(names(["mediaPhotosExporter"], [])).toEqual([]);
  });

  it("chaque action confirmée a son libellé", () => {
    expect(ACTION_LABELS.media_export_ticket).toBeTruthy();
    expect(ACTION_LABELS.revoke_media_export_ticket).toBeTruthy();
  });
});

describe("ticket d'export", () => {
  it("aperçu : événement, n photos validées, taille estimée, expiration, rappel ; rien d'écrit, aucun jeton", async () => {
    const out = await run("media_export_ticket_preview", { mediaEventId: "me1" });
    expect(out.text).toContain("12 photo(s) validée(s), environ 25 Mo");
    expect(out.text).toContain("Valable 6 h");
    expect(out.text).toContain("ne passent pas par la conversation");
    expect(out.text).not.toContain("kme_");
    expect(media.createExportTicket).not.toHaveBeenCalled();
    expect(logAudit).not.toHaveBeenCalled();
    expect(stored).toMatchObject({ churchId: "c1", payload: { mediaEventId: "me1", maxFiles: 2000 } });
  });

  it("événement sans photo validée : refusé, aucune confirmation préparée", async () => {
    exportable.count = 0;
    const out = await run("media_export_ticket_preview", { mediaEventId: "me1" });
    expect(out.text).toContain("Aucune photo validée");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("sans accès à la galerie : refus explicite ; événement d'une autre église : introuvable", async () => {
    rights.gallery = false;
    expect((await run("media_export_ticket_preview", { mediaEventId: "me1" })).text).toContain("galerie médias");
    rights.gallery = true;
    prismaMock.mediaEvent.findFirst.mockResolvedValue(null);
    expect((await run("media_export_ticket_preview", { mediaEventId: "meX" })).text).toContain("introuvable");
    expect(prismaMock.mediaEvent.findFirst.mock.calls[0][0].where).toEqual({ id: "meX", churchId: "c1" });
  });

  it("nombre de photos validées changé depuis l'aperçu : CHANGED, rien de créé", async () => {
    await run("media_export_ticket_preview", { mediaEventId: "me1" });
    exportable.count = 13;
    expect((await run("media_export_ticket_confirm", { confirmation: "kmx_tok" })).text).toContain("ont changé");
    expect(media.createExportTicket).not.toHaveBeenCalled();
  });

  it("confirmation : jeton rendu une seule fois avec la commande et le script ; ouverture journalisée", async () => {
    await run("media_export_ticket_preview", { mediaEventId: "me1", maxFiles: 50 });
    const out = await run("media_export_ticket_confirm", { confirmation: "kmx_tok" });
    expect(media.createExportTicket).toHaveBeenCalledWith(expect.objectContaining({ churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: "g1", maxFiles: 50 }));
    expect(out.text).toContain(`$env:KOINONIA_TICKET = 'kme_${"Z".repeat(43)}'`);
    expect(out.text).toContain("-File .\\koinonia-export-photos.ps1");
    expect(out.text).toContain("-Destination '");
    expect(out.text).toContain("-Koinonia 'https://koinonia.test'");
    expect(out.text).toContain("-Appliquer");
    expect(out.text).toContain("https://koinonia.test/outils/koinonia-export-photos.ps1");
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "CREATE", entityType: "MediaExportTicket", entityId: "t1" }));

    // Deuxième confirmation avec le même jeton : expiré, aucun second ticket ni jeton.
    const again = await run("media_export_ticket_confirm", { confirmation: "kmx_tok" });
    expect(again.text).not.toContain("kme_");
    expect(media.createExportTicket).toHaveBeenCalledTimes(1);
  });
});

describe("révocation et statut", () => {
  const ticket = { id: "t1", churchId: "c1", createdById: "u2", revokedAt: null, createdAt: new Date(), mediaEvent: { name: "Culte" } };

  it("ni auteur ni media:manage : refus ; media:manage : révoque ; autre église : introuvable", async () => {
    media.getExportTicket.mockResolvedValue(ticket);
    expect((await run("revoke_media_export_ticket_preview", { ticketId: "t1" })).text).toContain("ni son auteur");
    perms.add("media:manage");
    await run("revoke_media_export_ticket_preview", { ticketId: "t1" });
    await run("revoke_media_export_ticket_confirm", { confirmation: "kmx_tok" });
    expect(media.revokeExportTicket).toHaveBeenCalledWith("t1", "u1");
    media.getExportTicket.mockResolvedValue({ ...ticket, churchId: "c2", createdById: "u1" });
    expect((await run("revoke_media_export_ticket_preview", { ticketId: "t1" })).text).toContain("introuvable");
  });

  it("statut : compteurs, jamais le jeton ni un nom de fichier ; les siens sans media:manage", async () => {
    media.exportStatus.mockResolvedValue([
      {
        id: "t1", state: "ACTIVE", author: { id: "u1", name: "Marie" }, createdAt: new Date(), expiresAt: new Date(), maxFiles: 10,
        served: 5, written: 3, present: 1, errors: 1, mediaEvent: { id: "me1", name: "Culte", date: new Date() },
      },
    ]);
    const out = await run("media_export_status", { mediaEventId: "me1" });
    expect(media.exportStatus).toHaveBeenCalledWith({ churchId: "c1", ticketId: undefined, mediaEventId: "me1", createdById: "u1" });
    expect(out.text).toContain("5 servie(s), 3 écrite(s), 1 déjà présente(s), 1 en erreur");
    expect(JSON.stringify(out)).not.toMatch(/kme_|hash|filename|\.jpg/);
    perms.add("media:manage");
    await run("media_export_status", {});
    expect(media.exportStatus).toHaveBeenLastCalledWith({ churchId: "c1", ticketId: undefined, mediaEventId: undefined });
    rights.gallery = false;
    expect((await run("media_export_status", {})).text).toContain("galerie médias");
  });
});

describe("media.events : exportables", () => {
  it("nombre de photos validées par événement", async () => {
    prismaMock.mediaEvent.findMany.mockResolvedValue([{ id: "me1", name: "Culte", date: new Date("2099-12-06T09:00:00Z"), planningEvent: null }]);
    prismaMock.mediaPhoto.groupBy.mockResolvedValue([
      { mediaEventId: "me1", status: "PENDING", _count: { _all: 2 } },
      { mediaEventId: "me1", status: "APPROVED", _count: { _all: 5 } },
    ]);
    const out = JSON.stringify(
      await MEDIA_QUESTIONS[0].run({ session: { user: { id: "u1" } } as never, churchId: "c1", viewer: viewerFor("STAR", { predicates: ["mediaPhotosViewer"] }), params: {} as never })
    );
    expect(out).toContain("exportables : 5");
  });
});
