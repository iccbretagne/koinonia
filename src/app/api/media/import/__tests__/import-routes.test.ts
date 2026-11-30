/**
 * Tests — routes à ticket d'import (spec 095, ADR-0035) : Bearer seul (jamais l'adresse), débit
 * avant toute requête, ticket inconnu/expiré/révoqué/épuisé, droits réévalués (Secrétaire,
 * droits retirés, assistant coupé, connexion révoquée), élément d'un autre ticket, doublons,
 * reprise, photo créée validée au nom de l'auteur.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
const rate = { ok: true, keys: [] as string[] };
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: (key: string) => {
    rate.keys.push(key);
    return { success: rate.ok, remaining: 0 };
  },
  getClientIp: () => "203.0.113.9",
}));
const rights = { upload: true, review: true };
const auth = {
  buildSessionForUser: vi.fn(async (id: string) => ({ user: { id, churchRoles: [] } })),
  canMediaUpload: vi.fn(async () => rights.upload),
  canMediaReview: vi.fn(async () => rights.review),
};
vi.mock("@/lib/auth", () => auth);
const mcp = { isMcpEnabled: vi.fn(async (_c: string) => true) };
vi.mock("@/modules/mcp", () => mcp);
vi.mock("@/modules/storage", () => ({
  getSignedPutUrl: vi.fn(async (key: string) => `https://s3.test/${key}?sig`),
  deleteMediaFile: vi.fn(async () => {}),
  getQuarantineKey: (e: string, id: string, ext: string) => `quarantine/${e}/${id}.${ext}`,
}));
const storeEventPhoto = vi.fn();
vi.mock("@/modules/media", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/media")>()),
  storeEventPhoto: (...a: unknown[]) => storeEventPhoto(...a),
}));

const { POST: sign } = await import("../sign/route");
const { POST: confirm } = await import("../confirm/route");
const { hashImportToken } = await import("@/modules/media");

const TOKEN = `kmi_${"A".repeat(43)}`;
const SHA = "b".repeat(64);
const future = new Date(Date.now() + 3_600_000);
const TICKET = { id: "t1", hash: hashImportToken(TOKEN), churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: "g1", maxFiles: 10, expiresAt: future, revokedAt: null };

function req(path: string, body: unknown, headers: Record<string, string> = { authorization: `Bearer ${TOKEN}` }) {
  return new Request(`https://koinonia.test${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}
const signBody = { filename: "a.jpg", mimeType: "image/jpeg", size: 1000, sha256: SHA };
const json = async (res: Response) => ({ status: res.status, body: await res.json() });

beforeEach(() => {
  vi.clearAllMocks();
  rate.ok = true;
  rate.keys = [];
  rights.upload = true;
  rights.review = true;
  mcp.isMcpEnabled.mockResolvedValue(true);
  prismaMock.mediaImportTicket.findUnique.mockResolvedValue(TICKET);
  prismaMock.mediaImportItem.groupBy.mockResolvedValue([]);
  prismaMock.mcpGrant.findUnique.mockResolvedValue({ revokedAt: null, userId: "u1", churchId: "c1" });
  prismaMock.mediaImportItem.findUnique.mockResolvedValue(null);
  prismaMock.mediaPhoto.findFirst.mockResolvedValue(null);
  prismaMock.mediaImportItem.count.mockResolvedValue(0);
  prismaMock.mediaImportItem.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "i1", ...data }));
  prismaMock.$queryRaw.mockResolvedValue([]);
});

describe("authentification par ticket", () => {
  it("sans en-tête, mal formé ou jeton dans l'adresse : 401, aucune requête en base", async () => {
    for (const headers of [{} as Record<string, string>, { authorization: TOKEN }, { authorization: `Bearer ${TOKEN}x` }, { authorization: `Basic ${TOKEN}` }]) {
      const r = new Request(`https://koinonia.test/api/media/import/sign?ticket=${TOKEN}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(signBody) });
      expect((await sign(r)).status).toBe(401);
    }
    expect(prismaMock.mediaImportTicket.findUnique).not.toHaveBeenCalled();
  });

  it("débit par IP dépassé : 429 avant toute requête en base", async () => {
    rate.ok = false;
    expect((await sign(req("/api/media/import/sign", signBody))).status).toBe(429);
    expect(rate.keys).toEqual(["media-import:ip:203.0.113.9"]);
    expect(prismaMock.mediaImportTicket.findUnique).not.toHaveBeenCalled();
  });

  it("ticket inconnu : 401", async () => {
    prismaMock.mediaImportTicket.findUnique.mockResolvedValue(null);
    expect((await sign(req("/api/media/import/sign", signBody))).status).toBe(401);
  });

  it("expiré ou révoqué : 403", async () => {
    prismaMock.mediaImportTicket.findUnique.mockResolvedValue({ ...TICKET, expiresAt: new Date(Date.now() - 1) });
    expect(await json(await sign(req("/api/media/import/sign", signBody)))).toMatchObject({ status: 403, body: { error: "Ticket expiré" } });
    prismaMock.mediaImportTicket.findUnique.mockResolvedValue({ ...TICKET, revokedAt: new Date() });
    expect(await json(await sign(req("/api/media/import/sign", signBody)))).toMatchObject({ status: 403, body: { error: "Ticket révoqué" } });
  });

  it("droits réévalués à chaque appel : Secrétaire (sans validation), droits retirés, assistant coupé, connexion révoquée ⇒ 403", async () => {
    rights.review = false; // Secrétaire : envoie mais ne valide pas
    expect((await sign(req("/api/media/import/sign", signBody))).status).toBe(403);
    rights.review = true;
    rights.upload = false;
    expect((await sign(req("/api/media/import/sign", signBody))).status).toBe(403);
    rights.upload = true;
    mcp.isMcpEnabled.mockResolvedValueOnce(false);
    expect((await sign(req("/api/media/import/sign", signBody))).status).toBe(403);
    prismaMock.mcpGrant.findUnique.mockResolvedValueOnce({ revokedAt: new Date(), userId: "u1", churchId: "c1" });
    expect((await sign(req("/api/media/import/sign", signBody))).status).toBe(403);
    auth.buildSessionForUser.mockResolvedValueOnce(null as never);
    expect((await sign(req("/api/media/import/sign", signBody))).status).toBe(403);
    // Droits évalués dans l'église de l'événement.
    expect(auth.canMediaUpload).toHaveBeenCalledWith(expect.anything(), "c1", "PHOTOS");
    expect(prismaMock.mediaImportItem.create).not.toHaveBeenCalled();
  });
});

describe("sign", () => {
  it("rend une adresse de dépôt vers la quarantaine de l'élément", async () => {
    const { status, body } = await json(await sign(req("/api/media/import/sign", signBody)));
    expect(status).toBe(200);
    expect(body).toEqual({ status: "UPLOAD", itemId: "i1", url: "https://s3.test/quarantine/me1/import-i1.jpg?sig", headers: { "Content-Type": "image/jpeg" } });
    expect(JSON.stringify(body)).not.toContain(TOKEN);
    expect(prismaMock.mediaImportTicket.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "t1" } }));
  });

  it("doublon dans l'événement : DUPLICATE, aucune adresse", async () => {
    prismaMock.mediaPhoto.findFirst.mockResolvedValue({ id: "p0" });
    expect((await json(await sign(req("/api/media/import/sign", signBody)))).body).toEqual({ status: "DUPLICATE" });
  });

  it("ticket épuisé : 403", async () => {
    prismaMock.mediaImportItem.count.mockResolvedValue(10);
    expect(await json(await sign(req("/api/media/import/sign", signBody)))).toMatchObject({ status: 403, body: { error: "Ticket épuisé" } });
  });

  it("type non photo ou empreinte invalide : 400", async () => {
    expect((await sign(req("/api/media/import/sign", { ...signBody, mimeType: "image/gif", filename: "a.gif" }))).status).toBe(400);
    expect((await sign(req("/api/media/import/sign", { ...signBody, sha256: "xyz" }))).status).toBe(400);
  });
});

describe("confirm", () => {
  const item = { id: "i1", ticketId: "t1", status: "RECEIVED", filename: "a.jpg", mimeType: "image/jpeg", ext: "jpg", contentHash: SHA, reason: null };

  it("élément d'un autre ticket : 404", async () => {
    prismaMock.mediaImportItem.findUnique.mockResolvedValue({ ...item, ticketId: "t-other" });
    expect((await confirm(req("/api/media/import/confirm", { itemId: "i1" }))).status).toBe(404);
    expect(storeEventPhoto).not.toHaveBeenCalled();
  });

  it("photo traitée : validée au nom de l'auteur du ticket, empreinte annoncée contrôlée", async () => {
    prismaMock.mediaImportItem.findUnique.mockResolvedValue(item);
    storeEventPhoto.mockResolvedValue({ photo: { id: "p9" } });
    expect((await json(await confirm(req("/api/media/import/confirm", { itemId: "i1" })))).body).toEqual({ status: "PROCESSED", photoId: "p9" });
    expect(storeEventPhoto).toHaveBeenCalledWith(expect.objectContaining({
      mediaEventId: "me1",
      quarantineKey: "quarantine/me1/import-i1.jpg",
      expectedHash: SHA,
      approve: { by: "u1" },
    }));
    expect(prismaMock.mediaImportItem.update.mock.calls[0][0].data).toMatchObject({ status: "PROCESSED", photoId: "p9" });
  });

  it("contenu refusé : REJECTED avec motif enregistré", async () => {
    prismaMock.mediaImportItem.findUnique.mockResolvedValue(item);
    storeEventPhoto.mockResolvedValue({ rejected: "Contenu non reconnu comme une photo JPEG, PNG ou WebP" });
    const { body } = await json(await confirm(req("/api/media/import/confirm", { itemId: "i1" })));
    expect(body).toEqual({ status: "REJECTED", reason: "Contenu non reconnu comme une photo JPEG, PNG ou WebP" });
    expect(prismaMock.mediaImportItem.update.mock.calls[0][0].data).toMatchObject({ status: "REJECTED" });
  });

  it("idempotent : déjà traité ⇒ DUPLICATE ; photo apparue entre-temps ⇒ DUPLICATE sans traitement", async () => {
    prismaMock.mediaImportItem.findUnique.mockResolvedValueOnce({ ...item, status: "PROCESSED" });
    expect((await json(await confirm(req("/api/media/import/confirm", { itemId: "i1" })))).body).toEqual({ status: "DUPLICATE" });
    prismaMock.mediaImportItem.findUnique.mockResolvedValueOnce(item);
    prismaMock.mediaPhoto.findFirst.mockResolvedValue({ id: "p0" });
    expect((await json(await confirm(req("/api/media/import/confirm", { itemId: "i1" })))).body).toEqual({ status: "DUPLICATE" });
    expect(storeEventPhoto).not.toHaveBeenCalled();
  });
});
