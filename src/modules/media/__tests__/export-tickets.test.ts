/**
 * Tests — tickets d'export de photos (spec 096, ADR-0035) : jeton `kme_` dont seule l'empreinte
 * est stockée, nom proposé en `.jpg`, liste paginée des photos validées, quota sur les photos
 * distinctes (reprise sans consommer), résultat rapporté limité au ticket, révocation et
 * maintenance (bilan unique, purge à 30 jours).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { Prisma } from "@/generated/prisma/client";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));

const t = await import("../services/export-tickets");

const NOW = new Date("2099-06-01T12:00:00Z");
const ticket = { id: "t1", maxFiles: 2 };
const photo = { id: "p1", filename: "Café.png" };

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.mediaExportItem.findUnique.mockResolvedValue(null);
  prismaMock.mediaExportItem.count.mockResolvedValue(0);
  prismaMock.mediaExportItem.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "i-new", ...data }));
  prismaMock.$queryRaw.mockResolvedValue([]);
});

describe("jeton", () => {
  it("kme_ + 32 octets base64url ; seule l'empreinte est enregistrée ; plafond borné", async () => {
    prismaMock.mediaExportTicket.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "t1", ...data }));
    const { token, ticket: created } = await t.createExportTicket({ churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: "g1", now: NOW });
    expect(token).toMatch(t.EXPORT_TOKEN_PATTERN);
    const data = prismaMock.mediaExportTicket.create.mock.calls[0][0].data;
    expect(JSON.stringify(data)).not.toContain(token);
    expect(data.hash).toBe(t.hashExportToken(token));
    expect(created.expiresAt).toEqual(new Date(NOW.getTime() + t.EXPORT_TICKET_TTL_MS));
    expect(data.maxFiles).toBe(2000);
    await t.createExportTicket({ churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: null, maxFiles: 99_999 });
    expect(prismaMock.mediaExportTicket.create.mock.calls[1][0].data.maxFiles).toBe(2000);
  });

  it("jeton d'import ou mal formé : jamais cherché (aucune requête)", async () => {
    expect(await t.findExportTicketByToken(`kmi_${"a".repeat(43)}`)).toBeNull();
    expect(await t.findExportTicketByToken("kme_court")).toBeNull();
    expect(prismaMock.mediaExportTicket.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.mediaImportTicket.findUnique).not.toHaveBeenCalled();
  });
});

describe("nom proposé", () => {
  it("l'original stocké est un JPEG : extension remplacée par .jpg, .jpg/.jpeg gardées, NFC", () => {
    expect(t.exportFilename("IMG_01.png")).toBe("IMG_01.jpg");
    expect(t.exportFilename("IMG_01.webp")).toBe("IMG_01.jpg");
    expect(t.exportFilename("IMG_01.JPG")).toBe("IMG_01.JPG");
    expect(t.exportFilename("IMG_01.jpeg")).toBe("IMG_01.jpeg");
    expect(t.exportFilename("sans-extension")).toBe("sans-extension.jpg");
    expect(t.exportFilename("Café.png")).toBe("Café.jpg".normalize("NFC"));
  });
});

describe("état", () => {
  const base = { revokedAt: null, expiresAt: new Date(NOW.getTime() + 1000), maxFiles: 2 };
  it("révoqué > expiré > épuisé (photos distinctes servies) > actif", () => {
    expect(t.exportTicketState({ ...base, revokedAt: NOW, expiresAt: new Date(0) }, { served: 0 }, NOW)).toBe("REVOKED");
    expect(t.exportTicketState({ ...base, expiresAt: NOW }, { served: 0 }, NOW)).toBe("EXPIRED");
    expect(t.exportTicketState(base, { served: 2 }, NOW)).toBe("EXHAUSTED");
    expect(t.exportTicketState(base, { served: 1 }, NOW)).toBe("ACTIVE");
  });

  it("compteurs : servies = tous les éléments ; écrites, déjà présentes, erreurs", async () => {
    prismaMock.mediaExportItem.groupBy.mockResolvedValue([
      { ticketId: "t1", status: "SIGNED", _count: { _all: 1 } },
      { ticketId: "t1", status: "WRITTEN", _count: { _all: 3 } },
      { ticketId: "t1", status: "PRESENT", _count: { _all: 2 } },
      { ticketId: "t1", status: "ERROR", _count: { _all: 1 } },
    ]);
    expect((await t.countExportItems(["t1"])).get("t1")).toEqual({ served: 7, written: 3, present: 2, errors: 1 });
  });
});

describe("liste des photos exportables", () => {
  it("photos validées de l'événement, triées par date d'envoi puis identifiant, curseur suivant", async () => {
    const rows = Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, filename: `a${i}.png`, size: 10 + i, uploadedAt: new Date(`2099-01-0${i + 1}T00:00:00Z`) }));
    prismaMock.mediaPhoto.findMany.mockResolvedValue(rows);
    prismaMock.mediaPhoto.count.mockResolvedValue(3);
    const page = await t.listExportPhotos("me1", undefined, 2);
    const args = prismaMock.mediaPhoto.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ mediaEventId: "me1", status: "APPROVED" });
    expect(args.orderBy).toEqual([{ uploadedAt: "asc" }, { id: "asc" }]);
    expect(page!.photos).toEqual([
      { photoId: "p0", filename: "a0.jpg", size: 10 },
      { photoId: "p1", filename: "a1.jpg", size: 11 },
    ]);
    expect(page!.total).toBe(3);
    expect(page!.nextCursor).toBeDefined();

    prismaMock.mediaPhoto.findMany.mockResolvedValue([rows[2]]);
    const next = await t.listExportPhotos("me1", page!.nextCursor, 2);
    expect(prismaMock.mediaPhoto.findMany.mock.calls[1][0].where.OR).toEqual([
      { uploadedAt: { gt: rows[1].uploadedAt } },
      { uploadedAt: rows[1].uploadedAt, id: { gt: "p1" } },
    ]);
    expect(next!.nextCursor).toBeUndefined();
  });

  it("curseur illisible : null", async () => {
    expect(await t.listExportPhotos("me1", "nimporte-quoi")).toBeNull();
    expect(prismaMock.mediaPhoto.findMany).not.toHaveBeenCalled();
  });

  it("photo signable : de cet événement et validée à l'instant", async () => {
    prismaMock.mediaPhoto.findFirst.mockResolvedValue(null);
    expect(await t.findExportablePhoto("me1", "p1")).toBeNull();
    expect(prismaMock.mediaPhoto.findFirst.mock.calls[0][0].where).toEqual({ id: "p1", mediaEventId: "me1", status: "APPROVED" });
  });
});

describe("quota sur les photos distinctes", () => {
  it("nouvelle photo : élément créé sous verrou du ticket, nom proposé en .jpg", async () => {
    const out = await t.reserveExportItem(ticket, photo);
    expect(out.status).toBe("OK");
    expect(prismaMock.$queryRaw).toHaveBeenCalled();
    expect(prismaMock.mediaExportItem.create.mock.calls[0][0].data).toEqual({ ticketId: "t1", photoId: "p1", filename: "Café.jpg" });
  });

  it("photo déjà servie : même élément, quota non consommé, même ticket plein", async () => {
    prismaMock.mediaExportItem.findUnique.mockResolvedValueOnce({ id: "i1", photoId: "p1", filename: "Café.jpg" });
    prismaMock.mediaExportItem.count.mockResolvedValue(2);
    expect(await t.reserveExportItem(ticket, photo)).toEqual({ status: "OK", item: { id: "i1", photoId: "p1", filename: "Café.jpg" } });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.mediaExportItem.create).not.toHaveBeenCalled();
  });

  it("nouvelle photo au-delà du plafond : EXHAUSTED, rien de créé", async () => {
    prismaMock.mediaExportItem.count.mockResolvedValue(2);
    expect((await t.reserveExportItem(ticket, photo)).status).toBe("EXHAUSTED");
    expect(prismaMock.mediaExportItem.count.mock.calls[0][0].where).toEqual({ ticketId: "t1" });
    expect(prismaMock.mediaExportItem.create).not.toHaveBeenCalled();
  });

  it("course sur la même photo (P2002) : l'élément créé par l'autre est repris", async () => {
    prismaMock.$transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "7" }));
    prismaMock.mediaExportItem.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "i2" });
    expect(await t.reserveExportItem(ticket, photo)).toEqual({ status: "OK", item: { id: "i2" } });
  });
});

describe("résultat rapporté", () => {
  it("limité aux éléments de ce ticket ; motif seulement en erreur", async () => {
    prismaMock.mediaExportItem.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await t.markExportItem("t1", "p-autre", { status: "WRITTEN" })).toBe(false);
    expect(prismaMock.mediaExportItem.updateMany.mock.calls[0][0].where).toEqual({ ticketId: "t1", photoId: "p-autre" });

    prismaMock.mediaExportItem.updateMany.mockResolvedValue({ count: 1 });
    expect(await t.markExportItem("t1", "p1", { status: "ERROR", reason: "Disque plein" })).toBe(true);
    expect(prismaMock.mediaExportItem.updateMany.mock.calls[1][0].data).toEqual({ status: "ERROR", reason: "Disque plein" });
    await t.markExportItem("t1", "p1", { status: "PRESENT", reason: "ignoré" });
    expect(prismaMock.mediaExportItem.updateMany.mock.calls[2][0].data).toEqual({ status: "PRESENT", reason: null });
  });
});

describe("révocation", () => {
  it("journalisée une fois ; déjà révoqué ⇒ false", async () => {
    prismaMock.mediaExportTicket.updateMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.mediaExportTicket.findUnique.mockResolvedValue({ churchId: "c1", mediaEventId: "me1" });
    expect(await t.revokeExportTicket("t1", "u2", NOW)).toBe(true);
    expect(logAudit.mock.calls[0][0]).toMatchObject({ action: "UPDATE", entityType: "MediaExportTicket", entityId: "t1", churchId: "c1" });
    prismaMock.mediaExportTicket.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await t.revokeExportTicket("t1", "u2", NOW)).toBe(false);
    expect(logAudit).toHaveBeenCalledTimes(1);
  });
});

describe("statut", () => {
  it("filtre par auteur, sans jeton ni nom de fichier", async () => {
    prismaMock.mediaExportTicket.findMany.mockResolvedValue([
      { id: "t1", hash: "h".repeat(64), revokedAt: null, expiresAt: new Date(Date.now() + 3_600_000), maxFiles: 10, createdAt: new Date(), createdBy: { id: "u1", name: "Marie", displayName: null }, mediaEvent: { id: "me1", name: "Culte", date: new Date() } },
    ]);
    prismaMock.mediaExportItem.groupBy.mockResolvedValue([{ ticketId: "t1", status: "WRITTEN", _count: { _all: 4 } }]);
    const out = await t.exportStatus({ churchId: "c1", createdById: "u1" });
    expect(prismaMock.mediaExportTicket.findMany.mock.calls[0][0].where).toEqual({ churchId: "c1", createdById: "u1" });
    expect(out[0]).toMatchObject({ id: "t1", served: 4, written: 4, state: "ACTIVE" });
    expect(JSON.stringify(out)).not.toMatch(/hash|filename/);
  });
});

describe("maintenance", () => {
  it("bilan unique des tickets terminés (photo-export) ; ticket simplement inactif ignoré ; purge à 30 jours", async () => {
    prismaMock.mediaExportTicket.findMany.mockResolvedValue([
      { id: "tEnd", churchId: "c1", mediaEventId: "me1", createdById: "u1", revokedAt: null, expiresAt: new Date(NOW.getTime() - 1), maxFiles: 10 },
      { id: "tIdle", churchId: "c1", mediaEventId: "me1", createdById: "u1", revokedAt: null, expiresAt: new Date(NOW.getTime() + 3_600_000), maxFiles: 10 },
    ]);
    prismaMock.mediaExportItem.groupBy.mockResolvedValue([
      { ticketId: "tEnd", status: "WRITTEN", _count: { _all: 3 } },
      { ticketId: "tEnd", status: "PRESENT", _count: { _all: 1 } },
      { ticketId: "tEnd", status: "ERROR", _count: { _all: 1 } },
    ]);
    prismaMock.mediaExportTicket.updateMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.mediaExportItem.deleteMany.mockResolvedValue({ count: 5 });

    expect(await t.runMediaExportMaintenance(NOW)).toEqual({ summarized: 1, purgedItems: 5 });
    expect(prismaMock.mediaExportTicket.updateMany.mock.calls[0][0]).toEqual({ where: { id: "tEnd", summarizedAt: null }, data: { summarizedAt: NOW } });
    expect(logAudit).toHaveBeenCalledTimes(1);
    expect(logAudit.mock.calls[0][0]).toMatchObject({
      action: "CREATE",
      entityType: "MediaEvent",
      entityId: "me1",
      details: { kind: "photo-export", ticketId: "tEnd", served: 5, written: 3, present: 1, errors: 1 },
    });
    const cutoff = new Date(NOW.getTime() - 30 * 24 * 3_600_000);
    expect(prismaMock.mediaExportItem.deleteMany.mock.calls[0][0].where).toEqual({
      ticket: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] },
    });
  });

  it("déjà résumé entre-temps (prise conditionnelle) : aucun second bilan", async () => {
    prismaMock.mediaExportTicket.findMany.mockResolvedValue([
      { id: "tEnd", churchId: "c1", mediaEventId: "me1", createdById: "u1", revokedAt: NOW, expiresAt: NOW, maxFiles: 10 },
    ]);
    prismaMock.mediaExportItem.groupBy.mockResolvedValue([]);
    prismaMock.mediaExportTicket.updateMany.mockResolvedValueOnce({ count: 0 });
    prismaMock.mediaExportItem.deleteMany.mockResolvedValue({ count: 0 });
    expect((await t.runMediaExportMaintenance(NOW)).summarized).toBe(0);
    expect(logAudit).not.toHaveBeenCalled();
  });
});
