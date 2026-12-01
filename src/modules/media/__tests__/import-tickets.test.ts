/**
 * Tests — tickets d'import de photos (spec 095, ADR-0035) : jeton `kmi_` dont seule l'empreinte
 * est stockée, état du ticket, réservation (doublons, reprise, quota sous verrou), révocation
 * idempotente et maintenance (envois non terminés, bilan journalisé, purge).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));
const deleteMediaFile = vi.fn(async (_k: string) => {});
vi.mock("@/modules/storage", () => ({
  deleteMediaFile: (k: string) => deleteMediaFile(k),
  getQuarantineKey: (eventId: string, id: string, ext: string) => `quarantine/${eventId}/${id}.${ext}`,
}));

const t = await import("../services/import-tickets");

const NOW = new Date("2099-06-01T12:00:00Z");
const counts = (c: Partial<{ received: number; processed: number; duplicates: number; rejected: number }> = {}) => ({
  received: 0,
  processed: 0,
  duplicates: 0,
  rejected: 0,
  ...c,
});
const ticket = { id: "t1", mediaEventId: "me1", maxFiles: 2 };
const file = { filename: "Café.jpg", mimeType: "image/jpeg", ext: "jpg", contentHash: "A".repeat(64) };

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.mediaImportItem.findUnique.mockResolvedValue(null);
  prismaMock.mediaPhoto.findFirst.mockResolvedValue(null);
  prismaMock.mediaImportItem.count.mockResolvedValue(0);
  prismaMock.mediaImportItem.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "i-new", ...data }));
  prismaMock.$queryRaw.mockResolvedValue([]);
});

describe("jeton", () => {
  it("kmi_ + 32 octets base64url ; seule l'empreinte SHA-256 est enregistrée", async () => {
    prismaMock.mediaImportTicket.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "t1", ...data }));
    const { token, ticket: created } = await t.createImportTicket({ churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: "g1", now: NOW });
    expect(token).toMatch(t.IMPORT_TOKEN_PATTERN);
    const data = prismaMock.mediaImportTicket.create.mock.calls[0][0].data;
    expect(JSON.stringify(data)).not.toContain(token);
    expect(data.hash).toBe(t.hashImportToken(token));
    expect(data.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(created.expiresAt).toEqual(new Date(NOW.getTime() + t.IMPORT_TICKET_TTL_MS));
    expect(data.maxFiles).toBe(t.IMPORT_TICKET_MAX_FILES);
  });

  it("plafond borné à 1..2000", async () => {
    prismaMock.mediaImportTicket.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "t1", ...data }));
    await t.createImportTicket({ churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: null, maxFiles: 99_999 });
    await t.createImportTicket({ churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: null, maxFiles: 0 });
    expect(prismaMock.mediaImportTicket.create.mock.calls.map((c) => c[0].data.maxFiles)).toEqual([2000, 1]);
  });

  it("jeton mal formé : aucune requête en base", async () => {
    expect(await t.findTicketByToken("kmi_court")).toBeNull();
    expect(await t.findTicketByToken(`kmx_${"a".repeat(43)}`)).toBeNull();
    expect(prismaMock.mediaImportTicket.findUnique).not.toHaveBeenCalled();
    await t.findTicketByToken(`kmi_${"a".repeat(43)}`);
    expect(prismaMock.mediaImportTicket.findUnique).toHaveBeenCalledWith({ where: { hash: t.hashImportToken(`kmi_${"a".repeat(43)}`) } });
  });
});

describe("état du ticket", () => {
  const base = { revokedAt: null, expiresAt: new Date(NOW.getTime() + 1000), maxFiles: 2 };
  it("révoqué > expiré > épuisé > actif ; doublons et refus ne consomment pas le quota", () => {
    expect(t.ticketState({ ...base, revokedAt: NOW, expiresAt: new Date(0) }, counts(), NOW)).toBe("REVOKED");
    expect(t.ticketState({ ...base, expiresAt: NOW }, counts(), NOW)).toBe("EXPIRED");
    expect(t.ticketState(base, counts({ received: 1, processed: 1 }), NOW)).toBe("EXHAUSTED");
    expect(t.ticketState(base, counts({ processed: 1, duplicates: 5, rejected: 5 }), NOW)).toBe("ACTIVE");
  });
});

describe("réservation", () => {
  it("nouveau fichier : élément créé sous verrou du ticket, nom en NFC, empreinte en minuscules", async () => {
    const out = await t.reserveImportItem(ticket, file);
    expect(out.status).toBe("UPLOAD");
    expect(prismaMock.$queryRaw).toHaveBeenCalled();
    const data = prismaMock.mediaImportItem.create.mock.calls[0][0].data;
    expect(data.filename).toBe("Café.jpg".normalize("NFC"));
    expect(data.contentHash).toBe("a".repeat(64));
  });

  it("quota atteint (en cours + traités) : EXHAUSTED, rien de créé", async () => {
    prismaMock.mediaImportItem.count.mockResolvedValue(2);
    expect((await t.reserveImportItem(ticket, file)).status).toBe("EXHAUSTED");
    expect(prismaMock.mediaImportItem.count.mock.calls[0][0].where.status).toEqual({ in: ["RECEIVED", "PROCESSED"] });
    expect(prismaMock.mediaImportItem.create).not.toHaveBeenCalled();
  });

  it("photo déjà dans l'événement : DUPLICATE enregistré, aucun dépôt", async () => {
    prismaMock.mediaPhoto.findFirst.mockResolvedValue({ id: "p1" });
    expect((await t.reserveImportItem(ticket, file)).status).toBe("DUPLICATE");
    expect(prismaMock.mediaImportItem.upsert.mock.calls[0][0].create.status).toBe("DUPLICATE");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("déjà traité par ce ticket : DUPLICATE ; reçu sans confirmation : reprise du même élément, même quota plein", async () => {
    prismaMock.mediaImportItem.findUnique.mockResolvedValueOnce({ id: "i1", status: "PROCESSED" });
    expect((await t.reserveImportItem(ticket, file)).status).toBe("DUPLICATE");

    prismaMock.mediaImportItem.findUnique.mockResolvedValueOnce({ id: "i1", status: "RECEIVED" });
    prismaMock.mediaImportItem.update.mockResolvedValue({ id: "i1", status: "RECEIVED" });
    prismaMock.mediaImportItem.count.mockResolvedValue(2);
    const out = await t.reserveImportItem(ticket, file);
    expect(out).toEqual({ status: "UPLOAD", item: { id: "i1", status: "RECEIVED" } });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("refusé auparavant : réutilisé (repasse RECEIVED) si le quota le permet", async () => {
    prismaMock.mediaImportItem.findUnique.mockResolvedValueOnce({ id: "i1", status: "REJECTED" });
    prismaMock.mediaImportItem.update.mockResolvedValue({ id: "i1", status: "RECEIVED" });
    expect((await t.reserveImportItem(ticket, file)).status).toBe("UPLOAD");
    expect(prismaMock.mediaImportItem.update.mock.calls[0][0].data).toMatchObject({ status: "RECEIVED", reason: null });
  });
});

describe("révocation", () => {
  it("journalisée une fois ; déjà révoqué ⇒ false, rien de journalisé", async () => {
    prismaMock.mediaImportTicket.updateMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.mediaImportTicket.findUnique.mockResolvedValue({ churchId: "c1", mediaEventId: "me1" });
    expect(await t.revokeImportTicket("t1", "u2", NOW)).toBe(true);
    expect(prismaMock.mediaImportTicket.updateMany.mock.calls[0][0]).toEqual({
      where: { id: "t1", revokedAt: null },
      data: { revokedAt: NOW, revokedById: "u2" },
    });
    expect(logAudit).toHaveBeenCalledTimes(1);

    prismaMock.mediaImportTicket.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await t.revokeImportTicket("t1", "u2", NOW)).toBe(false);
    expect(logAudit).toHaveBeenCalledTimes(1);
  });
});

describe("maintenance", () => {
  it("envoi non terminé refusé et quarantaine supprimée ; bilan des tickets terminés ; purge à 30 jours", async () => {
    prismaMock.mediaImportItem.findMany.mockResolvedValue([{ id: "i9", ext: "jpg", ticket: { mediaEventId: "me1" } }]);
    prismaMock.mediaImportItem.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.mediaImportTicket.findMany.mockResolvedValue([
      { id: "tEnd", churchId: "c1", mediaEventId: "me1", createdById: "u1", revokedAt: null, expiresAt: new Date(NOW.getTime() - 1), maxFiles: 10 },
      { id: "tIdle", churchId: "c1", mediaEventId: "me1", createdById: "u1", revokedAt: null, expiresAt: new Date(NOW.getTime() + 3_600_000), maxFiles: 10 },
    ]);
    prismaMock.mediaImportItem.groupBy.mockResolvedValue([
      { ticketId: "tEnd", status: "PROCESSED", _count: { _all: 3 } },
      { ticketId: "tEnd", status: "DUPLICATE", _count: { _all: 1 } },
    ]);
    prismaMock.mediaImportTicket.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.mediaImportItem.deleteMany.mockResolvedValue({ count: 4 });

    const out = await t.runMediaImportMaintenance(NOW);

    expect(prismaMock.mediaImportItem.updateMany.mock.calls[0][0]).toEqual({
      where: { id: "i9", status: "RECEIVED" },
      data: { status: "REJECTED", reason: t.REJECT_UNFINISHED },
    });
    expect(deleteMediaFile).toHaveBeenCalledWith("quarantine/me1/import-i9.jpg");
    expect(out).toEqual({ staleItems: 1, summarized: 1, purgedItems: 4 });
    expect(logAudit).toHaveBeenCalledTimes(1);
    expect(logAudit.mock.calls[0][0]).toMatchObject({
      action: "CREATE",
      entityType: "MediaEvent",
      entityId: "me1",
      details: { kind: "photo-import", ticketId: "tEnd", processed: 3, duplicates: 1, rejected: 0 },
    });
  });
});
