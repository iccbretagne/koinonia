/**
 * Tests — routes à ticket d'export (spec 096, ADR-0035) : socle commun avec l'import (jeton
 * d'un sens refusé par l'autre, Bearer seul, débit, ticket expiré/révoqué, droits de galerie
 * réévalués, assistant coupé, connexion révoquée), liste paginée, signature (photo de
 * l'événement validée à l'appel, quota distinct, taille exacte, nom .jpg), résultat limité au
 * ticket.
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
const rights = { gallery: true, upload: true, review: true };
const auth = {
  buildSessionForUser: vi.fn(async (id: string) => ({ user: { id, churchRoles: [] } })),
  canMediaGallery: vi.fn(async () => rights.gallery),
  canMediaUpload: vi.fn(async () => rights.upload),
  canMediaReview: vi.fn(async () => rights.review),
};
vi.mock("@/lib/auth", () => auth);
const mcp = { isMcpEnabled: vi.fn(async (_c: string) => true) };
vi.mock("@/modules/mcp", () => mcp);
const storage = {
  getObjectSize: vi.fn(async (_k: string) => 123_456 as number | null),
  getSignedOriginalUrl: vi.fn(async (key: string) => `https://s3.test/${key}?get-sig`),
  getSignedPutUrl: vi.fn(async (key: string) => `https://s3.test/${key}?put-sig`),
  deleteMediaFile: vi.fn(async () => {}),
  getQuarantineKey: (e: string, id: string, ext: string) => `quarantine/${e}/${id}.${ext}`,
};
vi.mock("@/modules/storage", () => storage);

const { POST: list } = await import("../list/route");
const { POST: sign } = await import("../sign/route");
const { POST: done } = await import("../done/route");
const { POST: importSign } = await import("../../import/sign/route");
const { hashExportToken, hashImportToken } = await import("@/modules/media");

const TOKEN = `kme_${"E".repeat(43)}`;
const IMPORT_TOKEN = `kmi_${"E".repeat(43)}`;
const future = new Date(Date.now() + 3_600_000);
const TICKET = { id: "t1", hash: hashExportToken(TOKEN), churchId: "c1", mediaEventId: "me1", createdById: "u1", mcpGrantId: "g1", maxFiles: 10, expiresAt: future, revokedAt: null };
const PHOTO = { id: "p1", filename: "IMG_01.png", originalKey: "media-events/me1/photos/p1/original.png" };

function req(path: string, body: unknown, headers: Record<string, string> = { authorization: `Bearer ${TOKEN}` }) {
  return new Request(`https://koinonia.test${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}
const json = async (res: Response) => ({ status: res.status, body: await res.json() });

beforeEach(() => {
  vi.clearAllMocks();
  rate.ok = true;
  rate.keys = [];
  rights.gallery = rights.upload = rights.review = true;
  mcp.isMcpEnabled.mockResolvedValue(true);
  storage.getObjectSize.mockResolvedValue(123_456);
  prismaMock.mediaExportTicket.findUnique.mockResolvedValue(TICKET);
  prismaMock.mediaImportTicket.findUnique.mockResolvedValue(null);
  prismaMock.mcpGrant.findUnique.mockResolvedValue({ revokedAt: null, userId: "u1", churchId: "c1" });
  prismaMock.mediaPhoto.findFirst.mockResolvedValue(PHOTO);
  prismaMock.mediaExportItem.findUnique.mockResolvedValue(null);
  prismaMock.mediaExportItem.count.mockResolvedValue(0);
  prismaMock.mediaExportItem.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "i1", ...data }));
  prismaMock.$queryRaw.mockResolvedValue([]);
});

describe("authentification par ticket", () => {
  it("sans en-tête, mal formé ou jeton dans l'adresse : 401, aucune requête en base", async () => {
    for (const headers of [{} as Record<string, string>, { authorization: TOKEN }, { authorization: `Bearer ${TOKEN}x` }]) {
      const r = new Request(`https://koinonia.test/api/media/export/sign?ticket=${TOKEN}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ photoId: "p1" }) });
      expect((await sign(r)).status).toBe(401);
    }
    expect(prismaMock.mediaExportTicket.findUnique).not.toHaveBeenCalled();
  });

  it("un jeton d'import est refusé sur l'export, un jeton d'export sur l'import (401, jamais cherché)", async () => {
    expect((await list(req("/api/media/export/list", {}, { authorization: `Bearer ${IMPORT_TOKEN}` }))).status).toBe(401);
    expect(prismaMock.mediaExportTicket.findUnique).not.toHaveBeenCalled();
    prismaMock.mediaImportTicket.findUnique.mockResolvedValue({ ...TICKET, hash: hashImportToken(IMPORT_TOKEN) });
    const body = { filename: "a.jpg", mimeType: "image/jpeg", size: 1000, sha256: "b".repeat(64) };
    expect((await importSign(req("/api/media/import/sign", body, { authorization: `Bearer ${TOKEN}` }))).status).toBe(401);
    expect(prismaMock.mediaImportTicket.findUnique).not.toHaveBeenCalled();
  });

  it("débit par IP dépassé : 429 avant toute requête, préfixe propre à l'export", async () => {
    rate.ok = false;
    expect((await list(req("/api/media/export/list", {}))).status).toBe(429);
    expect(rate.keys).toEqual(["media-export:ip:203.0.113.9"]);
    expect(prismaMock.mediaExportTicket.findUnique).not.toHaveBeenCalled();
  });

  it("débit par ticket : clé du ticket après la recherche", async () => {
    await list(req("/api/media/export/list", {}));
    expect(rate.keys).toEqual(["media-export:ip:203.0.113.9", "media-export:ticket:t1"]);
  });

  it("ticket inconnu : 401 ; expiré ou révoqué : 403", async () => {
    prismaMock.mediaExportTicket.findUnique.mockResolvedValueOnce(null);
    expect((await list(req("/api/media/export/list", {}))).status).toBe(401);
    prismaMock.mediaExportTicket.findUnique.mockResolvedValueOnce({ ...TICKET, expiresAt: new Date(Date.now() - 1) });
    expect(await json(await list(req("/api/media/export/list", {})))).toMatchObject({ status: 403, body: { error: "Ticket expiré" } });
    prismaMock.mediaExportTicket.findUnique.mockResolvedValueOnce({ ...TICKET, revokedAt: new Date() });
    expect(await json(await list(req("/api/media/export/list", {})))).toMatchObject({ status: 403, body: { error: "Ticket révoqué" } });
  });

  it("droits réévalués à chaque appel : galerie retirée, assistant coupé, connexion révoquée, compte disparu ⇒ 403", async () => {
    rights.gallery = false;
    expect((await sign(req("/api/media/export/sign", { photoId: "p1" }))).status).toBe(403);
    rights.gallery = true;
    mcp.isMcpEnabled.mockResolvedValueOnce(false);
    expect((await sign(req("/api/media/export/sign", { photoId: "p1" }))).status).toBe(403);
    prismaMock.mcpGrant.findUnique.mockResolvedValueOnce({ revokedAt: new Date(), userId: "u1", churchId: "c1" });
    expect((await sign(req("/api/media/export/sign", { photoId: "p1" }))).status).toBe(403);
    auth.buildSessionForUser.mockResolvedValueOnce(null as never);
    expect((await sign(req("/api/media/export/sign", { photoId: "p1" }))).status).toBe(403);
    expect(auth.canMediaGallery).toHaveBeenCalledWith(expect.anything(), "c1");
    // Le droit d'envoyer/valider n'est pas exigé pour exporter.
    expect(auth.canMediaUpload).not.toHaveBeenCalled();
    expect(storage.getSignedOriginalUrl).not.toHaveBeenCalled();
  });
});

describe("list", () => {
  it("photos validées de l'événement du ticket, nom .jpg, taille déclarée, total", async () => {
    prismaMock.mediaPhoto.findMany.mockResolvedValue([{ id: "p1", filename: "IMG_01.png", size: 2048, uploadedAt: new Date() }]);
    prismaMock.mediaPhoto.count.mockResolvedValue(1);
    const { status, body } = await json(await list(req("/api/media/export/list", {})));
    expect(status).toBe(200);
    expect(body).toEqual({ photos: [{ photoId: "p1", filename: "IMG_01.jpg", size: 2048 }], total: 1 });
    expect(prismaMock.mediaPhoto.findMany.mock.calls[0][0].where).toEqual({ mediaEventId: "me1", status: "APPROVED" });
    expect(prismaMock.mediaExportTicket.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "t1" } }));
  });

  it("curseur illisible : 400", async () => {
    expect((await list(req("/api/media/export/list", { cursor: "zzz" }))).status).toBe(400);
  });
});

describe("sign", () => {
  it("adresse GET signée de l'original, taille exacte (HEAD) et nom proposé ; jamais le jeton", async () => {
    const { status, body } = await json(await sign(req("/api/media/export/sign", { photoId: "p1" })));
    expect(status).toBe(200);
    expect(body).toEqual({ url: `https://s3.test/${PHOTO.originalKey}?get-sig`, size: 123_456, filename: "IMG_01.jpg" });
    expect(storage.getObjectSize).toHaveBeenCalledWith(PHOTO.originalKey);
    expect(JSON.stringify(body)).not.toContain(TOKEN);
  });

  it("photo d'un autre événement ou plus validée à l'appel : 404 « Photo indisponible », rien de réservé", async () => {
    prismaMock.mediaPhoto.findFirst.mockResolvedValue(null);
    expect(await json(await sign(req("/api/media/export/sign", { photoId: "p-autre" })))).toMatchObject({ status: 404, body: { error: "Photo indisponible" } });
    expect(prismaMock.mediaPhoto.findFirst.mock.calls[0][0].where).toEqual({ id: "p-autre", mediaEventId: "me1", status: "APPROVED" });
    expect(prismaMock.mediaExportItem.create).not.toHaveBeenCalled();
  });

  it("objet absent du stockage : 404", async () => {
    storage.getObjectSize.mockResolvedValueOnce(null);
    expect((await sign(req("/api/media/export/sign", { photoId: "p1" }))).status).toBe(404);
  });

  it("nouvelle photo au-delà du plafond : 403 « Ticket épuisé » ; photo déjà servie : reprise sans quota", async () => {
    prismaMock.mediaExportItem.count.mockResolvedValue(10);
    expect(await json(await sign(req("/api/media/export/sign", { photoId: "p1" })))).toMatchObject({ status: 403, body: { error: "Ticket épuisé" } });
    prismaMock.mediaExportItem.findUnique.mockResolvedValue({ id: "i1", photoId: "p1", filename: "IMG_01.jpg" });
    expect((await sign(req("/api/media/export/sign", { photoId: "p1" }))).status).toBe(200);
  });
});

describe("done", () => {
  it("résultat enregistré pour un élément de ce ticket", async () => {
    prismaMock.mediaExportItem.updateMany.mockResolvedValue({ count: 1 });
    expect(await json(await done(req("/api/media/export/done", { photoId: "p1", status: "WRITTEN" })))).toEqual({ status: 200, body: { ok: true } });
    expect(prismaMock.mediaExportItem.updateMany.mock.calls[0][0].where).toEqual({ ticketId: "t1", photoId: "p1" });
  });

  it("photo jamais servie par ce ticket (autre ticket compris) : 404 ; statut inconnu : 400", async () => {
    prismaMock.mediaExportItem.updateMany.mockResolvedValue({ count: 0 });
    expect((await done(req("/api/media/export/done", { photoId: "p9", status: "ERROR", reason: "x" }))).status).toBe(404);
    expect((await done(req("/api/media/export/done", { photoId: "p1", status: "SIGNED" }))).status).toBe(400);
  });
});
