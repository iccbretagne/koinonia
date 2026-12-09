import { createHash } from "node:crypto";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { createQuickLogin, quickLoginByToken, approveQuickLogin, quickLoginStatus, consumeQuickLogin, QUICK_LOGIN_TTL_MS, QUICK_LOGIN_PURGE_MS } = await import("../services/quick-login");

const now = new Date("2026-12-06T10:00:00Z");
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

describe("connexion rapide à la caisse par QR code (spec 097, lot 8f, ADR-0037)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("création : seules les empreintes sont stockées, 2 minutes, purge des demandes de plus de 24 h", async () => {
    prismaMock.bookshopQuickLogin.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.bookshopQuickLogin.create.mockResolvedValue({ id: "q1" });
    const out = await createQuickLogin("c1", { userId: "u1" }, now);
    const data = prismaMock.bookshopQuickLogin.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ churchId: "c1", createdById: "u1", tillId: null, tokenHash: sha(out.token), deviceSecretHash: sha(out.deviceSecret) });
    expect(JSON.stringify(data)).not.toContain(out.token);
    expect(JSON.stringify(data)).not.toContain(out.deviceSecret);
    expect(out.token).not.toBe(out.deviceSecret);
    expect(out.token.length).toBeGreaterThanOrEqual(40);
    expect(out.expiresAt.getTime()).toBe(now.getTime() + QUICK_LOGIN_TTL_MS);
    expect(prismaMock.bookshopQuickLogin.deleteMany.mock.calls[0][0].where.createdAt.lt.getTime()).toBe(now.getTime() - QUICK_LOGIN_PURGE_MS);
  });

  it("lecture par le téléphone : utilisable seulement non confirmée, non consommée, non expirée", async () => {
    const row = { id: "q1", churchId: "c1", createdById: "u1", tillId: null, expiresAt: new Date(now.getTime() + 1000), approvedAt: null, consumedAt: null };
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue(row);
    expect(await quickLoginByToken("t", now)).toEqual({ id: "q1", churchId: "c1", createdById: "u1", tillId: null, usable: true });
    expect(prismaMock.bookshopQuickLogin.findUnique.mock.calls[0][0].where).toEqual({ tokenHash: sha("t") });
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue({ ...row, approvedAt: now });
    expect((await quickLoginByToken("t", now))?.usable).toBe(false);
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue({ ...row, expiresAt: now });
    expect((await quickLoginByToken("t", now))?.usable).toBe(false);
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue(null);
    expect(await quickLoginByToken("t", now)).toBeNull();
  });

  it("confirmation : prise conditionnelle, une seule fois ; sinon 409", async () => {
    prismaMock.bookshopQuickLogin.updateMany.mockResolvedValue({ count: 1 });
    await approveQuickLogin("t", "u2", now);
    const call = prismaMock.bookshopQuickLogin.updateMany.mock.calls[0][0];
    expect(call.where).toMatchObject({ tokenHash: sha("t"), approvedAt: null, consumedAt: null, expiresAt: { gt: now } });
    expect(call.data).toEqual({ approvedById: "u2", approvedAt: now });
    prismaMock.bookshopQuickLogin.updateMany.mockResolvedValue({ count: 0 });
    await expect(approveQuickLogin("t", "u3", now)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("état vu par l'ordinateur : le secret est exigé", async () => {
    const row = { deviceSecretHash: sha("s"), expiresAt: new Date(now.getTime() + 1000), approvedAt: null, consumedAt: null };
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue(row);
    expect(await quickLoginStatus("q1", "s", now)).toBe("pending");
    expect(await quickLoginStatus("q1", "faux", now)).toBe("expired");
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue({ ...row, approvedAt: now });
    expect(await quickLoginStatus("q1", "s", now)).toBe("approved");
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue({ ...row, approvedAt: now, consumedAt: now });
    expect(await quickLoginStatus("q1", "s", now)).toBe("expired");
  });

  it("consommation : confirmée, avec le secret de l'ordinateur, une seule fois ; rend le vendeur", async () => {
    prismaMock.bookshopQuickLogin.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue({ approvedById: "u2", churchId: "c1", createdById: "u1", tillId: null });
    expect(await consumeQuickLogin("q1", "s", now)).toEqual({ userId: "u2", churchId: "c1", previousUserId: "u1", tillId: null });
    expect(prismaMock.bookshopQuickLogin.updateMany.mock.calls[0][0].where).toMatchObject({
      id: "q1",
      deviceSecretHash: sha("s"),
      approvedAt: { not: null },
      consumedAt: null,
      expiresAt: { gt: now },
    });
    prismaMock.bookshopQuickLogin.updateMany.mockResolvedValue({ count: 0 });
    await expect(consumeQuickLogin("q1", "s", now)).rejects.toMatchObject({ statusCode: 409 });
  });
});

const { registerTill, listTills, revokeTill, tillByKey } = await import("../services/quick-login");

describe("postes de caisse enregistrés (lien de démarrage, ADR-0037)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("enregistrement : seule l'empreinte de la clé est stockée, la clé n'est rendue qu'une fois", async () => {
    prismaMock.bookshopTill.create.mockResolvedValue({ id: "p1" });
    const out = await registerTill("c1", "Caisse du hall", "u1");
    const data = prismaMock.bookshopTill.create.mock.calls[0][0].data;
    expect(data).toEqual({ churchId: "c1", name: "Caisse du hall", keyHash: sha(out.key), createdById: "u1" });
    expect(out.key.length).toBeGreaterThanOrEqual(40);
  });

  it("un code peut venir d'un poste, sans compte connecté", async () => {
    prismaMock.bookshopQuickLogin.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.bookshopQuickLogin.create.mockResolvedValue({ id: "q1" });
    await createQuickLogin("c1", { tillId: "p1" }, now);
    expect(prismaMock.bookshopQuickLogin.create.mock.calls[0][0].data).toMatchObject({ churchId: "c1", createdById: null, tillId: "p1" });
  });

  it("reconnaissance : poste actif et clé exacte seulement", async () => {
    const row = { id: "p1", churchId: "c1", name: "Hall", keyHash: sha("k"), revokedAt: null };
    prismaMock.bookshopTill.findUnique.mockResolvedValue(row);
    expect(await tillByKey("p1", "k")).toEqual({ id: "p1", churchId: "c1", name: "Hall" });
    expect(await tillByKey("p1", "faux")).toBeNull();
    prismaMock.bookshopTill.findUnique.mockResolvedValue({ ...row, revokedAt: now });
    expect(await tillByKey("p1", "k")).toBeNull();
  });

  it("liste : postes actifs, l'ordinateur qui présente sa clé est repéré", async () => {
    prismaMock.bookshopTill.findMany.mockResolvedValue([
      { id: "p1", name: "Hall", keyHash: sha("k"), createdAt: now, lastUsedAt: null },
      { id: "p2", name: "Salle 2", keyHash: sha("x"), createdAt: now, lastUsedAt: now },
    ]);
    const out = await listTills("c1", { id: "p1", key: "k" });
    expect(prismaMock.bookshopTill.findMany.mock.calls[0][0].where).toEqual({ churchId: "c1", revokedAt: null });
    expect(out.map((t) => t.current)).toEqual([true, false]);
    expect(JSON.stringify(out)).not.toContain(sha("k"));
  });

  it("retrait : dans l'église du poste, une fois ; sinon 404", async () => {
    prismaMock.bookshopTill.updateMany.mockResolvedValue({ count: 1 });
    await revokeTill("c1", "p1", "u1", now);
    expect(prismaMock.bookshopTill.updateMany.mock.calls[0][0]).toEqual({ where: { id: "p1", churchId: "c1", revokedAt: null }, data: { revokedAt: now, revokedById: "u1" } });
    prismaMock.bookshopTill.updateMany.mockResolvedValue({ count: 0 });
    await expect(revokeTill("c1", "p1", "u1", now)).rejects.toMatchObject({ statusCode: 404 });
  });
});
