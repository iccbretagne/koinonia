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
    const out = await createQuickLogin("c1", "u1", now);
    const data = prismaMock.bookshopQuickLogin.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ churchId: "c1", createdById: "u1", tokenHash: sha(out.token), deviceSecretHash: sha(out.deviceSecret) });
    expect(JSON.stringify(data)).not.toContain(out.token);
    expect(JSON.stringify(data)).not.toContain(out.deviceSecret);
    expect(out.token).not.toBe(out.deviceSecret);
    expect(out.token.length).toBeGreaterThanOrEqual(40);
    expect(out.expiresAt.getTime()).toBe(now.getTime() + QUICK_LOGIN_TTL_MS);
    expect(prismaMock.bookshopQuickLogin.deleteMany.mock.calls[0][0].where.createdAt.lt.getTime()).toBe(now.getTime() - QUICK_LOGIN_PURGE_MS);
  });

  it("lecture par le téléphone : utilisable seulement non confirmée, non consommée, non expirée", async () => {
    const row = { id: "q1", churchId: "c1", createdById: "u1", expiresAt: new Date(now.getTime() + 1000), approvedAt: null, consumedAt: null };
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue(row);
    expect(await quickLoginByToken("t", now)).toEqual({ id: "q1", churchId: "c1", createdById: "u1", usable: true });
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
    prismaMock.bookshopQuickLogin.findUnique.mockResolvedValue({ approvedById: "u2", churchId: "c1", createdById: "u1" });
    expect(await consumeQuickLogin("q1", "s", now)).toEqual({ userId: "u2", churchId: "c1", previousUserId: "u1" });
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
